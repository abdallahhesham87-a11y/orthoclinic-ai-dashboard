import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  isGeminiConfigured,
  runAggregateConsult,
  runStructuredClinicalConsult,
} from './server/gemini.ts';
import {
  CASES_TAB,
  fetchDashboardData,
  fetchSheetMeta,
  isServiceAccountConfigured,
  recordDemoSignoff,
  ServiceAccountNotConfiguredError,
  SheetsApiError,
  ValidationError,
} from './server/sheets.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Simple in-memory rate limiter for /api/consult (10 requests / minute per IP)
const CONSULT_LIMIT = 10;
const CONSULT_WINDOW_MS = 60_000;
const consultBuckets = new Map<string, number[]>();

function isConsultRateLimited(ip: string): boolean {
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

function sendKnownError(res: Response, err: unknown, fallbackMessage: string) {
  if (
    err instanceof ServiceAccountNotConfiguredError ||
    err instanceof SheetsApiError ||
    err instanceof ValidationError
  ) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  console.error(fallbackMessage, err instanceof Error ? err.message : err);
  return res.status(502).json({ error: fallbackMessage });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', async (_req: Request, res: Response) => {
    const serviceAccountConfigured = isServiceAccountConfigured();
    const geminiConfigured = isGeminiConfigured();
    let sheetsReachable = false;

    if (serviceAccountConfigured) {
      try {
        await fetchSheetMeta(false);
        sheetsReachable = true;
      } catch {
        sheetsReachable = false;
      }
    }

    res.json({
      ok: true,
      sheetsReachable,
      geminiConfigured,
      serviceAccountConfigured,
      casesTab: CASES_TAB,
    });
  });

  app.get('/api/meta', async (req: Request, res: Response) => {
    try {
      const bypass = req.query.refresh === '1';
      const meta = await fetchSheetMeta(bypass);
      res.json(meta);
    } catch (err) {
      sendKnownError(res, err, 'Could not fetch Google Sheets metadata.');
    }
  });

  app.get('/api/data', async (req: Request, res: Response) => {
    try {
      const bypass = req.query.refresh === '1';
      const data = await fetchDashboardData(bypass);
      res.json(data);
    } catch (err) {
      sendKnownError(res, err, 'Could not load Google Sheets data. Retry or check permissions.');
    }
  });

  app.post('/api/consult', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isConsultRateLimited(clientIp)) {
      return res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before asking another question.',
      });
    }

    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (question.length < 3 || question.length > 1000) {
      return res.status(400).json({
        error: 'Please enter a question between 3 and 1,000 characters.',
      });
    }

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add it in Secrets to enable AI data consultation.',
      });
    }

    try {
      // Server builds the aggregate snapshot itself — never trust client-supplied snapshot
      const data = await fetchDashboardData(false);
      const result = await runAggregateConsult(question, data);
      return res.json(result);
    } catch (err) {
      if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      console.error('/api/consult error:', err instanceof Error ? err.message : err);
      return res.status(502).json({ error: 'The AI consultation could not be completed.' });
    }
  });

  app.post('/api/clinical-consult', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isConsultRateLimited(clientIp)) {
      return res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before running another consultation.',
      });
    }

    const strField = (key: string, maxLen = 2000): string => {
      const v = req.body?.[key];
      return typeof v === 'string' ? v.trim().slice(0, maxLen) : '';
    };

    const presentingComplaint = strField('presentingComplaint', 1000);
    if (presentingComplaint.length < 3) {
      return res.status(400).json({
        error: 'Please enter a presenting complaint (at least 3 characters).',
      });
    }

    if (!isGeminiConfigured()) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add it in Secrets to enable AI clinical consultation.',
      });
    }

    try {
      const result = await runStructuredClinicalConsult({
        presentingComplaint,
        historyOfPresentIllness: strField('historyOfPresentIllness', 3000),
        duration: strField('duration', 300),
        painCharacteristics: strField('painCharacteristics', 1000),
        medicalHistory: strField('medicalHistory', 1500),
        physicalExam: strField('physicalExam', 2000),
        investigations: strField('investigations', 1500),
        previousTreatments: strField('previousTreatments', 1500),
        redFlagSymptoms: strField('redFlagSymptoms', 1500),
        language: req.body?.language === 'ar' ? 'ar' : 'en',
      });
      return res.json(result);
    } catch (err) {
      console.error('/api/clinical-consult error:', err instanceof Error ? err.message : err);
      return res.status(502).json({ error: 'The structured clinical consultation could not be completed.' });
    }
  });

  app.post('/api/signoff', async (req: Request, res: Response) => {
    try {
      const reportId = typeof req.body?.reportId === 'string' ? req.body.reportId : '';
      const reviewer = typeof req.body?.reviewer === 'string' ? req.body.reviewer : '';
      const attested = req.body?.attested === true;

      const result = await recordDemoSignoff({ reportId, reviewer, attested });
      return res.json(result);
    } catch (err) {
      sendKnownError(res, err, 'Sign-off could not be saved.');
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OrthoClinic AI server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
