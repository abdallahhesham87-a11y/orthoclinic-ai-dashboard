import {
  fetchDashboardData,
  ServiceAccountNotConfiguredError,
  SheetsApiError,
  ValidationError,
} from '../server/sheets.ts';

interface VercelLikeReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface VercelLikeRes {
  setHeader?(name: string, value: string): void;
  status(code: number): VercelLikeRes;
  json(body: unknown): void;
}

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  try {
    const refreshParam = req.query?.refresh;
    const bypass = refreshParam === '1' || (Array.isArray(refreshParam) && refreshParam[0] === '1');
    const data = await fetchDashboardData(bypass);
    res.setHeader?.('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader?.('Pragma', 'no-cache');
    return res.status(200).json(data);
  } catch (err) {
    if (
      err instanceof ServiceAccountNotConfiguredError ||
      err instanceof SheetsApiError ||
      err instanceof ValidationError
    ) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('/api/data error:', err instanceof Error ? err.message : err);
    return res
      .status(502)
      .json({ error: 'Could not load Google Sheets data. Retry or check permissions.' });
  }
}
