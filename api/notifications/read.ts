import {
  markPersistentNotificationsRead,
  type ClinicRoleLike,
} from '../../server/notifications.ts';
import { createRateLimiter, extractClientIp } from '../../server/rateLimit.ts';

interface VercelLikeReq {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelLikeRes {
  status(code: number): VercelLikeRes;
  json(body: unknown): void;
}

const checkNotifMarkLimit = createRateLimiter({ limit: 60, windowMs: 60_000 });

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
  const rl = checkNotifMarkLimit(`notif-read:${extractClientIp(req.headers)}`);
  if (rl.limited) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
  }

  try {
    const body = parseBody(req.body);
    const roleRaw = String(body.role ?? '').trim().toLowerCase();
    const role: ClinicRoleLike =
      roleRaw === 'physician' || roleRaw === 'admin' ? roleRaw : 'receptionist';
    const idsRaw = Array.isArray(body.eventIds)
      ? body.eventIds
      : typeof body.eventId === 'string'
        ? [body.eventId]
        : [];
    const eventIds = idsRaw
      .map((x) => String(x ?? '').trim())
      .filter((x) => x.length > 0 && x.length <= 128)
      .slice(0, 100);

    if (eventIds.length === 0) {
      return res.status(400).json({ error: 'Provide eventId or eventIds to mark as read.' });
    }

    const result = await markPersistentNotificationsRead({ eventIds, role });
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    console.error('/api/notifications/read error:', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'Could not update notification read state.' });
  }
}
