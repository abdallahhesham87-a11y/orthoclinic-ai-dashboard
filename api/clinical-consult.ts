import { isGeminiConfigured, runStructuredClinicalConsult } from '../server/gemini.ts';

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

function strField(body: Record<string, unknown>, key: string, maxLen = 2000): string {
  const v = body[key];
  return typeof v === 'string' ? v.trim().slice(0, maxLen) : '';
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
      error: 'Rate limit exceeded. Please wait a minute before running another consultation.',
    });
  }

  const body = parseBody(req.body);
  const presentingComplaint = strField(body, 'presentingComplaint', 1000);
  if (presentingComplaint.length < 3) {
    return res.status(400).json({
      error: 'Please enter a presenting complaint (at least 3 characters).',
    });
  }

  if (!isGeminiConfigured()) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in environment variables to enable AI clinical consultation.',
    });
  }

  try {
    const result = await runStructuredClinicalConsult({
      presentingComplaint,
      historyOfPresentIllness: strField(body, 'historyOfPresentIllness', 3000),
      duration: strField(body, 'duration', 300),
      painCharacteristics: strField(body, 'painCharacteristics', 1000),
      medicalHistory: strField(body, 'medicalHistory', 1500),
      physicalExam: strField(body, 'physicalExam', 2000),
      investigations: strField(body, 'investigations', 1500),
      previousTreatments: strField(body, 'previousTreatments', 1500),
      redFlagSymptoms: strField(body, 'redFlagSymptoms', 1500),
      language: body.language === 'ar' ? 'ar' : 'en',
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('/api/clinical-consult error:', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'The structured clinical consultation could not be completed.' });
  }
}
