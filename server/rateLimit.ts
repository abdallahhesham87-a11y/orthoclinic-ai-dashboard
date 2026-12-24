export interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  maxBuckets?: number;
}

export interface RateLimitResult {
  limited: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Simple bounded in-memory sliding-window rate limiter.
 * NOTE: In serverless environments (Vercel), limits apply per warm instance
 * and are NOT globally shared across concurrent replicas.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const { limit, windowMs, maxBuckets = 2000 } = options;
  const buckets = new Map<string, number[]>();

  function pruneStale(now: number): void {
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
    while (buckets.size > maxBuckets) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }

  return function check(key: string, now: number = Date.now()): RateLimitResult {
    if (buckets.size > maxBuckets / 2) {
      pruneStale(now);
    }
    const safeKey = String(key || 'unknown').slice(0, 128);
    const timestamps = (buckets.get(safeKey) ?? []).filter((t) => now - t < windowMs);

    if (timestamps.length >= limit) {
      buckets.set(safeKey, timestamps);
      const oldest = timestamps[0] ?? now;
      const retryAfterMs = Math.max(1000, windowMs - (now - oldest));
      return {
        limited: true,
        remaining: 0,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
      };
    }

    timestamps.push(now);
    buckets.set(safeKey, timestamps);
    return {
      limited: false,
      remaining: Math.max(0, limit - timestamps.length),
      retryAfterSec: 0,
    };
  };
}

export function extractClientIp(
  headers?: Record<string, string | string[] | undefined>
): string {
  const forwarded = headers?.['x-forwarded-for'];
  const raw =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : Array.isArray(forwarded)
        ? String(forwarded[0] ?? '').split(',')[0].trim()
        : '';
  if (raw) return raw;
  const realIp = headers?.['x-real-ip'];
  const realRaw = Array.isArray(realIp) ? String(realIp[0] ?? '').trim() : String(realIp ?? '').trim();
  return realRaw || 'unknown';
}
