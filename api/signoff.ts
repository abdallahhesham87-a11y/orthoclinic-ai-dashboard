import {
  recordDemoSignoff,
  ServiceAccountNotConfiguredError,
  SheetsApiError,
  ValidationError,
} from '../server/sheets.ts';

interface VercelLikeReq {
  method?: string;
  body?: unknown;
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

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const body = parseBody(req.body);
    const reportId = typeof body.reportId === 'string' ? body.reportId : '';
    const reviewer = typeof body.reviewer === 'string' ? body.reviewer : '';
    const attested = body.attested === true;

    const result = await recordDemoSignoff({ reportId, reviewer, attested });
    return res.status(200).json(result);
  } catch (err) {
    if (
      err instanceof ServiceAccountNotConfiguredError ||
      err instanceof SheetsApiError ||
      err instanceof ValidationError
    ) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('/api/signoff error:', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'Sign-off could not be saved.' });
  }
}
