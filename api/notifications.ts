import {
  listPersistentNotifications,
  type ClinicRoleLike,
} from '../server/notifications.ts';
import { createRateLimiter, extractClientIp } from '../server/rateLimit.ts';

interface VercelLikeReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelLikeRes {
  status(code: number): VercelLikeRes;
  json(body: unknown): void;
}

const checkNotifReadLimit = createRateLimiter({ limit: 60, windowMs: 60_000 });

function parseRole(req: VercelLikeReq): ClinicRoleLike {
  const qRole = Array.isArray(req.query?.role) ? req.query?.role[0] : req.query?.role;
  let raw = String(qRole ?? '').trim().toLowerCase();
  if (!raw && req.url) {
    try {
      const parsed = new URL(req.url, 'https://localhost');
      raw = String(parsed.searchParams.get('role') ?? '').trim().toLowerCase();
    } catch {
      raw = '';
    }
  }
  return raw === 'physician' || raw === 'admin' ? raw : 'receptionist';
}

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const rl = checkNotifReadLimit(`notif-get:${extractClientIp(req.headers)}`);
  if (rl.limited) {
    return res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
  }

  try {
    const role = parseRole(req);
    const result = await listPersistentNotifications({ role });
    return res.status(200).json(result);
  } catch (err) {
    console.error('/api/notifications error:', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'Could not load notifications.' });
  }
}
