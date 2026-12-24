import {
  buildGmailAuthUrl,
  buildOAuthCookie,
  createOAuthState,
  GMAIL_NONCE_COOKIE,
  GMAIL_PKCE_COOKIE,
  isGmailOAuthClientConfigured,
  isGmailOAuthConfigured,
  resolveGmailRedirectUri,
} from '../../../server/gmail.ts';
import { createRateLimiter, extractClientIp } from '../../../server/rateLimit.ts';

interface VercelLikeReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelLikeRes {
  setHeader?(name: string, value: string | string[]): void;
  status(code: number): VercelLikeRes;
  json(body: unknown): void;
}

const checkOAuthStartLimit = createRateLimiter({ limit: 10, windowMs: 60_000 });

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  res.setHeader?.('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader?.('Pragma', 'no-cache');
  res.setHeader?.('Referrer-Policy', 'no-referrer');
  res.setHeader?.('X-Content-Type-Options', 'nosniff');

  const rl = checkOAuthStartLimit(`gmail-oauth-start:${extractClientIp(req.headers)}`);
  if (rl.limited) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please retry in a minute.' });
  }

  // Prevent unauthenticated re-authorization once a refresh token is already configured
  if (isGmailOAuthConfigured()) {
    return res.status(403).json({
      error:
        'Gmail OAuth is already configured on this server. Remove GMAIL_OAUTH_REFRESH_TOKEN in environment settings to re-authorize.',
    });
  }

  if (!isGmailOAuthClientConfigured()) {
    return res.status(503).json({
      error:
        'Gmail OAuth client is not configured. Set GMAIL_OAUTH_CLIENT_ID and GMAIL_OAUTH_CLIENT_SECRET on the server first.',
    });
  }

  const redirectUri = resolveGmailRedirectUri(process.env);
  if (!redirectUri) {
    return res.status(400).json({
      error:
        'OAuth redirect URI is not configured. Set GMAIL_OAUTH_REDIRECT_URI or APP_URL on the server.',
    });
  }

  try {
    const clientSecret = String(process.env.GMAIL_OAUTH_CLIENT_SECRET ?? '').trim();
    const { state, nonce, codeVerifier, codeChallenge } = createOAuthState(clientSecret);
    const isHttps = redirectUri.startsWith('https://');
    res.setHeader?.('Set-Cookie', [
      buildOAuthCookie(GMAIL_NONCE_COOKIE, nonce, 600, isHttps),
      buildOAuthCookie(GMAIL_PKCE_COOKIE, codeVerifier, 600, isHttps),
    ]);

    const authUrl = buildGmailAuthUrl({
      state,
      codeChallenge,
      redirectUri,
      env: process.env,
    });

    return res.status(200).json({
      ok: true,
      authUrl,
      redirectUri,
    });
  } catch (err) {
    console.error('Gmail OAuth start failed:', err instanceof Error ? err.message : 'error');
    return res.status(500).json({ error: 'Could not initialize Gmail OAuth authorization.' });
  }
}
