import { createRateLimiter, extractClientIp } from '../server/rateLimit.ts';
import {
  ServiceAccountNotConfiguredError,
  SheetsApiError,
  upsertEmailSubscription,
  ValidationError,
} from '../server/sheets.ts';

interface VercelLikeReq {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

const checkSubsLimit = createRateLimiter({ limit: 15, windowMs: 60_000 });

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

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const rl = checkSubsLimit(`subs:${extractClientIp(req.headers)}`);
  if (rl.limited) {
    return res.status(429).json({
      error: 'Rate limit exceeded. Please wait a minute before updating subscriptions.',
    });
  }

  try {
    const result = await upsertEmailSubscription(parseBody(req.body));
    return res.status(200).json(result);
  } catch (err) {
    if (
      err instanceof ServiceAccountNotConfiguredError ||
      err instanceof SheetsApiError ||
      err instanceof ValidationError
    ) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('/api/subscriptions error:', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'Subscription could not be saved.' });
  }
}
