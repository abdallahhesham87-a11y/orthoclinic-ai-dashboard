import {
  analyzeReportImage,
  isGeminiConfigured,
  type AllowedReportImageMime,
  type ReportImageCategory,
} from '../server/gemini.ts';
import { createRateLimiter, extractClientIp } from '../server/rateLimit.ts';

interface VercelLikeReq {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelLikeRes {
  status(code: number): VercelLikeRes;
  json(body: unknown): void;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB decoded binary limit
const ALLOWED_MIME_TYPES = new Set<AllowedReportImageMime>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const ALLOWED_CATEGORIES = new Set<ReportImageCategory>(['auto', 'bloodwork', 'radiology']);

const checkAnalyzeLimit = createRateLimiter({ limit: 15, windowMs: 60_000 });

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

function stripDataUrlPrefix(raw: string): { base64: string; detectedMime?: string } {
  const trimmed = raw.trim();
  const match = /^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(trimmed);
  if (match) {
    return {
      detectedMime: match[1].toLowerCase().trim(),
      base64: match[2].replace(/\s+/g, ''),
    };
  }
  return { base64: trimmed.replace(/\s+/g, '') };
}

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const rl = checkAnalyzeLimit(`report-cam:${extractClientIp(req.headers)}`);
  if (rl.limited) {
    return res.status(429).json({
      error: 'Rate limit exceeded. Please wait a minute before scanning another report.',
    });
  }

  const body = parseBody(req.body);
  const rawImage = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
  if (!rawImage.trim()) {
    return res.status(400).json({ error: 'Please provide an image to analyze.' });
  }

  const { base64, detectedMime } = stripDataUrlPrefix(rawImage);
  const requestedMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  const mimeType = (detectedMime || requestedMime) as AllowedReportImageMime;

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({
      error: 'Unsupported image format. Upload a JPEG, PNG, or WebP image.',
    });
  }

  if (!base64 || !/^[A-Za-z0-9+/=]+$/.test(base64)) {
    return res.status(400).json({ error: 'Invalid base64 image payload.' });
  }

  const decodedBytes = Buffer.byteLength(base64, 'base64');
  if (decodedBytes === 0) {
    return res.status(400).json({ error: 'Uploaded image is empty.' });
  }
  if (decodedBytes > MAX_IMAGE_BYTES) {
    return res.status(413).json({
      error: 'Image exceeds the 5 MB limit. Please capture or upload a smaller photo.',
    });
  }

  const rawCategory = typeof body.reportCategory === 'string' ? body.reportCategory.trim().toLowerCase() : 'auto';
  const reportCategory: ReportImageCategory = ALLOWED_CATEGORIES.has(rawCategory as ReportImageCategory)
    ? (rawCategory as ReportImageCategory)
    : 'auto';

  const language: 'en' | 'ar' = body.language === 'ar' ? 'ar' : 'en';

  if (!isGeminiConfigured()) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. AI report scanning is currently unavailable.',
    });
  }

  try {
    const result = await analyzeReportImage({
      imageBase64: base64,
      mimeType,
      reportCategory,
      language,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error('/api/analyze-report-image error:', err instanceof Error ? err.message : err);
    return res.status(502).json({
      error: 'Could not analyze the report image. Retry with a clearer, well-lit photo.',
    });
  }
}
