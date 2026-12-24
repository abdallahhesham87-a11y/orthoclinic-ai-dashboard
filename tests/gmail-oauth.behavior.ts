import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGmailAuthUrl,
  buildRawMimeMessage,
  clearGmailAccessTokenCache,
  createOAuthState,
  exchangeGmailAuthCode,
  GMAIL_SEND_SCOPE,
  resolveGmailRedirectUri,
  sendGmailMessage,
  verifyOAuthState,
} from '../server/gmail.ts';
import {
  dispatchRedFlagNotification,
  isEmailDeliveryConfigured,
  sendEmailViaConfiguredProvider,
  type SheetsNotificationsClientLike,
} from '../server/notifications.ts';
import oauthStartHandler from '../api/gmail/oauth/start.ts';
import oauthCallbackHandler from '../api/gmail/oauth/callback.ts';

function createMockSheets(tables: Record<string, unknown[][]>): SheetsNotificationsClientLike {
  const keyFor = (spreadsheetId: string, range: string) =>
    `${spreadsheetId}::${range.split('!')[0].replace(/^'|'$/g, '')}`;
  return {
    spreadsheets: {
      values: {
        async get({ spreadsheetId, range }) {
          return { data: { values: (tables[keyFor(spreadsheetId, range)] ?? []).map((r) => [...r]) } };
        },
        async append({ spreadsheetId, range, requestBody }) {
          const k = keyFor(spreadsheetId, range);
          if (!tables[k]) tables[k] = [];
          for (const row of requestBody.values) tables[k].push([...row]);
          return { data: { updates: { updatedRange: `${range}${tables[k].length}` } } };
        },
        async update({ spreadsheetId, range, requestBody }) {
          const k = keyFor(spreadsheetId, range);
          const m = range.match(/!A(\d+):/);
          const rowNum = m ? Number(m[1]) : 1;
          if (!tables[k]) tables[k] = [];
          tables[k][rowNum - 1] = [...requestBody.values[0]];
          return { data: { updatedRange: range } };
        },
      },
    },
  };
}

test('resolveGmailRedirectUri prefers explicit override, then APP_URL, and rejects unsafe schemes', () => {
  assert.equal(
    resolveGmailRedirectUri({
      GMAIL_OAUTH_REDIRECT_URI: 'https://orthoclinic-ai-dashboard-aast.vercel.app/api/gmail/oauth/callback/',
    }),
    'https://orthoclinic-ai-dashboard-aast.vercel.app/api/gmail/oauth/callback'
  );
  assert.equal(
    resolveGmailRedirectUri({ APP_URL: 'https://orthoclinic-ai-dashboard-aast.vercel.app/' }),
    'https://orthoclinic-ai-dashboard-aast.vercel.app/api/gmail/oauth/callback'
  );
  assert.equal(
    resolveGmailRedirectUri({ APP_URL: 'http://localhost:3000/' }),
    'http://localhost:3000/api/gmail/oauth/callback'
  );
  assert.equal(
    resolveGmailRedirectUri({ GMAIL_OAUTH_REDIRECT_URI: 'http://evil.example.org/cb' }),
    ''
  );
  assert.equal(
    resolveGmailRedirectUri({ GMAIL_OAUTH_REDIRECT_URI: 'javascript:alert(1)' }),
    ''
  );
});

test('createOAuthState and verifyOAuthState enforce HMAC signature, browser nonce binding, and expiry', () => {
  const secret = 'test-client-secret-value';
  const now = 1_700_000_000_000;
  const minted = createOAuthState(secret, now);

  assert.equal(
    verifyOAuthState({ state: minted.state, nonceCookie: minted.nonce, clientSecret: secret, nowMs: now + 1000 }).ok,
    true
  );
  assert.equal(
    verifyOAuthState({ state: minted.state, nonceCookie: 'wrong-nonce', clientSecret: secret, nowMs: now + 1000 }).ok,
    false
  );
  assert.equal(
    verifyOAuthState({ state: `${minted.state}x`, nonceCookie: minted.nonce, clientSecret: secret, nowMs: now + 1000 }).ok,
    false
  );
  assert.equal(
    verifyOAuthState({ state: minted.state, nonceCookie: minted.nonce, clientSecret: 'other-secret', nowMs: now + 1000 }).ok,
    false
  );
  assert.equal(
    verifyOAuthState({ state: minted.state, nonceCookie: minted.nonce, clientSecret: secret, nowMs: now + 11 * 60 * 1000 }).ok,
    false
  );
});

test('buildGmailAuthUrl uses send-only scope, offline access, consent prompt, and S256 PKCE', () => {
  const url = new URL(
    buildGmailAuthUrl({
      state: 'abc.def',
      codeChallenge: 'challenge123',
      redirectUri: 'https://orthoclinic-ai-dashboard-aast.vercel.app/api/gmail/oauth/callback',
      env: { GMAIL_OAUTH_CLIENT_ID: '12345.apps.googleusercontent.com' },
    })
  );
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('scope'), GMAIL_SEND_SCOPE);
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('prompt'), 'consent');
  assert.equal(url.searchParams.get('include_granted_scopes'), 'false');
  assert.equal(url.searchParams.get('code_challenge'), 'challenge123');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('state'), 'abc.def');
});

test('exchangeGmailAuthCode posts form-encoded PKCE exchange and handles errors safely', async () => {
  let capturedBody = '';
  const ok = await exchangeGmailAuthCode({
    code: 'auth-code-123',
    codeVerifier: 'verifier-456',
    redirectUri: 'https://orthoclinic-ai-dashboard-aast.vercel.app/api/gmail/oauth/callback',
    env: {
      GMAIL_OAUTH_CLIENT_ID: 'cid',
      GMAIL_OAUTH_CLIENT_SECRET: 'csec',
    },
    fetchImpl: async (_url, init) => {
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          access_token: 'mock-access',
          refresh_token: 'mock-refresh-token',
          scope: GMAIL_SEND_SCOPE,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.refreshToken, 'mock-refresh-token');
  assert.equal(ok.hasAccessToken, true);
  assert.match(capturedBody, /grant_type=authorization_code/);
  assert.match(capturedBody, /code_verifier=verifier-456/);

  const fail = await exchangeGmailAuthCode({
    code: 'bad-code',
    codeVerifier: 'verifier-456',
    redirectUri: 'https://orthoclinic-ai-dashboard-aast.vercel.app/api/gmail/oauth/callback',
    env: { GMAIL_OAUTH_CLIENT_ID: 'cid', GMAIL_OAUTH_CLIENT_SECRET: 'csec' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }),
  });
  assert.equal(fail.ok, false);
  assert.equal(fail.error, 'invalid_grant');
});

test('buildRawMimeMessage strips CR/LF header injection and encodes UTF-8 subjects safely', () => {
  const raw = buildRawMimeMessage({
    from: 'owner@clinic.example.org',
    to: 'sub@example.org',
    subject: 'Alert: CASE-1\r\nBcc: attacker@evil.example\nUrgent — علامة حمراء',
    text: 'Synthetic red-flag alert body.',
    eventId: 'RF-CASE-1-NEW',
  });
  const decoded = Buffer.from(raw, 'base64url').toString('utf8');
  assert.equal(decoded.includes('\r\nBcc: attacker@evil.example'), false);
  assert.match(decoded, /^From: owner@clinic\.example\.org\r\n/m);
  assert.match(decoded, /^To: sub@example\.org\r\n/m);
  assert.match(decoded, /^Subject: =\?UTF-8\?B\?/m);
  assert.match(decoded, /^X-OrthoClinic-Event-ID: RF-CASE-1-NEW\r\n/m);
  assert.match(decoded, /^Auto-Submitted: auto-generated\r\n/m);
});

test('sendGmailMessage caches access token, sends via Gmail API, and classifies transient vs permanent errors', async () => {
  clearGmailAccessTokenCache();
  let tokenCalls = 0;
  let sendCalls = 0;
  const authHeaders: string[] = [];

  const env = {
    GMAIL_OAUTH_CLIENT_ID: 'cid-cache-test',
    GMAIL_OAUTH_CLIENT_SECRET: 'csec',
    GMAIL_OAUTH_REFRESH_TOKEN: 'rt-cache-test',
    CLINIC_OWNER_EMAIL: 'owner@clinic.example.org',
  };

  const fetchMock: typeof fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('oauth2.googleapis.com/token')) {
      tokenCalls += 1;
      return new Response(
        JSON.stringify({ access_token: 'mock-bearer-tok', expires_in: 3600 }),
        { status: 200 }
      );
    }
    sendCalls += 1;
    const h = (init?.headers ?? {}) as Record<string, string>;
    authHeaders.push(h.Authorization ?? '');
    return new Response(JSON.stringify({ id: `msg-${sendCalls}` }), { status: 200 });
  };

  const r1 = await sendGmailMessage(
    { to: 'owner@clinic.example.org', subject: 'Alert 1', text: 'Body 1', eventId: 'RF-1-NEW' },
    { env, fetchImpl: fetchMock, nowMs: 1_000_000 }
  );
  const r2 = await sendGmailMessage(
    { to: 'sub@example.org', subject: 'Alert 1', text: 'Body 1', eventId: 'RF-1-NEW' },
    { env, fetchImpl: fetchMock, nowMs: 1_010_000 }
  );
  assert.equal(r1.sent, true);
  assert.equal(r2.sent, true);
  assert.equal(tokenCalls, 1); // cached across sends!
  assert.equal(sendCalls, 2);
  assert.deepEqual(authHeaders, ['Bearer mock-bearer-tok', 'Bearer mock-bearer-tok']);

  // invalid_grant is non-transient
  clearGmailAccessTokenCache();
  const badGrant = await sendGmailMessage(
    { to: 'owner@clinic.example.org', subject: 'Alert', text: 'Body' },
    {
      env,
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }),
    }
  );
  assert.equal(badGrant.sent, false);
  assert.equal(badGrant.transient, false);
  assert.equal(badGrant.error, 'gmail_invalid_grant');

  // Unconfigured returns cleanly without attempting fetch
  const unconfigured = await sendGmailMessage(
    { to: 'owner@clinic.example.org', subject: 'Alert', text: 'Body' },
    { env: {} }
  );
  assert.equal(unconfigured.attempted, false);
  assert.equal(unconfigured.error, 'gmail_oauth_not_configured');
});

test('dispatchRedFlagNotification sends owner + verified subscribers via mocked Gmail API and isolates Gmail outages', async () => {
  clearGmailAccessTokenCache();
  const env = {
    GMAIL_OAUTH_CLIENT_ID: 'cid-notif',
    GMAIL_OAUTH_CLIENT_SECRET: 'csec-notif',
    GMAIL_OAUTH_REFRESH_TOKEN: 'rt-notif',
    CLINIC_OWNER_EMAIL: 'owner@clinic.example.org',
  };
  assert.equal(isEmailDeliveryConfigured(env), true);
  // Resend env vars alone must NOT enable email delivery
  assert.equal(
    isEmailDeliveryConfigured({ RESEND_API_KEY: 're_fake', NOTIFICATION_FROM_EMAIL: 'a@b.org' }),
    false
  );

  const tables: Record<string, unknown[][]> = {
    'MAIN::Email_Subscriptions': [
      ['Subscription_ID', 'Email', 'Status', 'Verified_At', 'Critical_Red_Flag_Alerts', 'Unsubscribed_At', 'Updated_At'],
      ['SUB-1', 'verified@example.org', 'SUBSCRIBED', '2026-12-01', 'YES', '', '2026-12-01'],
      ['SUB-2', 'unverified@example.org', 'SUBSCRIBED', '', 'YES', '', '2026-12-01'],
      ['SUB-3', 'unsub@example.org', 'UNSUBSCRIBED', '2026-12-01', 'YES', '2026-12-05', '2026-12-05'],
    ],
  };
  const sheets = createMockSheets(tables);
  const recipients: string[] = [];

  const res = await dispatchRedFlagNotification(
    {
      caseId: 'SYNTH-GMAIL-001',
      redFlagStatus: 'YES',
      severity: 'High',
      diagnosis: '[SYNTHETIC] Acute septic arthritis',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic-ai-dashboard-aast.vercel.app',
    },
    {
      sheetsClient: sheets,
      mainSheetId: 'MAIN',
      env,
      retryDelayMs: 0,
      fetchImpl: async (url, init) => {
        if (String(url).includes('oauth2.googleapis.com/token')) {
          return new Response(JSON.stringify({ access_token: 'tok-1', expires_in: 3600 }), { status: 200 });
        }
        const parsed = JSON.parse(String(init?.body ?? '{}')) as { raw?: string };
        const mime = Buffer.from(parsed.raw ?? '', 'base64url').toString('utf8');
        const toMatch = mime.match(/^To: (.+)$/m);
        if (toMatch) recipients.push(toMatch[1].trim());
        return new Response(JSON.stringify({ id: 'gmail-msg-1' }), { status: 200 });
      },
      webhookOptions: { webhookUrl: '' },
    }
  );
  assert.equal(res.stored, true);
  assert.equal(res.channels?.owner_email.status, 'sent');
  assert.equal(res.channels?.subscriber_emails.sentCount, 1);
  assert.deepEqual(recipients.sort(), ['owner@clinic.example.org', 'verified@example.org']);

  // Provider selection returns gmail_api
  const directRes = await sendEmailViaConfiguredProvider(
    {
      to: 'owner@clinic.example.org',
      recipientType: 'owner',
      eventId: 'RF-GMAIL-CHECK-NEW',
      caseId: 'GMAIL-CHECK',
      eventType: 'new_case_red_flag',
      severity: 'High',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic-ai-dashboard-aast.vercel.app',
      subject: 'Check',
      text: 'Check',
    },
    {
      env,
      fetchImpl: async () => new Response(JSON.stringify({ error: 'service_down' }), { status: 503 }),
    }
  );
  assert.equal(directRes.provider, 'gmail_api');
  assert.equal(directRes.sent, false);
  assert.equal(directRes.transient, true);
});

test('OAuth route handlers enforce lock when configured, set HttpOnly cookies, reject bad CSRF, and set no-store CSP', async () => {
  const savedEnv = { ...process.env };
  try {
    process.env.GMAIL_OAUTH_CLIENT_ID = 'route-test-cid';
    process.env.GMAIL_OAUTH_CLIENT_SECRET = 'route-test-secret';
    process.env.GMAIL_OAUTH_REDIRECT_URI = 'https://orthoclinic-ai-dashboard-aast.vercel.app/api/gmail/oauth/callback';
    delete process.env.GMAIL_OAUTH_REFRESH_TOKEN;

    // Start sets HttpOnly; Secure; SameSite=None cookies
    const startHeaders: Record<string, string | string[]> = {};
    let startStatus = 0;
    let startBody: Record<string, unknown> = {};
    await oauthStartHandler(
      { method: 'GET', headers: { 'x-forwarded-for': '203.0.113.10' } },
      {
        setHeader: (k, v) => { startHeaders[k] = v; },
        status(code) { startStatus = code; return this; },
        json(body) { startBody = body as Record<string, unknown>; },
      }
    );
    assert.equal(startStatus, 200);
    assert.equal(startBody.ok, true);
    assert.match(String(startBody.authUrl), /accounts\.google\.com\/o\/oauth2\/v2\/auth/);
    const setCookies = startHeaders['Set-Cookie'] as string[];
    assert.equal(Array.isArray(setCookies), true);
    assert.ok(setCookies.every((c) => c.includes('HttpOnly') && c.includes('SameSite=None') && c.includes('Secure')));

    // Callback rejects tampered state with 400 + no-store + frame-ancestors 'none'
    const cbHeaders: Record<string, string | string[]> = {};
    let cbStatus = 0;
    let cbHtml = '';
    await oauthCallbackHandler(
      {
        method: 'GET',
        query: { state: 'bad.state', code: 'some-code' },
        headers: { 'x-forwarded-for': '203.0.113.11', cookie: 'orthoclinic_gmail_oauth_nonce=abc' },
      },
      {
        setHeader: (k, v) => { cbHeaders[k] = v; },
        status(code) { cbStatus = code; return this; },
        send(html) { cbHtml = html; },
      }
    );
    assert.equal(cbStatus, 400);
    assert.match(String(cbHeaders['Cache-Control']), /no-store/);
    assert.match(String(cbHeaders['Content-Security-Policy']), /frame-ancestors 'none'/);
    assert.match(cbHtml, /Security Check Failed/);

    // Once refresh token is configured, start returns 403 locked
    process.env.GMAIL_OAUTH_REFRESH_TOKEN = 'already-configured-rt';
    let lockedStatus = 0;
    await oauthStartHandler(
      { method: 'GET', headers: { 'x-forwarded-for': '203.0.113.12' } },
      {
        setHeader: () => {},
        status(code) { lockedStatus = code; return this; },
        json: () => {},
      }
    );
    assert.equal(lockedStatus, 403);
  } finally {
    process.env = savedEnv;
  }
});
