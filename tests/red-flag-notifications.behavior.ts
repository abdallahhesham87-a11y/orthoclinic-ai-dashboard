import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveRedFlagEventId,
  dispatchRedFlagNotification,
  getEligibleRedFlagSubscribers,
  listPersistentNotifications,
  markPersistentNotificationsRead,
  sendEmailViaConfiguredProvider,
  type EmailSendPayload,
  type SheetsNotificationsClientLike,
} from '../server/notifications.ts';

function createStatefulMockSheets(initialTables: Record<string, unknown[][]>) {
  const tables: Record<string, unknown[][]> = {};
  for (const [k, v] of Object.entries(initialTables)) {
    tables[k] = v.map((row) => [...row]);
  }
  const keyFor = (spreadsheetId: string, range: string) => {
    const tab = range.split('!')[0].replace(/^'|'$/g, '');
    return `${spreadsheetId}::${tab}`;
  };
  const client: SheetsNotificationsClientLike = {
    spreadsheets: {
      values: {
        async get({ spreadsheetId, range }) {
          const key = keyFor(spreadsheetId, range);
          return { data: { values: (tables[key] ?? []).map((r) => [...r]) } };
        },
        async append({ spreadsheetId, range, requestBody }) {
          const key = keyFor(spreadsheetId, range);
          if (!tables[key]) tables[key] = [];
          for (const row of requestBody.values) tables[key].push([...row]);
          return { data: { updates: { updatedRange: `${range}${tables[key].length}` } } };
        },
        async update({ spreadsheetId, range, requestBody }) {
          const key = keyFor(spreadsheetId, range);
          const m = range.match(/!A(\d+):/);
          const rowNum = m ? Number(m[1]) : 1;
          if (!tables[key]) tables[key] = [];
          tables[key][rowNum - 1] = [...requestBody.values[0]];
          return { data: { updatedRange: range } };
        },
      },
      async batchUpdate({ spreadsheetId, requestBody }) {
        for (const req of requestBody.requests as Array<{ addSheet?: { properties?: { title?: string } } }>) {
          const title = req?.addSheet?.properties?.title;
          if (title) tables[`${spreadsheetId}::${title}`] = [];
        }
        return {};
      },
    },
  };
  return { client, tables };
}

const SUBSCRIBER_HEADERS = [
  'Subscription_ID',
  'Email',
  'Status',
  'Verified_At',
  'Critical_Red_Flag_Alerts',
  'Unsubscribed_At',
  'Updated_At',
];

function baseTables() {
  return {
    'MAIN::Email_Subscriptions': [
      SUBSCRIBER_HEADERS,
      // Eligible active verified subscriber #1
      ['SUB-1', 'verified1@example.org', 'SUBSCRIBED', '2026-12-01T00:00:00Z', 'YES', '', '2026-12-01T00:00:00Z'],
      // Eligible active verified subscriber #2 (duplicate row should be deduped)
      ['SUB-2', 'verified2@example.org', 'SUBSCRIBED', '2026-12-02T00:00:00Z', 'YES', '', '2026-12-02T00:00:00Z'],
      ['SUB-2B', 'VERIFIED2@example.org', 'SUBSCRIBED', '2026-12-02T00:00:00Z', 'YES', '', '2026-12-02T00:00:00Z'],
      // Unverified subscriber (must NOT receive email)
      ['SUB-3', 'unverified@example.org', 'SUBSCRIBED', '', 'YES', '', '2026-12-02T00:00:00Z'],
      // Unsubscribed user (must NOT receive email)
      ['SUB-4', 'unsub@example.org', 'UNSUBSCRIBED', '2026-12-01T00:00:00Z', 'YES', '2026-12-10T00:00:00Z', '2026-12-10T00:00:00Z'],
      // Verified but Critical_Red_Flag_Alerts = NO (must NOT receive email)
      ['SUB-5', 'optout-alerts@example.org', 'SUBSCRIBED', '2026-12-01T00:00:00Z', 'NO', '', '2026-12-01T00:00:00Z'],
      // Owner is also in sheet — must NOT be double-emailed as a subscriber
      ['SUB-OWNER', 'owner@clinic.example.org', 'SUBSCRIBED', '2026-12-01T00:00:00Z', 'YES', '', '2026-12-01T00:00:00Z'],
    ],
  };
}

test('Scenarios 1, 2, 3, 7, 8: YES red-flag notifies owner + eligible verified subscribers + Zapier webhook and persists notification + read state across refresh', async () => {
  const { client, tables } = createStatefulMockSheets(baseTables());
  const sentEmails: EmailSendPayload[] = [];
  const webhookCalls: string[] = [];

  const res = await dispatchRedFlagNotification(
    {
      caseId: 'SYNTH-20261224-RED001',
      redFlagStatus: 'YES',
      severity: 'High',
      diagnosis: '[SYNTHETIC] Suspected cauda equina syndrome',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic.example.org',
    },
    {
      sheetsClient: client,
      mainSheetId: 'MAIN',
      env: { CLINIC_OWNER_EMAIL: 'owner@clinic.example.org' },
      retryDelayMs: 0,
      emailSender: async (payload) => {
        sentEmails.push(payload);
        return { attempted: true, sent: true, status: 200, provider: 'custom' };
      },
      webhookOptions: {
        webhookUrl: 'https://hooks.zapier.com/hooks/catch/12345/abc/',
        fetchImpl: async (_url, init) => {
          webhookCalls.push(String(init?.body ?? ''));
          return new Response('ok', { status: 200 });
        },
      },
    }
  );

  // 1. In-app notification created and persisted
  assert.equal(res.triggered, true);
  assert.equal(res.stored, true);
  assert.equal(res.eventId, deriveRedFlagEventId('SYNTH-20261224-RED001', 'new_case_red_flag'));
  assert.equal(res.channels?.in_app.status, 'stored');
  assert.equal(res.channels?.owner_email.status, 'sent');
  assert.equal(res.channels?.subscriber_emails.status, 'sent');
  assert.equal(res.channels?.subscriber_emails.eligibleCount, 2);
  assert.equal(res.channels?.subscriber_emails.sentCount, 2);
  assert.equal(res.channels?.zapier_webhook.status, 'sent');

  // 2. Owner received exactly 1 email
  const ownerEmails = sentEmails.filter((e) => e.to === 'owner@clinic.example.org');
  assert.equal(ownerEmails.length, 1);
  assert.equal(ownerEmails[0].recipientType, 'owner');

  // 3. Only eligible verified subscribers received 1 email each (no dupes, no unverified, no unsub, no opt-out)
  const subRecipients = sentEmails
    .filter((e) => e.recipientType === 'subscriber')
    .map((e) => e.to)
    .sort();
  assert.deepEqual(subRecipients, ['verified1@example.org', 'verified2@example.org']);

  // Zapier webhook received 1 minimal POST
  assert.equal(webhookCalls.length, 1);
  assert.equal(JSON.parse(webhookCalls[0]).case_id, 'SYNTH-20261224-RED001');

  // Subscriber raw email addresses must NEVER appear in the stored notifications sheet
  const storedJson = JSON.stringify(tables['MAIN::Red_Flag_Notifications']);
  assert.equal(storedJson.includes('verified1@example.org'), false);
  assert.equal(storedJson.includes('verified2@example.org'), false);
  assert.equal(storedJson.includes('owner@clinic.example.org'), false);

  // 7. Reloading notifications (simulating full page refresh / logout) still shows the alert as unread
  const afterRefresh = await listPersistentNotifications({
    role: 'physician',
    sheetsClient: client,
    mainSheetId: 'MAIN',
  });
  assert.equal(afterRefresh.notifications.length, 1);
  assert.equal(afterRefresh.notifications[0].eventId, res.eventId);
  assert.equal(afterRefresh.notifications[0].caseId, 'SYNTH-20261224-RED001');
  assert.equal(afterRefresh.notifications[0].isRead, false);
  assert.equal(afterRefresh.notifications[0].canOpenPatient, true);

  // Role-based redaction for receptionist
  const receptionistView = await listPersistentNotifications({
    role: 'receptionist',
    sheetsClient: client,
    mainSheetId: 'MAIN',
  });
  assert.equal(receptionistView.notifications[0].caseId, 'Protected');
  assert.equal(receptionistView.notifications[0].canOpenPatient, false);
  assert.match(receptionistView.notifications[0].diagnosis, /Restricted/);

  // 8. Mark as read persists for physician across refresh while remaining unread for admin
  const marked = await markPersistentNotificationsRead({
    eventIds: [res.eventId!],
    role: 'physician',
    sheetsClient: client,
    mainSheetId: 'MAIN',
  });
  assert.equal(marked.updated, 1);

  const physicianAfterRead = await listPersistentNotifications({
    role: 'physician',
    sheetsClient: client,
    mainSheetId: 'MAIN',
  });
  assert.equal(physicianAfterRead.notifications[0].isRead, true);

  const adminAfterPhysicianRead = await listPersistentNotifications({
    role: 'admin',
    sheetsClient: client,
    mainSheetId: 'MAIN',
  });
  assert.equal(adminAfterPhysicianRead.notifications[0].isRead, false);
});

test('Scenario 2 (owner unsubscribed): owner STILL receives email even when absent from Email_Subscriptions', async () => {
  const { client } = createStatefulMockSheets({
    'MAIN::Email_Subscriptions': [SUBSCRIBER_HEADERS],
  });
  const sentEmails: EmailSendPayload[] = [];
  const res = await dispatchRedFlagNotification(
    {
      caseId: 'SYNTH-20261224-OWN001',
      redFlagStatus: 'YES',
      severity: 'Critical',
      diagnosis: '[SYNTHETIC] Open fracture',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic.example.org',
    },
    {
      sheetsClient: client,
      mainSheetId: 'MAIN',
      env: { CLINIC_OWNER_EMAIL: 'admin-owner@clinic.example.org' },
      retryDelayMs: 0,
      emailSender: async (payload) => {
        sentEmails.push(payload);
        return { attempted: true, sent: true, status: 200 };
      },
      webhookOptions: { webhookUrl: '' },
    }
  );
  assert.equal(res.channels?.owner_email.status, 'sent');
  assert.equal(res.channels?.subscriber_emails.status, 'skipped');
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, 'admin-owner@clinic.example.org');
});

test('Scenario 4: non-red-flag case (NO) never triggers emails, webhook, or persistent notifications', async () => {
  const { client, tables } = createStatefulMockSheets(baseTables());
  let emailsCalled = 0;
  let webhookCalled = 0;
  const res = await dispatchRedFlagNotification(
    {
      caseId: 'SYNTH-20261224-SAFE01',
      redFlagStatus: 'NO',
      severity: 'Low',
      diagnosis: 'Mild ankle sprain',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic.example.org',
    },
    {
      sheetsClient: client,
      mainSheetId: 'MAIN',
      env: { CLINIC_OWNER_EMAIL: 'owner@clinic.example.org' },
      emailSender: async () => {
        emailsCalled += 1;
        return { attempted: true, sent: true };
      },
      webhookOptions: {
        webhookUrl: 'https://hooks.zapier.com/hooks/catch/12345/abc/',
        fetchImpl: async () => {
          webhookCalled += 1;
          return new Response('ok', { status: 200 });
        },
      },
    }
  );
  assert.deepEqual(res, { triggered: false, reason: 'not_red_flag' });
  assert.equal(emailsCalled, 0);
  assert.equal(webhookCalled, 0);
  assert.equal(tables['MAIN::Red_Flag_Notifications'], undefined);
});

test('Scenario 5 & transition policy: duplicate retries and YES->YES edits do not duplicate emails, webhook, or rows; NO->YES transitions notify once', async () => {
  const { client, tables } = createStatefulMockSheets(baseTables());
  const sentEmails: string[] = [];
  let webhookCount = 0;

  const deps = {
    sheetsClient: client,
    mainSheetId: 'MAIN',
    env: { CLINIC_OWNER_EMAIL: 'owner@clinic.example.org' },
    retryDelayMs: 0,
    emailSender: async (payload: EmailSendPayload) => {
      sentEmails.push(`${payload.eventId}:${payload.to}`);
      return { attempted: true, sent: true, status: 200 };
    },
    webhookOptions: {
      webhookUrl: 'https://hooks.zapier.com/hooks/catch/12345/abc/',
      fetchImpl: async () => {
        webhookCount += 1;
        return new Response('ok', { status: 200 });
      },
    },
  };

  // First dispatch
  const first = await dispatchRedFlagNotification(
    {
      caseId: 'SYNTH-20261224-DUP001',
      redFlagStatus: 'YES',
      severity: 'High',
      diagnosis: '[SYNTHETIC] Septic arthritis',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic.example.org',
    },
    deps
  );
  assert.equal(first.isDuplicateRetry, false);
  assert.equal(sentEmails.length, 3); // owner + 2 verified subscribers
  assert.equal(webhookCount, 1);

  // Duplicate retry for the exact same case + event
  const retry = await dispatchRedFlagNotification(
    {
      caseId: 'SYNTH-20261224-DUP001',
      redFlagStatus: 'YES',
      severity: 'High',
      diagnosis: '[SYNTHETIC] Septic arthritis',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic.example.org',
    },
    deps
  );
  assert.equal(retry.isDuplicateRetry, true);
  assert.equal(sentEmails.length, 3); // ZERO extra emails
  assert.equal(webhookCount, 1); // ZERO extra webhooks
  // Still only 1 header + 1 notification row
  assert.equal(tables['MAIN::Red_Flag_Notifications'].length, 2);

  // Editing an already-red-flag case (YES -> YES) must NOT re-notify
  const editSame = await dispatchRedFlagNotification(
    {
      caseId: 'SYNTH-20261224-DUP001',
      previousRedFlagStatus: 'YES',
      redFlagStatus: 'YES',
      severity: 'High',
      diagnosis: '[SYNTHETIC] Septic arthritis (updated note)',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic.example.org',
    },
    deps
  );
  assert.deepEqual(editSame, { triggered: false, reason: 'already_red_flag' });

  // Escalating NO -> YES triggers a single transition event
  const escalated = await dispatchRedFlagNotification(
    {
      caseId: 'SYNTH-20261224-ESC001',
      previousRedFlagStatus: 'NO',
      redFlagStatus: 'YES',
      severity: 'High',
      diagnosis: '[SYNTHETIC] Escalated red flag',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic.example.org',
    },
    deps
  );
  assert.equal(escalated.triggered, true);
  assert.equal(escalated.eventType, 'transition_red_flag');
  assert.equal(escalated.eventId, 'RF-SYNTH-20261224-ESC001-TRANSITION');
  assert.equal(sentEmails.length, 6);
  assert.equal(webhookCount, 2);
});

test('Scenario 6: email and webhook failures never suppress the in-app notification and transient failures retry safely', async () => {
  const { client } = createStatefulMockSheets(baseTables());
  const attemptCounts = new Map<string, number>();

  const res = await dispatchRedFlagNotification(
    {
      caseId: 'SYNTH-20261224-FAIL01',
      redFlagStatus: 'YES',
      severity: 'High',
      diagnosis: '[SYNTHETIC] Compartment syndrome',
      eventDate: '2026-12-24',
      isSynthetic: true,
      dashboardUrl: 'https://orthoclinic.example.org',
    },
    {
      sheetsClient: client,
      mainSheetId: 'MAIN',
      env: { CLINIC_OWNER_EMAIL: 'owner@clinic.example.org' },
      maxRetries: 1,
      retryDelayMs: 0,
      emailSender: async (payload) => {
        const count = (attemptCounts.get(payload.to) ?? 0) + 1;
        attemptCounts.set(payload.to, count);
        // Simulate permanent failure for owner & transient 503 then success for verified1
        if (payload.to === 'owner@clinic.example.org') {
          return { attempted: true, sent: false, status: 502, transient: true, error: 'smtp_down' };
        }
        if (payload.to === 'verified1@example.org' && count === 1) {
          return { attempted: true, sent: false, status: 503, transient: true, error: 'temp_503' };
        }
        return { attempted: true, sent: true, status: 200 };
      },
      webhookOptions: {
        webhookUrl: 'https://hooks.zapier.com/hooks/catch/12345/abc/',
        fetchImpl: async () => new Response('fail', { status: 500 }),
      },
    }
  );

  // In-app notification MUST remain stored despite email + webhook failures
  assert.equal(res.triggered, true);
  assert.equal(res.stored, true);
  assert.equal(res.channels?.in_app.status, 'stored');
  assert.equal(res.channels?.owner_email.status, 'failed');
  assert.equal(res.channels?.owner_email.attempts, 2); // 1 initial + 1 transient retry
  assert.equal(res.channels?.zapier_webhook.status, 'failed');
  assert.equal(res.channels?.zapier_webhook.httpStatus, 500);
  // Both verified subscribers succeeded (verified1 recovered on retry!)
  assert.equal(res.channels?.subscriber_emails.sentCount, 2);
  assert.equal(attemptCounts.get('verified1@example.org'), 2);
  assert.equal(attemptCounts.get('verified2@example.org'), 1);

  const list = await listPersistentNotifications({
    role: 'physician',
    sheetsClient: client,
    mainSheetId: 'MAIN',
  });
  assert.equal(list.notifications.length, 1);
  assert.equal(list.notifications[0].caseId, 'SYNTH-20261224-FAIL01');
  assert.equal(list.notifications[0].delivery.in_app.status, 'stored');
  assert.equal(list.notifications[0].delivery.owner_email.status, 'failed');
});

test('sendEmailViaConfiguredProvider blocks unsafe webhook URLs, attaches Idempotency-Key, and reports not_configured cleanly', async () => {
  const payload = {
    to: 'owner@clinic.example.org',
    recipientType: 'owner' as const,
    eventId: 'RF-CASE-1-NEW',
    caseId: 'CASE-1',
    eventType: 'new_case_red_flag' as const,
    severity: 'High',
    eventDate: '2026-12-24',
    isSynthetic: true,
    dashboardUrl: 'https://orthoclinic.example.org',
    subject: 'Test',
    text: 'Test body',
  };

  const unset = await sendEmailViaConfiguredProvider(payload, { env: {} });
  assert.equal(unset.sent, false);
  assert.equal(unset.error, 'email_provider_not_configured');

  const ssrf = await sendEmailViaConfiguredProvider(payload, {
    env: { ORTHOCLINIC_EMAIL_WEBHOOK_URL: 'http://127.0.0.1/send' },
  });
  assert.equal(ssrf.attempted, false);
  assert.equal(ssrf.sent, false);

  let idempotencyKey = '';
  const ok = await sendEmailViaConfiguredProvider(payload, {
    env: { ORTHOCLINIC_EMAIL_WEBHOOK_URL: 'https://hooks.zapier.com/hooks/catch/999/xyz/' },
    fetchImpl: async (_url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      idempotencyKey = headers['Idempotency-Key'] ?? '';
      return new Response('ok', { status: 200 });
    },
  });
  assert.equal(ok.sent, true);
  assert.match(idempotencyKey, /^RF-CASE-1-NEW:[0-9a-f]{16}$/);
});

test('getEligibleRedFlagSubscribers fails closed when verification or preference columns are missing', async () => {
  const { client } = createStatefulMockSheets({
    'MAIN::Email_Subscriptions': [
      ['Subscription_ID', 'Email', 'Status', 'Consent', 'Subscribed_At', 'Unsubscribed_At', 'Updated_At'],
      ['SUB-1', 'someone@example.org', 'SUBSCRIBED', 'YES', '2026-12-01', '', '2026-12-01'],
    ],
  });
  const eligible = await getEligibleRedFlagSubscribers({
    sheetsClient: client,
    mainSheetId: 'MAIN',
  });
  assert.deepEqual(eligible, []);
});
