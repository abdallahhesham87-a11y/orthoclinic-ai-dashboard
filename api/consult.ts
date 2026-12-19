import { isGeminiConfigured, runAggregateConsult } from '../server/gemini.ts';
import {
  fetchDashboardData,
  ServiceAccountNotConfiguredError,
  SheetsApiError,
} from '../server/sheets.ts';

interface VercelLikeReq {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelLikeRes {
  status(code: number): VercelLikeRes;
  json(body: unknown): void;
}

const CONSULT_LIMIT = 10;
const CONSULT_WINDOW_MS = 60_000;
const consultBuckets = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (consultBuckets.get(ip) ?? []).filter((t) => now - t < CONSULT_WINDOW_MS);
  if (timestamps.length >= CONSULT_LIMIT) {
    consultBuckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  consultBuckets.set(ip, timestamps);
  return false;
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

  const forwarded = req.headers?.['x-forwarded-for'];
  const clientIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : Array.isArray(forwarded) ? forwarded[0] : '') ||
    'unknown';
  if (isRateLimited(clientIp)) {
    return res.status(429).json({
      error: 'Rate limit exceeded. Please wait a minute before asking another question.',
    });
  }

  const body = parseBody(req.body);
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (question.length < 3 || question.length > 1000) {
    return res.status(400).json({
      error: 'Please enter a question between 3 and 1,000 characters.',
    });
  }

  if (!isGeminiConfigured()) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in environment variables to enable AI data consultation.',
    });
  }

  try {
    const data = await fetchDashboardData(false);
    const result = await runAggregateConsult(question, data);
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('/api/consult error:', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'The AI consultation could not be completed.' });
  }
}
