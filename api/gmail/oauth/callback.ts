import {
  buildOAuthCookie,
  escapeHtmlText,
  exchangeGmailAuthCode,
  GMAIL_NONCE_COOKIE,
  GMAIL_PKCE_COOKIE,
  GMAIL_SEND_SCOPE,
  isGmailOAuthClientConfigured,
  isGmailOAuthConfigured,
  parseCookies,
  resolveGmailRedirectUri,
  verifyOAuthState,
} from '../../../server/gmail.ts';
import { createRateLimiter, extractClientIp } from '../../../server/rateLimit.ts';

interface VercelLikeReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelLikeRes {
  setHeader?(name: string, value: string | string[]): void;
  status(code: number): VercelLikeRes;
  send?(body: string): void;
  end?(body: string): void;
  json?(body: unknown): void;
}

const checkOAuthCallbackLimit = createRateLimiter({ limit: 10, windowMs: 60_000 });

function queryParam(req: VercelLikeReq, key: string): string {
  const direct = req.query?.[key];
  if (typeof direct === 'string') return direct;
  if (Array.isArray(direct) && typeof direct[0] === 'string') return direct[0];
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'https://localhost');
      return parsed.searchParams.get(key) ?? '';
    } catch {
      return '';
    }
  }
  return '';
}

function headerValue(req: VercelLikeReq, key: string): string {
  const val = req.headers?.[key];
  return Array.isArray(val) ? String(val[0] ?? '') : String(val ?? '');
}

function renderHtmlPage(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtmlText(title)}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px 16px; }
      main { max-width: 640px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06); }
      h1 { font-size: 20px; margin: 0 0 12px; }
      p { font-size: 14px; line-height: 1.6; color: #334155; }
      .warn { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; padding: 12px 14px; border-radius: 10px; font-size: 13px; margin: 16px 0; }
      .err { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 12px 14px; border-radius: 10px; font-size: 13px; margin: 16px 0; }
      textarea { width: 100%; box-sizing: border-box; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; padding: 10px; border-radius: 8px; border: 1px solid #cbd5e1; background: #f1f5f9; color: #0f172a; }
      code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 12px; }
    </style>
  </head>
  <body>
    <main>${bodyHtml}</main>
  </body>
</html>`;
}

function sendHtml(res: VercelLikeRes, status: number, html: string): void {
  res.setHeader?.('Content-Type', 'text/html; charset=utf-8');
  res.setHeader?.('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader?.('Pragma', 'no-cache');
  res.setHeader?.('Referrer-Policy', 'no-referrer');
  res.setHeader?.('X-Content-Type-Options', 'nosniff');
  res.setHeader?.(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"
  );
  const out = res.status(status);
  if (typeof out.send === 'function') out.send(html);
  else if (typeof out.end === 'function') out.end(html);
  else if (typeof out.json === 'function') out.json({ error: status >= 400 ? 'oauth_error' : 'ok' });
}

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method && req.method !== 'GET') {
    return sendHtml(
      res,
      405,
      renderHtmlPage('Method Not Allowed', '<h1>Method Not Allowed</h1><p>Use GET for the OAuth callback.</p>')
    );
  }

  const rl = checkOAuthCallbackLimit(`gmail-oauth-cb:${extractClientIp(req.headers)}`);
  if (rl.limited) {
    return sendHtml(
      res,
      429,
      renderHtmlPage('Rate Limited', '<h1>Too Many Requests</h1><p>Wait a minute before retrying authorization.</p>')
    );
  }

  const redirectUri = resolveGmailRedirectUri(process.env);
  const isHttps = redirectUri ? redirectUri.startsWith('https://') : true;

  // Always clear temporary OAuth cookies immediately (single-use handshake)
  res.setHeader?.('Set-Cookie', [
    buildOAuthCookie(GMAIL_NONCE_COOKIE, '', 0, isHttps),
    buildOAuthCookie(GMAIL_PKCE_COOKIE, '', 0, isHttps),
  ]);

  if (isGmailOAuthConfigured()) {
    return sendHtml(
      res,
      403,
      renderHtmlPage(
        'Already Configured',
        '<h1>Gmail OAuth Already Configured</h1><p class="err">Remove <code>GMAIL_OAUTH_REFRESH_TOKEN</code> from server environment variables before running authorization again.</p>'
      )
    );
  }

  if (!isGmailOAuthClientConfigured() || !redirectUri) {
    return sendHtml(
      res,
      400,
      renderHtmlPage(
        'Configuration Missing',
        '<h1>OAuth Configuration Incomplete</h1><p class="err">Set <code>GMAIL_OAUTH_CLIENT_ID</code>, <code>GMAIL_OAUTH_CLIENT_SECRET</code>, and <code>GMAIL_OAUTH_REDIRECT_URI</code> (or <code>APP_URL</code>) on the server.</p>'
      )
    );
  }

  const providerError = queryParam(req, 'error');
  if (providerError) {
    return sendHtml(
      res,
      400,
      renderHtmlPage(
        'Authorization Cancelled',
        `<h1>Gmail Authorization Failed</h1><p class="err">Google returned: <code>${escapeHtmlText(providerError)}</code></p>`
      )
    );
  }

  const state = queryParam(req, 'state');
  const code = queryParam(req, 'code');
  const cookies = parseCookies(headerValue(req, 'cookie'));
  const nonceCookie = cookies[GMAIL_NONCE_COOKIE] ?? '';
  const codeVerifier = cookies[GMAIL_PKCE_COOKIE] ?? '';
  const clientSecret = String(process.env.GMAIL_OAUTH_CLIENT_SECRET ?? '').trim();

  const stateCheck = verifyOAuthState({ state, nonceCookie, clientSecret });
  if (!stateCheck.ok) {
    return sendHtml(
      res,
      400,
      renderHtmlPage(
        'Invalid OAuth State',
        `<h1>Security Check Failed</h1><p class="err">Invalid or expired OAuth state (<code>${escapeHtmlText(stateCheck.reason)}</code>). Start authorization again from <code>/api/gmail/oauth/start</code>.</p>`
      )
    );
  }

  if (!code || !codeVerifier) {
    return sendHtml(
      res,
      400,
      renderHtmlPage(
        'Missing Authorization Code',
        '<h1>Authorization Incomplete</h1><p class="err">Missing authorization code or PKCE verifier cookie. Restart the flow from <code>/api/gmail/oauth/start</code>.</p>'
      )
    );
  }

  const exchange = await exchangeGmailAuthCode({
    code,
    codeVerifier,
    redirectUri,
    env: process.env,
  });

  if (!exchange.ok) {
    return sendHtml(
      res,
      400,
      renderHtmlPage(
        'Token Exchange Failed',
        `<h1>Token Exchange Failed</h1><p class="err">Error code: <code>${escapeHtmlText(exchange.error ?? 'unknown_error')}</code></p><p>Verify the exact redirect URI in Google Cloud Console matches <code>${escapeHtmlText(redirectUri)}</code>.</p>`
      )
    );
  }

  if (!exchange.refreshToken) {
    return sendHtml(
      res,
      400,
      renderHtmlPage(
        'Refresh Token Not Returned',
        '<h1>No Refresh Token Returned</h1><p class="warn">Google did not issue a new offline refresh token. Revoke previous access for OrthoClinic AI in your Google Account security settings, then restart <code>/api/gmail/oauth/start</code> and approve consent.</p>'
      )
    );
  }

  const grantedScope = exchange.scope ?? '';
  const hasSendScope = grantedScope.split(/\s+/).includes(GMAIL_SEND_SCOPE);
  if (grantedScope && !hasSendScope) {
    return sendHtml(
      res,
      400,
      renderHtmlPage(
        'Missing Gmail Send Scope',
        `<h1>Missing Required Scope</h1><p class="err">Expected scope <code>${escapeHtmlText(GMAIL_SEND_SCOPE)}</code> was not granted.</p>`
      )
    );
  }

  return sendHtml(
    res,
    200,
    renderHtmlPage(
      'Gmail Connected',
      `<h1>Gmail API Authorization Complete</h1>
      <p>Copy the offline refresh token below and save it as <code>GMAIL_OAUTH_REFRESH_TOKEN</code> in your server-side environment variables (Vercel / hosting Secrets). Then close this tab immediately.</p>
      <div class="warn"><strong>Security notice:</strong> This token is displayed once only, is not stored in the browser or logged by the server, and grants send-only access (<code>${escapeHtmlText(GMAIL_SEND_SCOPE)}</code>). Never paste it into chat, source code, or frontend variables.</div>
      <textarea readonly rows="4" aria-label="Gmail OAuth Refresh Token">${escapeHtmlText(exchange.refreshToken)}</textarea>
      <p>After saving <code>GMAIL_OAUTH_REFRESH_TOKEN</code> and redeploying, <code>/api/health</code> will report <code>gmailOAuthConfigured: true</code>.</p>`
    )
  );
}
