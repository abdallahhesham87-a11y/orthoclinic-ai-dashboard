import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSyntheticCase,
  generateUniqueCaseId,
  isExplicitRedFlagStatus,
  SheetsApiError,
  unsubscribeEmail,
  upsertEmailSubscription,
  ValidationError,
  type SheetsValueClientLike,
} from '../server/sheets.ts';
import {
  buildRedFlagWebhookPayload,
  sendRedFlagWebhook,
  validateWebhookUrl,
} from '../server/webhook.ts';

function createMockSheetsClient(options: {
  tables: Record<string, unknown[][]>;
  failAppend?: boolean;
  failUpdate?: boolean;
  calls?: Array<{ op: string; spreadsheetId: string; range: string; valueInputOption?: string; values?: unknown[][] }>;
}): SheetsValueClientLike {
  const calls = options.calls ?? [];
  const getKey = (spreadsheetId: string, range: string) => {
    const tab = range.split('!')[0].replace(/^'|'$/g, '');
    return `${spreadsheetId}::${tab}`;
  };
  return {
    spreadsheets: {
      values: {
        async get({ spreadsheetId, range }) {
          calls.push({ op: 'get', spreadsheetId, range });
          const key = getKey(spreadsheetId, range);
          return { data: { values: options.tables[key] ?? [] } };
        },
        async append({ spreadsheetId, range, valueInputOption, requestBody }) {
          calls.push({ op: 'append', spreadsheetId, range, valueInputOption, values: requestBody.values });
          if (options.failAppend) {
            const err = new Error('Simulated Google Sheets write outage') as Error & { status?: number };
            err.status = 500;
            throw err;
          }
          const key = getKey(spreadsheetId, range);
          options.tables[key] = [...(options.tables[key] ?? []), ...requestBody.values];
          return { data: { updates: { updatedRange: `${range}2` } } };
        },
        async update({ spreadsheetId, range, valueInputOption, requestBody }) {
          calls.push({ op: 'update', spreadsheetId, range, valueInputOption, values: requestBody.values });
          if (options.failUpdate) {
            const err = new Error('Simulated Google Sheets update outage') as Error & { status?: number };
            err.status = 503;
            throw err;
          }
          return { data: { updatedRange: range } };
        },
      },
    },
  };
}

test('generateUniqueCaseId produces distinct IDs and avoids existing collisions', () => {
  const existing = new Set(['SYNTH-20261224-ABCDEF']);
  const generated = new Set<string>();
  const fixedDate = new Date('2026-12-24T10:00:00Z');

  for (let i = 0; i < 200; i += 1) {
    const id = generateUniqueCaseId([...existing, ...generated], fixedDate);
    assert.match(id, /^SYNTH-20261224-[0-9A-F]{6}$/);
    assert.equal(generated.has(id), false);
    assert.equal(existing.has(id), false);
    generated.add(id);
  }
  assert.equal(generated.size, 200);
});

test('isExplicitRedFlagStatus matches only explicit positive status values and never free text', () => {
  assert.equal(isExplicitRedFlagStatus('YES'), true);
  assert.equal(isExplicitRedFlagStatus('yes'), true);
  assert.equal(isExplicitRedFlagStatus('TRUE'), true);
  assert.equal(isExplicitRedFlagStatus('Flagged'), true);
  assert.equal(isExplicitRedFlagStatus('URGENT'), true);

  assert.equal(isExplicitRedFlagStatus('NO'), false);
  assert.equal(isExplicitRedFlagStatus('no'), false);
  assert.equal(isExplicitRedFlagStatus('Clear'), false);
  assert.equal(isExplicitRedFlagStatus('Indeterminate'), false);
  assert.equal(isExplicitRedFlagStatus(''), false);
  assert.equal(isExplicitRedFlagStatus('suspected cauda equina syndrome'), false);
});

test('createSyntheticCase validates input, writes RAW to external Cases tab, and never touches Patient_Responses', async () => {
  const calls: Array<{ op: string; spreadsheetId: string; range: string; valueInputOption?: string; values?: unknown[][] }> = [];
  const tables: Record<string, unknown[][]> = {
    'CASES_TEST_ID::orthopedic_clinic_43_redflags': [
      [
        'Patient ID',
        'Age',
        'Sex',
        'Diagnosis',
        'Visit Date',
        'Main Complaint',
        'Red Flag Status',
        'Severity',
        'Follow-up Status',
        'Red Flag Details',
        'Recommended Action',
      ],
      ['CASE-001', '40', 'Female', 'Sprain', '2026-12-01', 'Ankle pain', 'NO', 'Low', 'Closed', 'None', 'Routine'],
    ],
  };

  const client = createMockSheetsClient({ tables, calls });

  const created = await createSyntheticCase(
    {
      age: 52,
      sex: 'Male',
      diagnosis: '=HYPERLINK("https://evil.example") Knee pain',
      visitDate: '2026-12-24',
      mainComplaint: 'Acute synthetic knee swelling with fever',
      redFlagStatus: 'YES',
      severity: 'High',
      followUpStatus: 'Urgent escalation',
      redFlagDetails: 'Synthetic fever + acute swelling',
      isSynthetic: true,
    },
    {
      sheetsClient: client,
      casesSheetId: 'CASES_TEST_ID',
      casesTab: 'orthopedic_clinic_43_redflags',
      now: new Date('2026-12-24T12:00:00Z'),
    }
  );

  assert.equal(created.ok, true);
  assert.equal(created.redFlagStatus, 'YES');
  assert.equal(created.isSynthetic, true);
  assert.match(created.caseId, /^SYNTH-20261224-[0-9A-F]{6}$/);

  const appendCall = calls.find((c) => c.op === 'append');
  assert.ok(appendCall);
  assert.equal(appendCall.valueInputOption, 'RAW');
  assert.equal(appendCall.spreadsheetId, 'CASES_TEST_ID');
  assert.doesNotMatch(appendCall.range, /Patient_Responses/);
  assert.equal((appendCall.values?.[0] as string[])[0], created.caseId);
  assert.equal((appendCall.values?.[0] as string[])[6], 'YES');
  assert.match((appendCall.values?.[0] as string[])[3], /^\[SYNTHETIC\]/);

  await assert.rejects(
    () =>
      createSyntheticCase(
        {
          age: 35,
          sex: 'Female',
          diagnosis: 'Test',
          visitDate: '2026-12-24',
          mainComplaint: 'Pain',
          redFlagStatus: 'NO',
          isSynthetic: true,
        },
        {
          sheetsClient: client,
          casesSheetId: 'MAIN_ID',
          casesTab: 'Patient_Responses',
        }
      ),
    (err: unknown) => err instanceof ValidationError && err.statusCode === 403
  );
});

test('createSyntheticCase rejects non-synthetic input and never reports success if sheet write fails', async () => {
  const tables: Record<string, unknown[][]> = {
    'CASES_TEST_ID::orthopedic_clinic_43_redflags': [
      ['Patient ID', 'Age', 'Sex', 'Diagnosis', 'Visit Date', 'Main Complaint', 'Red Flag Status'],
    ],
  };
  const failingClient = createMockSheetsClient({ tables, failAppend: true });

  await assert.rejects(
    () =>
      createSyntheticCase(
        {
          age: 45,
          sex: 'Male',
          diagnosis: 'Back pain',
          visitDate: '2026-12-24',
          mainComplaint: 'Low back pain',
          redFlagStatus: 'NO',
          isSynthetic: false,
        },
        { sheetsClient: failingClient, casesSheetId: 'CASES_TEST_ID', casesTab: 'orthopedic_clinic_43_redflags' }
      ),
    ValidationError
  );

  await assert.rejects(
    () =>
      createSyntheticCase(
        {
          age: 45,
          sex: 'Male',
          diagnosis: 'Back pain',
          visitDate: '2026-12-24',
          mainComplaint: 'Low back pain',
          redFlagStatus: 'YES',
          redFlagDetails: 'Synthetic saddle anesthesia',
          isSynthetic: true,
        },
        { sheetsClient: failingClient, casesSheetId: 'CASES_TEST_ID', casesTab: 'orthopedic_clinic_43_redflags' }
      ),
    SheetsApiError
  );
});

test('email subscription validates email and explicit consent, updates duplicates, supports unsubscribe, and handles write failures', async () => {
  const calls: Array<{ op: string; spreadsheetId: string; range: string; valueInputOption?: string; values?: unknown[][] }> = [];
  const tables: Record<string, unknown[][]> = {
    'MAIN_TEST_ID::Email_Subscriptions': [
      ['Subscription_ID', 'Email', 'Consent', 'Status', 'Subscribed_At', 'Unsubscribed_At', 'Updated_At'],
    ],
  };

  const client = createMockSheetsClient({ tables, calls });

  await assert.rejects(
    () => upsertEmailSubscription({ email: 'bad-email', consent: true }, { sheetsClient: client, mainSheetId: 'MAIN_TEST_ID' }),
    ValidationError
  );
  await assert.rejects(
    () => upsertEmailSubscription({ email: 'reviewer@example.org', consent: false }, { sheetsClient: client, mainSheetId: 'MAIN_TEST_ID' }),
    ValidationError
  );

  const sub1 = await upsertEmailSubscription(
    { email: 'Reviewer@Example.org', consent: true },
    { sheetsClient: client, mainSheetId: 'MAIN_TEST_ID', now: new Date('2026-12-24T09:00:00Z') }
  );
  assert.equal(sub1.ok, true);
  assert.equal(sub1.status, 'SUBSCRIBED');
  assert.equal(sub1.alreadyExisted, false);
  assert.equal(tables['MAIN_TEST_ID::Email_Subscriptions'].length, 2);

  // Re-subscribing updates row 2 instead of duplicating
  const sub2 = await upsertEmailSubscription(
    { email: 'reviewer@example.org', consent: true },
    { sheetsClient: client, mainSheetId: 'MAIN_TEST_ID', now: new Date('2026-12-24T09:05:00Z') }
  );
  assert.equal(sub2.alreadyExisted, true);
  assert.equal(tables['MAIN_TEST_ID::Email_Subscriptions'].length, 2);

  // Unsubscribe missing email returns 404
  await assert.rejects(
    () => unsubscribeEmail({ email: 'missing@example.org' }, { sheetsClient: client, mainSheetId: 'MAIN_TEST_ID' }),
    (err: unknown) => err instanceof ValidationError && err.statusCode === 404
  );

  // Unsubscribe existing email updates row 2 to UNSUBSCRIBED
  const unsub = await unsubscribeEmail(
    { email: 'reviewer@example.org' },
    { sheetsClient: client, mainSheetId: 'MAIN_TEST_ID', now: new Date('2026-12-24T09:10:00Z') }
  );
  assert.equal(unsub.ok, true);
  assert.equal(unsub.status, 'UNSUBSCRIBED');
  const updateCall = calls.filter((c) => c.op === 'update').at(-1);
  assert.ok(updateCall);
  assert.equal(updateCall.valueInputOption, 'RAW');
  assert.equal(updateCall.range, "'Email_Subscriptions'!A2:G2");
  assert.equal((updateCall.values?.[0] as string[])[2], 'NO');
  assert.equal((updateCall.values?.[0] as string[])[3], 'UNSUBSCRIBED');
  assert.equal((updateCall.values?.[0] as string[])[5], '2026-12-24T09:10:00.000Z');

  // Sheet write failure throws SheetsApiError (never reports success)
  const failingSubClient = createMockSheetsClient({ tables, failUpdate: true });
  await assert.rejects(
    () => unsubscribeEmail({ email: 'reviewer@example.org' }, { sheetsClient: failingSubClient, mainSheetId: 'MAIN_TEST_ID' }),
    SheetsApiError
  );
});

test('webhook payload is strictly minimal, validates URL safety, skips non-YES cases, and handles delivery failures safely', async () => {
  assert.equal(validateWebhookUrl('https://hooks.zapier.com/hooks/catch/12345/abcdef/').ok, true);
  assert.equal(validateWebhookUrl('http://hooks.zapier.com/hooks/catch/12345/abcdef/').ok, false);
  assert.equal(validateWebhookUrl('https://127.0.0.1/hook').ok, false);
  assert.equal(validateWebhookUrl('https://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(validateWebhookUrl('https://10.0.0.5/hook').ok, false);
  assert.equal(validateWebhookUrl('https://user:pass@hooks.zapier.com/hook').ok, false);

  const payload = buildRedFlagWebhookPayload({
    caseId: 'SYNTH-20261224-123ABC',
    redFlagStatus: 'YES',
    isSynthetic: true,
    dashboardUrl: 'https://orthoclinic.example.org',
  });
  assert.deepEqual(Object.keys(payload).sort(), [
    'case_id',
    'dashboard_url',
    'event_type',
    'is_synthetic',
    'red_flag_status',
  ]);
  assert.equal(payload.event_type, 'new_case');
  assert.equal(payload.red_flag_status, 'YES');

  // Non-YES case never triggers webhook
  const skipped = await sendRedFlagWebhook(
    { caseId: 'SYNTH-20261224-000001', redFlagStatus: 'NO', isSynthetic: true, dashboardUrl: 'https://orthoclinic.example.org' },
    { webhookUrl: 'https://hooks.zapier.com/hooks/catch/123/abc/' }
  );
  assert.deepEqual(skipped, { attempted: false, sent: false, reason: 'not_red_flag' });

  // Unset webhook URL returns cleanly
  const unset = await sendRedFlagWebhook(
    { caseId: 'SYNTH-20261224-000002', redFlagStatus: 'YES', isSynthetic: true, dashboardUrl: 'https://orthoclinic.example.org' },
    { webhookUrl: '' }
  );
  assert.deepEqual(unset, { attempted: false, sent: false, reason: 'webhook_not_configured' });

  // Successful POST sends minimal payload and blocks redirects
  let capturedBody = '';
  let capturedRedirect = '';
  const sentOk = await sendRedFlagWebhook(
    { caseId: 'SYNTH-20261224-000003', redFlagStatus: 'YES', isSynthetic: true, dashboardUrl: 'https://orthoclinic.example.org' },
    {
      webhookUrl: 'https://hooks.zapier.com/hooks/catch/123/abc/',
      fetchImpl: async (_url, init) => {
        capturedBody = String(init?.body ?? '');
        capturedRedirect = String(init?.redirect ?? '');
        return new Response('ok', { status: 200 });
      },
    }
  );
  assert.equal(sentOk.attempted, true);
  assert.equal(sentOk.sent, true);
  assert.equal(sentOk.status, 200);
  assert.equal(capturedRedirect, 'error');
  assert.deepEqual(JSON.parse(capturedBody), {
    event_type: 'new_case',
    case_id: 'SYNTH-20261224-000003',
    red_flag_status: 'YES',
    is_synthetic: true,
    dashboard_url: 'https://orthoclinic.example.org',
  });

  // HTTP 500 failure is handled without throwing
  const httpFail = await sendRedFlagWebhook(
    { caseId: 'SYNTH-20261224-000004', redFlagStatus: 'YES', isSynthetic: true, dashboardUrl: 'https://orthoclinic.example.org' },
    {
      webhookUrl: 'https://hooks.zapier.com/hooks/catch/123/abc/',
      fetchImpl: async () => new Response('err', { status: 500 }),
    }
  );
  assert.deepEqual(httpFail, { attempted: true, sent: false, status: 500, reason: 'webhook_http_500' });

  // Network error is handled without throwing
  const netFail = await sendRedFlagWebhook(
    { caseId: 'SYNTH-20261224-000005', redFlagStatus: 'YES', isSynthetic: true, dashboardUrl: 'https://orthoclinic.example.org' },
    {
      webhookUrl: 'https://hooks.zapier.com/hooks/catch/123/abc/',
      fetchImpl: async () => {
        throw new Error('ECONNRESET');
      },
    }
  );
  assert.deepEqual(netFail, { attempted: true, sent: false, reason: 'webhook_network_error' });

  // Timeout is handled cleanly
  const timeoutFail = await sendRedFlagWebhook(
    { caseId: 'SYNTH-20261224-000006', redFlagStatus: 'YES', isSynthetic: true, dashboardUrl: 'https://orthoclinic.example.org' },
    {
      webhookUrl: 'https://hooks.zapier.com/hooks/catch/123/abc/',
      timeoutMs: 25,
      fetchImpl: async (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        }),
    }
  );
  assert.deepEqual(timeoutFail, { attempted: true, sent: false, reason: 'webhook_timeout' });
});
