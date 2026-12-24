import assert from 'node:assert/strict';
import test from 'node:test';
import analyzeReportImageHandler from '../api/analyze-report-image.ts';
import { buildSubscriptionRowValues, validateSubscriptionInput } from '../server/sheets.ts';

function makeMockRes() {
  let statusCode = 200;
  let payload: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: unknown) {
      payload = body;
    },
  };
  return {
    res,
    get statusCode() {
      return statusCode;
    },
    get payload() {
      return payload as Record<string, unknown>;
    },
  };
}

test('validateSubscriptionInput supports explicit criticalRedFlagAlerts flag', () => {
  const defaulted = validateSubscriptionInput({ email: 'rev@example.org', consent: true }, true);
  assert.equal(defaulted.criticalRedFlagAlerts, true);

  const optedOut = validateSubscriptionInput(
    { email: 'rev@example.org', consent: true, criticalRedFlagAlerts: false },
    true
  );
  assert.equal(optedOut.consent, true);
  assert.equal(optedOut.criticalRedFlagAlerts, false);
});

test('buildSubscriptionRowValues writes Critical_Red_Flag_Alerts separately and never fabricates Verified_At', () => {
  const headers = [
    'Subscription_ID',
    'Email',
    'Status',
    'Consent',
    'Critical_Red_Flag_Alerts',
    'Verified_At',
    'Updated_At',
  ];
  const row = buildSubscriptionRowValues(headers, {
    subscriptionId: 'SUB-TEST',
    email: 'rev@example.org',
    status: 'SUBSCRIBED',
    consented: true,
    criticalRedFlagAlerts: false,
    subscribedAt: '2026-12-24T00:00:00.000Z',
    unsubscribedAt: '',
    updatedAt: '2026-12-24T00:00:00.000Z',
  });
  assert.equal(row[2], 'SUBSCRIBED');
  assert.equal(row[3], 'YES');
  assert.equal(row[4], 'NO');
  assert.equal(row[5], '');
});

test('api/analyze-report-image validates method, MIME, base64, size limit, and missing server key', async () => {
  const wrongMethod = makeMockRes();
  await analyzeReportImageHandler({ method: 'GET', headers: { 'x-forwarded-for': '10.0.0.1' } }, wrongMethod.res);
  assert.equal(wrongMethod.statusCode, 405);

  const badMime = makeMockRes();
  await analyzeReportImageHandler(
    {
      method: 'POST',
      headers: { 'x-forwarded-for': '10.0.0.2' },
      body: { imageBase64: 'YWJj', mimeType: 'application/pdf', reportCategory: 'bloodwork', language: 'en' },
    },
    badMime.res
  );
  assert.equal(badMime.statusCode, 400);

  const emptyImg = makeMockRes();
  await analyzeReportImageHandler(
    {
      method: 'POST',
      headers: { 'x-forwarded-for': '10.0.0.3' },
      body: { imageBase64: '', mimeType: 'image/jpeg', reportCategory: 'auto', language: 'en' },
    },
    emptyImg.res
  );
  assert.equal(emptyImg.statusCode, 400);

  const oversized = Buffer.alloc(5 * 1024 * 1024 + 16, 1).toString('base64');
  const tooBig = makeMockRes();
  await analyzeReportImageHandler(
    {
      method: 'POST',
      headers: { 'x-forwarded-for': '10.0.0.4' },
      body: { imageBase64: oversized, mimeType: 'image/jpeg', reportCategory: 'radiology', language: 'en' },
    },
    tooBig.res
  );
  assert.equal(tooBig.statusCode, 413);

  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const noKey = makeMockRes();
    await analyzeReportImageHandler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.5' },
        body: { imageBase64: Buffer.from('tiny').toString('base64'), mimeType: 'image/png', reportCategory: 'bloodwork', language: 'ar' },
      },
      noKey.res
    );
    assert.equal(noKey.statusCode, 503);
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});
