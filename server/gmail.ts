import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
export const GMAIL_CALLBACK_PATH = '/api/gmail/oauth/callback';
export const GMAIL_NONCE_COOKIE = 'orthoclinic_gmail_oauth_nonce';
export const GMAIL_PKCE_COOKIE = 'orthoclinic_gmail_oauth_pkce';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

const DEFAULT_TIMEOUT_MS = 5000;
const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const ACCESS_TOKEN_EXPIRY_BUFFER_MS = 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface GmailEmailPayload {
  to: string;
  subject: string;
  text: string;
  from?: string;
  eventId?: string;
  messageIdSeed?: string;
}

export interface GmailSendResult {
  attempted: boolean;
  sent: boolean;
  status?: number;
  transient?: boolean;
  error?: string;
  provider: 'gmail_api';
}

export interface GmailOAuthEnv {
  GMAIL_OAUTH_CLIENT_ID?: string;
  GMAIL_OAUTH_CLIENT_SECRET?: string;
  GMAIL_OAUTH_REFRESH_TOKEN?: string;
  GMAIL_OAUTH_REDIRECT_URI?: string;
  GMAIL_SENDER_EMAIL?: string;
  CLINIC_OWNER_EMAIL?: string;
  APP_URL?: string;
  [key: string]: string | undefined;
}

interface CachedAccessToken {
  cacheKey: string;
  accessToken: string;
  expiresAt: number;
}

let cachedAccessToken: CachedAccessToken | null = null;

export function clearGmailAccessTokenCache(): void {
  cachedAccessToken = null;
}

export function isGmailOAuthClientConfigured(
  env: GmailOAuthEnv = process.env
): boolean {
  const clientId = String(env.GMAIL_OAUTH_CLIENT_ID ?? '').trim();
  const clientSecret = String(env.GMAIL_OAUTH_CLIENT_SECRET ?? '').trim();
  return Boolean(clientId && clientSecret);
}

export function isGmailOAuthConfigured(
  env: GmailOAuthEnv = process.env
): boolean {
  return (
    isGmailOAuthClientConfigured(env) &&
    Boolean(String(env.GMAIL_OAUTH_REFRESH_TOKEN ?? '').trim())
  );
}

export function resolveGmailSenderEmail(
  env: GmailOAuthEnv = process.env
): string {
  const explicit = String(env.GMAIL_SENDER_EMAIL ?? '').trim().toLowerCase();
  if (EMAIL_RE.test(explicit)) return explicit;
  const owner = String(env.CLINIC_OWNER_EMAIL ?? '').trim().toLowerCase();
  return EMAIL_RE.test(owner) ? owner : '';
}

function isSafeRedirectBase(rawUrl: string): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalHttp) return '';
    if (parsed.username || parsed.password) return '';
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function resolveGmailRedirectUri(
  env: GmailOAuthEnv = process.env,
  fallbackOrigin?: string
): string {
  const explicit = String(env.GMAIL_OAUTH_REDIRECT_URI ?? '').trim();
  if (explicit) {
    return isSafeRedirectBase(explicit);
  }
  const appUrlBase = isSafeRedirectBase(String(env.APP_URL ?? ''));
  if (appUrlBase) {
    return `${appUrlBase}${GMAIL_CALLBACK_PATH}`;
  }
  const fallbackBase = isSafeRedirectBase(String(fallbackOrigin ?? ''));
  if (fallbackBase) {
    return `${fallbackBase}${GMAIL_CALLBACK_PATH}`;
  }
  return '';
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function sha256Base64Url(value: string): string {
  return createHash('sha256').update(value, 'ascii').digest('base64url');
}

function stateSigningKey(clientSecret: string): Buffer {
  return createHash('sha256')
    .update(`orthoclinic-gmail-oauth-state:${clientSecret}`, 'utf8')
    .digest();
}

function safeEqualUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Generates a stateless HMAC-SHA256 signed OAuth CSRF state bound to a
 * browser-only nonce cookie, plus a PKCE S256 verifier/challenge pair.
 * Stateless design ensures start and callback work reliably across Vercel replicas.
 */
export function createOAuthState(
  clientSecret: string,
  nowMs: number = Date.now()
): {
  state: string;
  nonce: string;
  codeVerifier: string;
  codeChallenge: string;
  expiresAt: number;
} {
  if (!clientSecret.trim()) {
    throw new Error('GMAIL_OAUTH_CLIENT_SECRET is required to sign OAuth state.');
  }
  const nonce = randomBytes(24).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = sha256Base64Url(codeVerifier);
  const expiresAt = nowMs + STATE_TTL_MS;

  const payloadB64 = Buffer.from(
    JSON.stringify({ n: sha256Hex(nonce), exp: expiresAt }),
    'utf8'
  ).toString('base64url');
  const sig = createHmac('sha256', stateSigningKey(clientSecret))
    .update(payloadB64, 'utf8')
    .digest('base64url');

  return {
    state: `${payloadB64}.${sig}`,
    nonce,
    codeVerifier,
    codeChallenge,
    expiresAt,
  };
}

export function verifyOAuthState(params: {
  state: string;
  nonceCookie: string;
  clientSecret: string;
  nowMs?: number;
}): { ok: true } | { ok: false; reason: string } {
  const { state, nonceCookie, clientSecret, nowMs = Date.now() } = params;
  if (!clientSecret.trim()) return { ok: false, reason: 'missing_client_secret' };
  if (!state || !nonceCookie) return { ok: false, reason: 'missing_state_or_cookie' };

  const dotIdx = state.indexOf('.');
  if (dotIdx <= 0 || dotIdx === state.length - 1 || state.indexOf('.', dotIdx + 1) >= 0) {
    return { ok: false, reason: 'malformed_state' };
  }

  const payloadB64 = state.slice(0, dotIdx);
  const sig = state.slice(dotIdx + 1);
  const expectedSig = createHmac('sha256', stateSigningKey(clientSecret))
    .update(payloadB64, 'utf8')
    .digest('base64url');
  if (!safeEqualUtf8(sig, expectedSig)) {
    return { ok: false, reason: 'invalid_state_signature' };
  }

  let payload: { n?: unknown; exp?: unknown };
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'invalid_state_payload' };
  }

  if (typeof payload.exp !== 'number' || nowMs > payload.exp) {
    return { ok: false, reason: 'state_expired' };
  }
  if (typeof payload.n !== 'string' || !safeEqualUtf8(payload.n, sha256Hex(nonceCookie))) {
    return { ok: false, reason: 'nonce_mismatch' };
  }

  return { ok: true };
}

export function buildGmailAuthUrl(params: {
  state: string;
  codeChallenge: string;
  redirectUri: string;
  env?: GmailOAuthEnv;
}): string {
  const env = params.env ?? process.env;
  const clientId = String(env.GMAIL_OAUTH_CLIENT_ID ?? '').trim();
  if (!clientId) throw new Error('GMAIL_OAUTH_CLIENT_ID is not configured.');
  if (!params.redirectUri) throw new Error('Gmail OAuth redirect URI is not configured.');

  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', GMAIL_SEND_SCOPE);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('include_granted_scopes', 'false');
  url.searchParams.set('state', params.state);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export async function exchangeGmailAuthCode(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  env?: GmailOAuthEnv;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<{
  ok: boolean;
  refreshToken?: string;
  hasAccessToken?: boolean;
  scope?: string;
  status?: number;
  error?: string;
}> {
  const env = params.env ?? process.env;
  const clientId = String(env.GMAIL_OAUTH_CLIENT_ID ?? '').trim();
  const clientSecret = String(env.GMAIL_OAUTH_CLIENT_SECRET ?? '').trim();
  if (!clientId || !clientSecret) {
    return { ok: false, error: 'oauth_client_not_configured' };
  }
  if (!params.code.trim()) {
    return { ok: false, error: 'missing_auth_code' };
  }
  const fetchFn = params.fetchImpl ?? globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code.trim(),
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
    });
    const res = await fetchFn(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
      redirect: 'error',
    });
    const data = (await res.json().catch(() => null)) as {
      access_token?: unknown;
      refresh_token?: unknown;
      scope?: unknown;
      error?: unknown;
    } | null;

    if (!res.ok) {
      const codeErr = typeof data?.error === 'string' ? data.error : `token_http_${res.status}`;
      return { ok: false, status: res.status, error: codeErr };
    }

    const refreshToken =
      typeof data?.refresh_token === 'string' && data.refresh_token.trim()
        ? data.refresh_token.trim()
        : undefined;
    const hasAccessToken =
      typeof data?.access_token === 'string' && data.access_token.trim().length > 0;
    const scope = typeof data?.scope === 'string' ? data.scope : undefined;
    return { ok: true, refreshToken, hasAccessToken, scope, status: res.status };
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
    return {
      ok: false,
      error: isAbort ? 'token_exchange_timeout' : 'token_exchange_network_error',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function getGmailAccessToken(options: {
  env?: GmailOAuthEnv;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  nowMs?: number;
  bypassCache?: boolean;
} = {}): Promise<{
  ok: true;
  accessToken: string;
} | {
  ok: false;
  status?: number;
  transient: boolean;
  error: string;
}> {
  const env = options.env ?? process.env;
  const nowMs = options.nowMs ?? Date.now();
  const clientId = String(env.GMAIL_OAUTH_CLIENT_ID ?? '').trim();
  const clientSecret = String(env.GMAIL_OAUTH_CLIENT_SECRET ?? '').trim();
  const refreshToken = String(env.GMAIL_OAUTH_REFRESH_TOKEN ?? '').trim();

  if (!clientId || !clientSecret || !refreshToken) {
    return { ok: false, transient: false, error: 'gmail_oauth_not_configured' };
  }

  const cacheKey = sha256Hex(`${clientId}:${refreshToken}`);
  if (
    !options.bypassCache &&
    cachedAccessToken &&
    cachedAccessToken.cacheKey === cacheKey &&
    nowMs < cachedAccessToken.expiresAt - ACCESS_TOKEN_EXPIRY_BUFFER_MS
  ) {
    return { ok: true, accessToken: cachedAccessToken.accessToken };
  }

  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
    });
    const res = await fetchFn(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
      redirect: 'error',
    });
    const data = (await res.json().catch(() => null)) as {
      access_token?: unknown;
      expires_in?: unknown;
      error?: unknown;
    } | null;

    if (!res.ok) {
      const oauthErr = typeof data?.error === 'string' ? data.error : '';
      if (oauthErr === 'invalid_grant' || res.status === 401) {
        return { ok: false, status: res.status, transient: false, error: 'gmail_invalid_grant' };
      }
      return {
        ok: false,
        status: res.status,
        transient: res.status === 429 || res.status >= 500,
        error: `gmail_token_http_${res.status}`,
      };
    }

    const accessToken = typeof data?.access_token === 'string' ? data.access_token.trim() : '';
    if (!accessToken) {
      return { ok: false, status: res.status, transient: true, error: 'gmail_token_missing' };
    }
    const expiresInSec =
      typeof data?.expires_in === 'number' && data.expires_in > 0 ? data.expires_in : 3600;
    cachedAccessToken = {
      cacheKey,
      accessToken,
      expiresAt: nowMs + expiresInSec * 1000,
    };
    return { ok: true, accessToken };
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
    return {
      ok: false,
      transient: true,
      error: isAbort ? 'gmail_token_timeout' : 'gmail_token_network_error',
    };
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeHeaderValue(value: string, maxLen = 240): string {
  return String(value ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function encodeSubjectHeader(subject: string): string {
  const clean = sanitizeHeaderValue(subject, 240);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

/**
 * Builds an RFC 2822 UTF-8 plain-text message encoded as URL-safe base64url
 * with strict CR/LF header-injection stripping.
 */
export function buildRawMimeMessage(payload: GmailEmailPayload): string {
  const to = sanitizeHeaderValue(payload.to, 254).toLowerCase();
  if (!EMAIL_RE.test(to)) {
    throw new Error('Invalid recipient email address.');
  }
  const headers: string[] = [];
  if (payload.from) {
    const from = sanitizeHeaderValue(payload.from, 254).toLowerCase();
    if (EMAIL_RE.test(from)) headers.push(`From: ${from}`);
  }
  headers.push(`To: ${to}`);
  headers.push(`Subject: ${encodeSubjectHeader(payload.subject)}`);
  headers.push('MIME-Version: 1.0');
  headers.push('Content-Type: text/plain; charset="UTF-8"');
  headers.push('Content-Transfer-Encoding: base64');
  headers.push('Auto-Submitted: auto-generated');
  if (payload.eventId) {
    headers.push(`X-OrthoClinic-Event-ID: ${sanitizeHeaderValue(payload.eventId, 128)}`);
    const idSeed = sha256Hex(`${payload.eventId}:${payload.messageIdSeed ?? to}`).slice(0, 24);
    headers.push(`Message-ID: <${idSeed}@orthoclinic.local>`);
  }

  const bodyB64 = Buffer.from(String(payload.text ?? ''), 'utf8')
    .toString('base64')
    .replace(/(.{76})/g, '$1\r\n')
    .trim();

  const rawMime = `${headers.join('\r\n')}\r\n\r\n${bodyB64}\r\n`;
  return Buffer.from(rawMime, 'utf8').toString('base64url');
}

export async function sendGmailMessage(
  payload: GmailEmailPayload,
  options: {
    env?: GmailOAuthEnv;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    nowMs?: number;
  } = {}
): Promise<GmailSendResult> {
  const env = options.env ?? process.env;
  if (!isGmailOAuthConfigured(env)) {
    return {
      attempted: false,
      sent: false,
      transient: false,
      error: 'gmail_oauth_not_configured',
      provider: 'gmail_api',
    };
  }

  const tokenRes = await getGmailAccessToken({
    env,
    fetchImpl: options.fetchImpl,
    timeoutMs: options.timeoutMs,
    nowMs: options.nowMs,
  });
  if (!tokenRes.ok) {
    return {
      attempted: true,
      sent: false,
      ...(tokenRes.status !== undefined ? { status: tokenRes.status } : {}),
      transient: tokenRes.transient,
      error: tokenRes.error,
      provider: 'gmail_api',
    };
  }

  let raw: string;
  try {
    raw = buildRawMimeMessage({
      ...payload,
      from: payload.from ?? resolveGmailSenderEmail(env),
    });
  } catch {
    return {
      attempted: false,
      sent: false,
      transient: false,
      error: 'gmail_invalid_message',
      provider: 'gmail_api',
    };
  }

  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const res = await fetchFn(GMAIL_SEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenRes.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
      signal: controller.signal,
      redirect: 'error',
    });

    if (!res.ok) {
      if (res.status === 401) {
        clearGmailAccessTokenCache();
      }
      return {
        attempted: true,
        sent: false,
        status: res.status,
        transient: res.status === 401 || res.status === 429 || res.status >= 500,
        error: `gmail_send_http_${res.status}`,
        provider: 'gmail_api',
      };
    }

    return {
      attempted: true,
      sent: true,
      status: res.status,
      provider: 'gmail_api',
    };
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
    return {
      attempted: true,
      sent: false,
      transient: true,
      error: isAbort ? 'gmail_send_timeout' : 'gmail_send_network_error',
      provider: 'gmail_api',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function buildOAuthCookie(
  name: string,
  value: string,
  maxAgeSec: number,
  isHttps: boolean
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'HttpOnly',
    'Path=/api/gmail/oauth/callback',
    `Max-Age=${maxAgeSec}`,
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function escapeHtmlText(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
