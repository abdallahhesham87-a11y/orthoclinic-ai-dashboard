import {
  createSyntheticCase,
  ServiceAccountNotConfiguredError,
  SheetsApiError,
  ValidationError,
} from '../server/sheets.ts';
import { createRateLimiter, extractClientIp } from '../server/rateLimit.ts';
import { dispatchRedFlagNotification } from '../server/notifications.ts';
import { buildDashboardUrl } from '../server/webhook.ts';

const checkCasesLimit = createRateLimiter({ limit: 20, windowMs: 60_000 });

interface VercelLikeReq {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelLikeRes {
  status(code: number): VercelLikeRes;
  json(body: unknown): void;
}

function parseBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

function headerValue(req: VercelLikeReq, name: string): string {
  const val = req.headers?.[name];
  return Array.isArray(val) ? String(val[0] ?? '') : String(val ?? '');
}

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const rl = checkCasesLimit(`cases:${extractClientIp(req.headers)}`);
  if (rl.limited) {
    return res.status(429).json({
      error: 'Rate limit exceeded. Please wait a minute before adding another case.',
    });
  }

  try {
    const body = parseBody(req.body);
    const created = await createSyntheticCase(body);

    const origin = headerValue(req, 'origin');
    const host = headerValue(req, 'x-forwarded-host') || headerValue(req, 'host');
    const proto = headerValue(req, 'x-forwarded-proto') || 'https';
    const dashboardUrl = buildDashboardUrl(
      process.env.APP_URL,
      origin || (host ? `${proto}://${host}` : '')
    );

    const notification =
      created.redFlagStatus === 'YES'
        ? await dispatchRedFlagNotification({
            caseId: created.caseId,
            redFlagStatus: created.redFlagStatus,
            severity: created.severity,
            diagnosis: created.diagnosis,
            eventDate: created.visitDate,
            isSynthetic: created.isSynthetic,
            dashboardUrl,
          })
        : { triggered: false, reason: 'not_red_flag' };
    const wh = notification.channels?.zapier_webhook;
    const webhook =
      created.redFlagStatus !== 'YES'
        ? { attempted: false, sent: false, reason: 'not_red_flag' }
        : {
            attempted: wh ? wh.status !== 'not_configured' && wh.attempts > 0 : false,
            sent: wh?.status === 'sent',
            ...(wh?.httpStatus !== undefined ? { status: wh.httpStatus } : {}),
            ...(wh?.error ? { reason: wh.error } : {}),
          };
    return res.status(201).json({ ...created, webhook, notification });
  } catch (err) {
    if (
      err instanceof ServiceAccountNotConfiguredError ||
      err instanceof SheetsApiError ||
      err instanceof ValidationError
    ) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('/api/cases error:', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'Case could not be saved.' });
  }
}
