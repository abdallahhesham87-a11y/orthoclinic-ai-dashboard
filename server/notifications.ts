import { createHash } from 'node:crypto';
import { isExplicitRedFlagStatus } from '../src/utils/privacy.ts';
import {
  columnIndexToA1,
  extractHttpStatus,
  getSheetsClient,
  MAIN_SHEET_ID,
  type SheetsValueClientLike,
} from './sheets.ts';
import {
  sendRedFlagWebhook,
  validateWebhookUrl,
  type SendWebhookOptions,
} from './webhook.ts';

export const NOTIFICATIONS_TAB = 'Red_Flag_Notifications';
export const NOTIFICATIONS_RANGE = `'${NOTIFICATIONS_TAB}'!A:S`;
const EMAIL_SUBSCRIPTIONS_TAB = 'Email_Subscriptions';
const EMAIL_SUBSCRIPTIONS_READ_RANGE = `'${EMAIL_SUBSCRIPTIONS_TAB}'!A:Z`;

export const NOTIFICATION_HEADERS = [
  'Event_ID',
  'Case_ID',
  'Event_Type',
  'Severity',
  'Diagnosis',
  'Event_Date',
  'Is_Synthetic',
  'Dashboard_Url',
  'Created_At',
  'Updated_At',
  'Read_By_Roles',
  'Owner_Email_Status',
  'Subscriber_Emails_Status',
  'In_App_Status',
  'Zapier_Webhook_Status',
  'Delivery_Tracking_JSON',
  'Last_Error',
  'Attempt_Count',
  'Read_At',
] as const;

export type RedFlagEventType = 'new_case_red_flag' | 'transition_red_flag';
export type ChannelStatus =
  | 'pending'
  | 'sent'
  | 'stored'
  | 'failed'
  | 'skipped'
  | 'not_configured';

export type ClinicRoleLike = 'physician' | 'receptionist' | 'admin';

export interface ChannelTracking {
  status: ChannelStatus;
  attempts: number;
  lastAttemptAt?: string;
  sentAt?: string;
  storedAt?: string;
  httpStatus?: number;
  error?: string;
}

export interface SubscriberChannelTracking extends ChannelTracking {
  eligibleCount: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  /** Truncated SHA-256 hashes of recipients already sent for this event (never raw emails). */
  recipientHashes: string[];
}

export interface DeliveryTracking {
  owner_email: ChannelTracking;
  subscriber_emails: SubscriberChannelTracking;
  in_app: ChannelTracking;
  zapier_webhook: ChannelTracking;
}

export interface StoredNotificationRecord {
  eventId: string;
  caseId: string;
  eventType: RedFlagEventType;
  severity: string;
  diagnosis: string;
  eventDate: string;
  isSynthetic: boolean;
  dashboardUrl: string;
  createdAt: string;
  updatedAt: string;
  readByRoles: string[];
  readAt?: string;
  delivery: DeliveryTracking;
  lastError: string;
  attemptCount: number;
}

export interface PublicNotificationView {
  eventId: string;
  caseId: string;
  eventType: RedFlagEventType;
  severity: string;
  diagnosis: string;
  eventDate: string;
  isSynthetic: boolean;
  dashboardUrl: string;
  createdAt: string;
  updatedAt: string;
  isRead: boolean;
  readAt?: string;
  canOpenPatient: boolean;
  delivery: {
    owner_email: { status: ChannelStatus; attempts: number; sentAt?: string; error?: string };
    subscriber_emails: {
      status: ChannelStatus;
      attempts: number;
      sentCount: number;
      eligibleCount: number;
      failedCount: number;
      sentAt?: string;
      error?: string;
    };
    in_app: { status: ChannelStatus; attempts: number; storedAt?: string; error?: string };
    zapier_webhook: {
      status: ChannelStatus;
      attempts: number;
      httpStatus?: number;
      sentAt?: string;
      error?: string;
    };
  };
}

export interface SheetsNotificationsClientLike extends SheetsValueClientLike {
  spreadsheets: SheetsValueClientLike['spreadsheets'] & {
    batchUpdate?: (params: {
      spreadsheetId: string;
      requestBody: { requests: unknown[] };
    }) => Promise<unknown>;
  };
}

export interface RedFlagDispatchInput {
  caseId: string;
  redFlagStatus: string;
  previousRedFlagStatus?: string;
  eventType?: RedFlagEventType;
  severity?: string;
  diagnosis?: string;
  eventDate?: string;
  isSynthetic: boolean;
  dashboardUrl: string;
}

export interface EmailSendPayload {
  to: string;
  recipientType: 'owner' | 'subscriber';
  eventId: string;
  caseId: string;
  eventType: RedFlagEventType;
  severity: string;
  eventDate: string;
  isSynthetic: boolean;
  dashboardUrl: string;
  subject: string;
  text: string;
}

export interface EmailSendResult {
  attempted: boolean;
  sent: boolean;
  status?: number;
  transient?: boolean;
  error?: string;
  provider?: 'email_webhook' | 'resend' | 'custom';
}

export type EmailSenderFn = (payload: EmailSendPayload) => Promise<EmailSendResult>;

export interface NotificationDispatchDeps {
  sheetsClient?: SheetsNotificationsClientLike;
  mainSheetId?: string;
  now?: () => Date;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  emailSender?: EmailSenderFn;
  webhookOptions?: SendWebhookOptions;
  maxRetries?: number;
  retryDelayMs?: number;
}

export interface NotificationDispatchResult {
  triggered: boolean;
  reason?: string;
  eventId?: string;
  eventType?: RedFlagEventType;
  isDuplicateRetry?: boolean;
  stored?: boolean;
  channels?: PublicNotificationView['delivery'];
}

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_RETRIES = 2;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

let notifWriteLock: Promise<void> = Promise.resolve();

function sanitizeSingleLine(value: unknown, maxLen = 200): string {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function hashRecipientEmail(email: string): string {
  return createHash('sha256')
    .update(email.trim().toLowerCase())
    .digest('hex')
    .slice(0, 16);
}

export function deriveRedFlagEventId(
  caseId: string,
  eventType: RedFlagEventType = 'new_case_red_flag'
): string {
  const normalizedCase = String(caseId ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '-');
  if (!normalizedCase) {
    throw new Error('Cannot derive notification event ID without a valid caseId.');
  }
  const suffix = eventType === 'transition_red_flag' ? 'TRANSITION' : 'NEW';
  return `RF-${normalizedCase}-${suffix}`;
}

export function shouldTriggerRedFlagEvent(params: {
  redFlagStatus: string;
  previousRedFlagStatus?: string;
  requestedEventType?: RedFlagEventType;
}): { trigger: true; eventType: RedFlagEventType } | { trigger: false; reason: string } {
  if (!isExplicitRedFlagStatus(params.redFlagStatus)) {
    return { trigger: false, reason: 'not_red_flag' };
  }
  const prevRaw = params.previousRedFlagStatus;
  if (prevRaw !== undefined && String(prevRaw).trim() !== '') {
    if (isExplicitRedFlagStatus(prevRaw)) {
      return { trigger: false, reason: 'already_red_flag' };
    }
    return { trigger: true, eventType: 'transition_red_flag' };
  }
  return {
    trigger: true,
    eventType: params.requestedEventType ?? 'new_case_red_flag',
  };
}

export function resolveOwnerEmail(
  env: Record<string, string | undefined> = process.env
): string {
  const raw = String(env.CLINIC_OWNER_EMAIL ?? '').trim().toLowerCase();
  return EMAIL_RE.test(raw) ? raw : '';
}

export function isEmailDeliveryConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  const webhookUrl = String(env.ORTHOCLINIC_EMAIL_WEBHOOK_URL ?? '').trim();
  if (webhookUrl) return true;
  const resendKey = String(env.RESEND_API_KEY ?? '').trim();
  const fromEmail = String(env.NOTIFICATION_FROM_EMAIL ?? '').trim();
  return Boolean(resendKey && fromEmail);
}

function defaultDeliveryTracking(): DeliveryTracking {
  return {
    owner_email: { status: 'pending', attempts: 0 },
    subscriber_emails: {
      status: 'pending',
      attempts: 0,
      eligibleCount: 0,
      sentCount: 0,
      failedCount: 0,
      skippedCount: 0,
      recipientHashes: [],
    },
    in_app: { status: 'pending', attempts: 0 },
    zapier_webhook: { status: 'pending', attempts: 0 },
  };
}

function parseDeliveryTracking(raw: unknown): DeliveryTracking {
  const fallback = defaultDeliveryTracking();
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<DeliveryTracking>;
    return {
      owner_email: { ...fallback.owner_email, ...(parsed.owner_email ?? {}) },
      subscriber_emails: {
        ...fallback.subscriber_emails,
        ...(parsed.subscriber_emails ?? {}),
        recipientHashes: Array.isArray(parsed.subscriber_emails?.recipientHashes)
          ? parsed.subscriber_emails!.recipientHashes.filter((h) => typeof h === 'string')
          : [],
      },
      in_app: { ...fallback.in_app, ...(parsed.in_app ?? {}) },
      zapier_webhook: { ...fallback.zapier_webhook, ...(parsed.zapier_webhook ?? {}) },
    };
  } catch {
    return fallback;
  }
}

function toPublicDelivery(d: DeliveryTracking): PublicNotificationView['delivery'] {
  return {
    owner_email: {
      status: d.owner_email.status,
      attempts: d.owner_email.attempts,
      ...(d.owner_email.sentAt ? { sentAt: d.owner_email.sentAt } : {}),
      ...(d.owner_email.error ? { error: d.owner_email.error } : {}),
    },
    subscriber_emails: {
      status: d.subscriber_emails.status,
      attempts: d.subscriber_emails.attempts,
      sentCount: d.subscriber_emails.sentCount,
      eligibleCount: d.subscriber_emails.eligibleCount,
      failedCount: d.subscriber_emails.failedCount,
      ...(d.subscriber_emails.sentAt ? { sentAt: d.subscriber_emails.sentAt } : {}),
      ...(d.subscriber_emails.error ? { error: d.subscriber_emails.error } : {}),
    },
    in_app: {
      status: d.in_app.status,
      attempts: d.in_app.attempts,
      ...(d.in_app.storedAt ? { storedAt: d.in_app.storedAt } : {}),
      ...(d.in_app.error ? { error: d.in_app.error } : {}),
    },
    zapier_webhook: {
      status: d.zapier_webhook.status,
      attempts: d.zapier_webhook.attempts,
      ...(d.zapier_webhook.httpStatus !== undefined ? { httpStatus: d.zapier_webhook.httpStatus } : {}),
      ...(d.zapier_webhook.sentAt ? { sentAt: d.zapier_webhook.sentAt } : {}),
      ...(d.zapier_webhook.error ? { error: d.zapier_webhook.error } : {}),
    },
  };
}

function recordToRow(rec: StoredNotificationRecord): string[] {
  return [
    rec.eventId,
    rec.caseId,
    rec.eventType,
    rec.severity,
    rec.diagnosis,
    rec.eventDate,
    rec.isSynthetic ? 'TRUE' : 'FALSE',
    rec.dashboardUrl,
    rec.createdAt,
    rec.updatedAt,
    rec.readByRoles.join(','),
    rec.delivery.owner_email.status,
    rec.delivery.subscriber_emails.status,
    rec.delivery.in_app.status,
    rec.delivery.zapier_webhook.status,
    JSON.stringify(rec.delivery),
    rec.lastError.slice(0, 300),
    String(rec.attemptCount),
    rec.readAt ?? '',
  ];
}

function rowToRecord(row: unknown[]): StoredNotificationRecord | null {
  const eventId = String(row?.[0] ?? '').trim();
  const caseId = String(row?.[1] ?? '').trim();
  if (!eventId || !caseId) return null;
  const eventTypeRaw = String(row?.[2] ?? '').trim();
  const eventType: RedFlagEventType =
    eventTypeRaw === 'transition_red_flag' ? 'transition_red_flag' : 'new_case_red_flag';
  const readByRoles = String(row?.[10] ?? '')
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  const delivery = parseDeliveryTracking(row?.[15]);
  return {
    eventId,
    caseId,
    eventType,
    severity: String(row?.[3] ?? 'High').trim() || 'High',
    diagnosis: String(row?.[4] ?? '').trim(),
    eventDate: String(row?.[5] ?? '').trim(),
    isSynthetic: String(row?.[6] ?? '').trim().toUpperCase() !== 'FALSE',
    dashboardUrl: String(row?.[7] ?? '').trim(),
    createdAt: String(row?.[8] ?? '').trim(),
    updatedAt: String(row?.[9] ?? '').trim(),
    readByRoles,
    delivery,
    lastError: String(row?.[16] ?? '').trim(),
    attemptCount: Number.parseInt(String(row?.[17] ?? '0'), 10) || 0,
    ...(String(row?.[18] ?? '').trim() ? { readAt: String(row?.[18] ?? '').trim() } : {}),
  };
}

function isTruthyFlag(value: unknown): boolean {
  const norm = String(value ?? '').trim().toUpperCase();
  return norm === 'YES' || norm === 'TRUE' || norm === '1' || norm === 'ENABLED';
}

function findHeaderIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  for (const c of candidates) {
    const idx = normalized.indexOf(c);
    if (idx >= 0) return idx;
  }
  return -1;
}

/**
 * Reads Email_Subscriptions server-side only and returns deduplicated active,
 * verified subscribers who explicitly enabled Critical Red-Flag Alerts.
 */
export async function getEligibleRedFlagSubscribers(params: {
  sheetsClient: SheetsNotificationsClientLike;
  mainSheetId: string;
  excludeEmails?: string[];
}): Promise<string[]> {
  let values: unknown[][] = [];
  try {
    const res = await params.sheetsClient.spreadsheets.values.get({
      spreadsheetId: params.mainSheetId,
      range: EMAIL_SUBSCRIPTIONS_READ_RANGE,
      valueRenderOption: 'FORMATTED_VALUE',
    });
    values = res.data.values ?? [];
  } catch {
    return [];
  }

  const headerIdx = values.findIndex(
    (row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== '')
  );
  if (headerIdx < 0) return [];

  const headers = values[headerIdx].map((c) => String(c ?? '').trim());
  const emailIdx = findHeaderIndex(headers, ['email', 'reviewer_email']);
  const statusIdx = findHeaderIndex(headers, ['status', 'subscription_status']);
  const verifiedAtIdx = findHeaderIndex(headers, ['verified_at']);
  const verifiedIdx = findHeaderIndex(headers, ['verified', 'email_verified', 'is_verified']);
  const redFlagPrefIdx = findHeaderIndex(headers, [
    'critical_red_flag_alerts',
    'red_flag_alerts',
    'alerts_enabled',
  ]);
  const unsubscribedAtIdx = findHeaderIndex(headers, ['unsubscribed_at']);

  if (emailIdx < 0 || statusIdx < 0) return [];
  // Fail closed: require explicit verification AND red-flag preference columns
  if (verifiedAtIdx < 0 && verifiedIdx < 0) return [];
  if (redFlagPrefIdx < 0) return [];

  const excluded = new Set((params.excludeEmails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean));
  const seen = new Set<string>();
  const eligible: string[] = [];

  for (const row of values.slice(headerIdx + 1)) {
    const email = String((row as unknown[])?.[emailIdx] ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) continue;
    if (excluded.has(email) || seen.has(email)) continue;

    const status = String((row as unknown[])?.[statusIdx] ?? '').trim().toUpperCase();
    if (status !== 'SUBSCRIBED') continue;

    if (unsubscribedAtIdx >= 0 && String((row as unknown[])?.[unsubscribedAtIdx] ?? '').trim() !== '') {
      continue;
    }

    const isVerified =
      (verifiedIdx >= 0 && isTruthyFlag((row as unknown[])?.[verifiedIdx])) ||
      (verifiedAtIdx >= 0 && String((row as unknown[])?.[verifiedAtIdx] ?? '').trim() !== '');
    if (!isVerified) continue;

    if (!isTruthyFlag((row as unknown[])?.[redFlagPrefIdx])) continue;

    seen.add(email);
    eligible.push(email);
  }

  return eligible;
}

export function buildRedFlagEmailPayload(params: {
  to: string;
  recipientType: 'owner' | 'subscriber';
  eventId: string;
  caseId: string;
  eventType: RedFlagEventType;
  severity: string;
  eventDate: string;
  isSynthetic: boolean;
  dashboardUrl: string;
}): EmailSendPayload {
  const safeCaseId = sanitizeSingleLine(params.caseId, 64);
  const safeSeverity = sanitizeSingleLine(params.severity || 'High', 32);
  const safeEventDate = sanitizeSingleLine(params.eventDate, 32);
  const label = params.eventType === 'transition_red_flag' ? 'Red-Flag Escalation' : 'New Red-Flag Case';
  const subject = `[OrthoClinic AI${params.isSynthetic ? ' · Synthetic' : ''}] ${label}: ${safeCaseId} (${safeSeverity})`;
  const textLines = [
    `OrthoClinic AI Critical Red-Flag Alert (${params.isSynthetic ? 'Synthetic Demonstration' : 'Clinical Alert'})`,
    '',
    `Event ID: ${params.eventId}`,
    `Event Type: ${params.eventType}`,
    `Case / Patient ID: ${safeCaseId}`,
    `Red Flag Status: YES`,
    `Severity: ${safeSeverity}`,
    `Event Date: ${safeEventDate}`,
    params.dashboardUrl ? `Dashboard: ${params.dashboardUrl}` : '',
    '',
    'No patient narratives or personal names are included in email notifications.',
    'Review the full record inside OrthoClinic AI subject to role-based access.',
  ].filter((l) => l !== '');

  return {
    to: params.to.trim().toLowerCase(),
    recipientType: params.recipientType,
    eventId: params.eventId,
    caseId: safeCaseId,
    eventType: params.eventType,
    severity: safeSeverity,
    eventDate: safeEventDate,
    isSynthetic: params.isSynthetic,
    dashboardUrl: params.dashboardUrl,
    subject,
    text: textLines.join('\n'),
  };
}

export async function sendEmailViaConfiguredProvider(
  payload: EmailSendPayload,
  options: { env?: Record<string, string | undefined>; fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<EmailSendResult> {
  const env = options.env ?? process.env;
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const emailWebhookUrl = String(env.ORTHOCLINIC_EMAIL_WEBHOOK_URL ?? '').trim();
  if (emailWebhookUrl) {
    const validation = validateWebhookUrl(emailWebhookUrl);
    if (!validation.ok) {
      return {
        attempted: false,
        sent: false,
        transient: false,
        error: validation.reason,
        provider: 'email_webhook',
      };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(validation.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `${payload.eventId}:${hashRecipientEmail(payload.to)}`,
        },
        body: JSON.stringify({
          event_id: payload.eventId,
          event_type: payload.eventType,
          recipient_type: payload.recipientType,
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
          case_id: payload.caseId,
          red_flag_status: 'YES',
          severity: payload.severity,
          event_date: payload.eventDate,
          is_synthetic: payload.isSynthetic,
          dashboard_url: payload.dashboardUrl,
        }),
        signal: controller.signal,
        redirect: 'error',
      });
      if (!res.ok) {
        return {
          attempted: true,
          sent: false,
          status: res.status,
          transient: res.status === 429 || res.status >= 500,
          error: `email_webhook_http_${res.status}`,
          provider: 'email_webhook',
        };
      }
      return { attempted: true, sent: true, status: res.status, provider: 'email_webhook' };
    } catch (err) {
      const isAbort =
        err instanceof Error && (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
      return {
        attempted: true,
        sent: false,
        transient: true,
        error: isAbort ? 'email_webhook_timeout' : 'email_webhook_network_error',
        provider: 'email_webhook',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const resendKey = String(env.RESEND_API_KEY ?? '').trim();
  const fromEmail = String(env.NOTIFICATION_FROM_EMAIL ?? '').trim();
  if (resendKey && fromEmail) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
          'Idempotency-Key': `${payload.eventId}:${hashRecipientEmail(payload.to)}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [payload.to],
          subject: payload.subject,
          text: payload.text,
        }),
        signal: controller.signal,
        redirect: 'error',
      });
      if (!res.ok) {
        return {
          attempted: true,
          sent: false,
          status: res.status,
          transient: res.status === 429 || res.status >= 500,
          error: `resend_http_${res.status}`,
          provider: 'resend',
        };
      }
      return { attempted: true, sent: true, status: res.status, provider: 'resend' };
    } catch (err) {
      const isAbort =
        err instanceof Error && (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
      return {
        attempted: true,
        sent: false,
        transient: true,
        error: isAbort ? 'resend_timeout' : 'resend_network_error',
        provider: 'resend',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    attempted: false,
    sent: false,
    transient: false,
    error: 'email_provider_not_configured',
  };
}

async function sendWithTransientRetry(
  sendFn: () => Promise<EmailSendResult>,
  maxRetries: number,
  retryDelayMs: number
): Promise<{ result: EmailSendResult; attempts: number }> {
  let attempts = 0;
  let last: EmailSendResult = { attempted: false, sent: false, error: 'not_attempted' };
  const totalTries = Math.max(1, maxRetries + 1);
  for (let i = 0; i < totalTries; i += 1) {
    attempts += 1;
    last = await sendFn();
    if (last.sent || !last.attempted || !last.transient) {
      return { result: last, attempts };
    }
    if (i < totalTries - 1 && retryDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (i + 1)));
    }
  }
  return { result: last, attempts };
}

async function ensureNotificationsSheet(
  sheets: SheetsNotificationsClientLike,
  spreadsheetId: string
): Promise<{ headerIdx: number; values: unknown[][] }> {
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: NOTIFICATIONS_RANGE,
      valueRenderOption: 'FORMATTED_VALUE',
    });
    const values = res.data.values ?? [];
    const headerIdx = values.findIndex(
      (row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== '')
    );
    if (headerIdx < 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${NOTIFICATIONS_TAB}'!A1:${columnIndexToA1(NOTIFICATION_HEADERS.length - 1)}1`,
        valueInputOption: 'RAW',
        requestBody: { values: [[...NOTIFICATION_HEADERS]] },
      });
      return { headerIdx: 0, values: [[...NOTIFICATION_HEADERS]] };
    }
    return { headerIdx, values };
  } catch (err) {
    const status = extractHttpStatus(err);
    // If tab does not exist yet and batchUpdate is available, create it safely
    if ((status === 400 || status === 404) && typeof sheets.spreadsheets.batchUpdate === 'function') {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [{ addSheet: { properties: { title: NOTIFICATIONS_TAB } } }],
        },
      });
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${NOTIFICATIONS_TAB}'!A1:${columnIndexToA1(NOTIFICATION_HEADERS.length - 1)}1`,
        valueInputOption: 'RAW',
        requestBody: { values: [[...NOTIFICATION_HEADERS]] },
      });
      return { headerIdx: 0, values: [[...NOTIFICATION_HEADERS]] };
    }
    throw err;
  }
}

async function saveNotificationRecord(
  sheets: SheetsNotificationsClientLike,
  spreadsheetId: string,
  record: StoredNotificationRecord
): Promise<void> {
  const { headerIdx, values } = await ensureNotificationsSheet(sheets, spreadsheetId);
  const dataRows = values.slice(headerIdx + 1);
  const existingOffset = dataRows.findIndex(
    (row) => String((row as unknown[])?.[0] ?? '').trim() === record.eventId
  );
  const rowValues = recordToRow(record);
  const endCol = columnIndexToA1(NOTIFICATION_HEADERS.length - 1);

  if (existingOffset >= 0) {
    const rowNum = headerIdx + existingOffset + 2;
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${NOTIFICATIONS_TAB}'!A${rowNum}:${endCol}${rowNum}`,
      valueInputOption: 'RAW',
      requestBody: { values: [rowValues] },
    });
  } else {
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: NOTIFICATIONS_RANGE,
      valueInputOption: 'RAW',
      insertDataOption: 'INSERT_ROWS',
      requestBody: { values: [rowValues] },
    });
  }
}

async function loadExistingRecordByEventId(
  sheets: SheetsNotificationsClientLike,
  spreadsheetId: string,
  eventId: string
): Promise<StoredNotificationRecord | null> {
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: NOTIFICATIONS_RANGE,
      valueRenderOption: 'FORMATTED_VALUE',
    });
    const values = res.data.values ?? [];
    const headerIdx = values.findIndex(
      (row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== '')
    );
    if (headerIdx < 0) return null;
    for (const row of values.slice(headerIdx + 1)) {
      if (String((row as unknown[])?.[0] ?? '').trim() === eventId) {
        return rowToRecord(row as unknown[]);
      }
    }
    return null;
  } catch {
    return null;
  }
}

function collectLastError(delivery: DeliveryTracking): string {
  const errs = [
    delivery.in_app.error ? `in_app:${delivery.in_app.error}` : '',
    delivery.owner_email.error ? `owner_email:${delivery.owner_email.error}` : '',
    delivery.subscriber_emails.error ? `subscribers:${delivery.subscriber_emails.error}` : '',
    delivery.zapier_webhook.error ? `webhook:${delivery.zapier_webhook.error}` : '',
  ].filter(Boolean);
  return errs.join(' | ').slice(0, 300);
}

/**
 * Coordinates all four red-flag notification channels for a single idempotent
 * event without ever letting delivery failure throw or block case creation.
 */
export async function dispatchRedFlagNotification(
  input: RedFlagDispatchInput,
  deps: NotificationDispatchDeps = {}
): Promise<NotificationDispatchResult> {
  const decision = shouldTriggerRedFlagEvent({
    redFlagStatus: input.redFlagStatus,
    previousRedFlagStatus: input.previousRedFlagStatus,
    requestedEventType: input.eventType,
  });
  if (!decision.trigger) {
    return { triggered: false, reason: decision.reason };
  }

  const eventType = decision.eventType;
  const eventId = deriveRedFlagEventId(input.caseId, eventType);
  const env = deps.env ?? process.env;
  const nowFn = deps.now ?? (() => new Date());
  const nowIso = nowFn().toISOString();
  const spreadsheetId = deps.mainSheetId ?? MAIN_SHEET_ID;
  const maxRetries = deps.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryDelayMs = deps.retryDelayMs ?? 10;

  const emailSender: EmailSenderFn =
    deps.emailSender ??
    ((payload) =>
      sendEmailViaConfiguredProvider(payload, { env, fetchImpl: deps.fetchImpl }));

  let sheets: SheetsNotificationsClientLike | null = null;
  if (deps.sheetsClient) {
    sheets = deps.sheetsClient;
  } else {
    try {
      sheets = getSheetsClient() as unknown as SheetsNotificationsClientLike;
    } catch {
      sheets = null;
    }
  }

  let out: NotificationDispatchResult = { triggered: true, eventId, eventType };

  const nextLock = notifWriteLock.then(async () => {
    const existing = sheets
      ? await loadExistingRecordByEventId(sheets, spreadsheetId, eventId)
      : null;
    const isDuplicateRetry = Boolean(existing);

    const record: StoredNotificationRecord = existing
      ? {
          ...existing,
          updatedAt: nowIso,
          attemptCount: existing.attemptCount + 1,
          delivery: {
            owner_email: { ...existing.delivery.owner_email },
            subscriber_emails: {
              ...existing.delivery.subscriber_emails,
              recipientHashes: [...existing.delivery.subscriber_emails.recipientHashes],
            },
            in_app: { ...existing.delivery.in_app },
            zapier_webhook: { ...existing.delivery.zapier_webhook },
          },
        }
      : {
          eventId,
          caseId: sanitizeSingleLine(input.caseId, 64),
          eventType,
          severity: sanitizeSingleLine(input.severity || 'High', 32),
          diagnosis: sanitizeSingleLine(input.diagnosis || '', 240),
          eventDate: sanitizeSingleLine(input.eventDate || nowIso.slice(0, 10), 32),
          isSynthetic: Boolean(input.isSynthetic),
          dashboardUrl: sanitizeSingleLine(input.dashboardUrl || '', 300),
          createdAt: nowIso,
          updatedAt: nowIso,
          readByRoles: [],
          delivery: defaultDeliveryTracking(),
          lastError: '',
          attemptCount: 1,
        };

    // Channel 1: Persistent In-App Notification (store immediately, never blocked by email/webhook)
    if (record.delivery.in_app.status !== 'stored') {
      record.delivery.in_app.attempts += 1;
      record.delivery.in_app.lastAttemptAt = nowIso;
      if (sheets) {
        try {
          record.delivery.in_app.status = 'stored';
          record.delivery.in_app.storedAt = nowIso;
          delete record.delivery.in_app.error;
          await saveNotificationRecord(sheets, spreadsheetId, record);
        } catch (err) {
          record.delivery.in_app.status = 'failed';
          record.delivery.in_app.error =
            err instanceof Error ? err.message.slice(0, 120) : 'in_app_store_failed';
        }
      } else {
        record.delivery.in_app.status = 'failed';
        record.delivery.in_app.error = 'sheets_not_configured';
      }
    }

    // Channel 2: Clinic Owner Email (always sent regardless of subscriber opt-in status)
    const ownerEmail = resolveOwnerEmail(env);
    if (record.delivery.owner_email.status !== 'sent') {
      record.delivery.owner_email.lastAttemptAt = nowIso;
      if (!ownerEmail) {
        record.delivery.owner_email.status = 'not_configured';
        record.delivery.owner_email.error = 'owner_email_not_configured';
      } else {
        const ownerPayload = buildRedFlagEmailPayload({
          to: ownerEmail,
          recipientType: 'owner',
          eventId,
          caseId: record.caseId,
          eventType,
          severity: record.severity,
          eventDate: record.eventDate,
          isSynthetic: record.isSynthetic,
          dashboardUrl: record.dashboardUrl,
        });
        const { result, attempts } = await sendWithTransientRetry(
          () => emailSender(ownerPayload),
          maxRetries,
          retryDelayMs
        );
        record.delivery.owner_email.attempts += attempts;
        if (result.status !== undefined) record.delivery.owner_email.httpStatus = result.status;
        if (result.sent) {
          record.delivery.owner_email.status = 'sent';
          record.delivery.owner_email.sentAt = nowFn().toISOString();
          delete record.delivery.owner_email.error;
        } else if (result.error === 'email_provider_not_configured') {
          record.delivery.owner_email.status = 'not_configured';
          record.delivery.owner_email.error = result.error;
        } else {
          record.delivery.owner_email.status = 'failed';
          record.delivery.owner_email.error = result.error ?? 'owner_email_failed';
        }
      }
    }

    // Channel 3: Active Verified Subscribers with Critical Red-Flag Alerts enabled
    const subTracking = record.delivery.subscriber_emails;
    if (sheets) {
      const eligibleEmails = await getEligibleRedFlagSubscribers({
        sheetsClient: sheets,
        mainSheetId: spreadsheetId,
        excludeEmails: ownerEmail ? [ownerEmail] : [],
      });
      subTracking.eligibleCount = eligibleEmails.length;
      const alreadySentHashes = new Set(subTracking.recipientHashes);
      const pendingEmails = eligibleEmails.filter(
        (email) => !alreadySentHashes.has(hashRecipientEmail(email))
      );

      if (eligibleEmails.length === 0) {
        if (subTracking.status !== 'sent') {
          subTracking.status = 'skipped';
          delete subTracking.error;
        }
      } else if (pendingEmails.length === 0) {
        // All eligible subscribers already received this event
        subTracking.status = 'sent';
        delete subTracking.error;
      } else {
        subTracking.lastAttemptAt = nowIso;
        let roundSent = 0;
        let roundFailed = 0;
        let lastSubError = '';
        let anyUnconfigured = false;

        for (const recipient of pendingEmails) {
          const payload = buildRedFlagEmailPayload({
            to: recipient,
            recipientType: 'subscriber',
            eventId,
            caseId: record.caseId,
            eventType,
            severity: record.severity,
            eventDate: record.eventDate,
            isSynthetic: record.isSynthetic,
            dashboardUrl: record.dashboardUrl,
          });
          const { result, attempts } = await sendWithTransientRetry(
            () => emailSender(payload),
            maxRetries,
            retryDelayMs
          );
          subTracking.attempts += attempts;
          if (result.sent) {
            roundSent += 1;
            const hash = hashRecipientEmail(recipient);
            if (!subTracking.recipientHashes.includes(hash)) {
              subTracking.recipientHashes.push(hash);
            }
          } else if (result.error === 'email_provider_not_configured') {
            anyUnconfigured = true;
            lastSubError = result.error;
            break;
          } else {
            roundFailed += 1;
            lastSubError = result.error ?? 'subscriber_email_failed';
          }
        }

        subTracking.sentCount = subTracking.recipientHashes.length;
        subTracking.failedCount = roundFailed;
        subTracking.skippedCount = eligibleEmails.length - pendingEmails.length;

        if (anyUnconfigured) {
          subTracking.status = 'not_configured';
          subTracking.error = lastSubError;
        } else if (roundFailed === 0) {
          subTracking.status = 'sent';
          subTracking.sentAt = nowFn().toISOString();
          delete subTracking.error;
        } else {
          subTracking.status = roundSent > 0 ? 'failed' : 'failed';
          subTracking.error = lastSubError;
        }
      }
    } else if (subTracking.status !== 'sent') {
      subTracking.status = 'not_configured';
      subTracking.error = 'sheets_not_configured';
    }

    // Channel 4: Existing Zapier Red-Flag Webhook (minimal payload preserved)
    if (record.delivery.zapier_webhook.status !== 'sent') {
      record.delivery.zapier_webhook.attempts += 1;
      record.delivery.zapier_webhook.lastAttemptAt = nowIso;
      const whRes = await sendRedFlagWebhook(
        {
          caseId: record.caseId,
          redFlagStatus: 'YES',
          isSynthetic: record.isSynthetic,
          dashboardUrl: record.dashboardUrl,
        },
        deps.webhookOptions ?? { fetchImpl: deps.fetchImpl }
      );
      if (whRes.status !== undefined) {
        record.delivery.zapier_webhook.httpStatus = whRes.status;
      }
      if (whRes.sent) {
        record.delivery.zapier_webhook.status = 'sent';
        record.delivery.zapier_webhook.sentAt = nowFn().toISOString();
        delete record.delivery.zapier_webhook.error;
      } else if (whRes.reason === 'webhook_not_configured') {
        record.delivery.zapier_webhook.status = 'not_configured';
        record.delivery.zapier_webhook.error = whRes.reason;
      } else if (!whRes.attempted) {
        record.delivery.zapier_webhook.status = 'failed';
        record.delivery.zapier_webhook.error = whRes.reason ?? 'webhook_invalid';
      } else {
        record.delivery.zapier_webhook.status = 'failed';
        record.delivery.zapier_webhook.error = whRes.reason ?? 'webhook_failed';
      }
    }

    record.updatedAt = nowFn().toISOString();
    record.lastError = collectLastError(record.delivery);

    // Persist final independent delivery tracking state (never blocks or fails case save)
    if (sheets) {
      try {
        await saveNotificationRecord(sheets, spreadsheetId, record);
      } catch (err) {
        record.delivery.in_app.status =
          record.delivery.in_app.status === 'stored' ? 'stored' : 'failed';
        record.lastError = collectLastError(record.delivery) || (
          err instanceof Error ? err.message.slice(0, 120) : 'notification_persist_failed'
        );
      }
    }

    out = {
      triggered: true,
      eventId,
      eventType,
      isDuplicateRetry,
      stored: record.delivery.in_app.status === 'stored',
      channels: toPublicDelivery(record.delivery),
    };
  });

  notifWriteLock = nextLock.catch(() => {
    // Keep mutex alive after any error
  });
  await nextLock;
  return out;
}

export function redactNotificationForRole(
  record: StoredNotificationRecord,
  role: ClinicRoleLike
): PublicNotificationView {
  const safeRole = role === 'physician' || role === 'admin' ? role : 'receptionist';
  const isRead = record.readByRoles.includes(safeRole);
  const canOpenPatient = safeRole === 'physician' || safeRole === 'admin';
  return {
    eventId: record.eventId,
    caseId: canOpenPatient ? record.caseId : 'Protected',
    eventType: record.eventType,
    severity: record.severity,
    diagnosis: canOpenPatient
      ? record.diagnosis || 'Review red-flag details'
      : 'Restricted — Physician or Clinic Admin only',
    eventDate: record.eventDate,
    isSynthetic: record.isSynthetic,
    dashboardUrl: canOpenPatient ? record.dashboardUrl : '',
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    isRead,
    ...(record.readAt ? { readAt: record.readAt } : {}),
    canOpenPatient,
    delivery: toPublicDelivery(record.delivery),
  };
}

export async function listPersistentNotifications(params: {
  role: ClinicRoleLike;
  sheetsClient?: SheetsNotificationsClientLike;
  mainSheetId?: string;
}): Promise<{ notifications: PublicNotificationView[]; warning?: string }> {
  const spreadsheetId = params.mainSheetId ?? MAIN_SHEET_ID;
  let sheets: SheetsNotificationsClientLike;
  try {
    sheets =
      params.sheetsClient ??
      (getSheetsClient() as unknown as SheetsNotificationsClientLike);
  } catch {
    return { notifications: [], warning: 'Google Sheets service account not configured.' };
  }

  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: NOTIFICATIONS_RANGE,
      valueRenderOption: 'FORMATTED_VALUE',
    });
    const values = res.data.values ?? [];
    const headerIdx = values.findIndex(
      (row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== '')
    );
    if (headerIdx < 0) return { notifications: [] };

    const records = values
      .slice(headerIdx + 1)
      .map((row) => rowToRecord(row as unknown[]))
      .filter((r): r is StoredNotificationRecord => r !== null)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    return {
      notifications: records.map((r) => redactNotificationForRole(r, params.role)),
    };
  } catch (err) {
    const status = extractHttpStatus(err);
    if (status === 400 || status === 404) {
      return { notifications: [] };
    }
    return {
      notifications: [],
      warning: `Could not load persistent notifications (HTTP ${status}).`,
    };
  }
}

export async function markPersistentNotificationsRead(params: {
  eventIds: string[];
  role: ClinicRoleLike;
  sheetsClient?: SheetsNotificationsClientLike;
  mainSheetId?: string;
  now?: () => Date;
}): Promise<{ updated: number; eventIds: string[] }> {
  const safeRole: ClinicRoleLike =
    params.role === 'physician' || params.role === 'admin' ? params.role : 'receptionist';
  const targetIds = new Set(
    params.eventIds
      .map((id) => String(id ?? '').trim())
      .filter((id) => id.startsWith('RF-'))
  );
  if (targetIds.size === 0) {
    return { updated: 0, eventIds: [] };
  }

  const spreadsheetId = params.mainSheetId ?? MAIN_SHEET_ID;
  const nowIso = (params.now ?? (() => new Date()))().toISOString();
  const sheets =
    params.sheetsClient ??
    (getSheetsClient() as unknown as SheetsNotificationsClientLike);

  let updatedIds: string[] = [];
  const nextLock = notifWriteLock.then(async () => {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: NOTIFICATIONS_RANGE,
      valueRenderOption: 'FORMATTED_VALUE',
    });
    const values = res.data.values ?? [];
    const headerIdx = values.findIndex(
      (row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== '')
    );
    if (headerIdx < 0) return;

    const endCol = columnIndexToA1(NOTIFICATION_HEADERS.length - 1);
    const dataRows = values.slice(headerIdx + 1);
    for (let i = 0; i < dataRows.length; i += 1) {
      const rec = rowToRecord(dataRows[i] as unknown[]);
      if (!rec || !targetIds.has(rec.eventId)) continue;
      if (!rec.readByRoles.includes(safeRole)) {
        rec.readByRoles.push(safeRole);
        rec.readAt = nowIso;
        rec.updatedAt = nowIso;
        const rowNum = headerIdx + i + 2;
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `'${NOTIFICATIONS_TAB}'!A${rowNum}:${endCol}${rowNum}`,
          valueInputOption: 'RAW',
          requestBody: { values: [recordToRow(rec)] },
        });
        updatedIds.push(rec.eventId);
      }
    }
  });

  notifWriteLock = nextLock.catch(() => {
    // Keep mutex alive
  });
  await nextLock;
  return { updated: updatedIds.length, eventIds: updatedIds };
}
