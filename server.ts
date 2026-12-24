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
  createSyntheticCase,
  fetchDashboardData,
  fetchSheetMeta,
  isServiceAccountConfigured,
  recordDemoSignoff,
  ServiceAccountNotConfiguredError,
  SheetsApiError,
  unsubscribeEmail,
  upsertEmailSubscription,
  ValidationError,
} from './server/sheets.ts';
import gmailOAuthStartHandler from './api/gmail/oauth/start.ts';
import gmailOAuthCallbackHandler from './api/gmail/oauth/callback.ts';
import analyzeReportImageHandler from './api/analyze-report-image.ts';
import { isGmailOAuthClientConfigured, isGmailOAuthConfigured } from './server/gmail.ts';
import {
  dispatchRedFlagNotification,
  isEmailDeliveryConfigured,
  listPersistentNotifications,
  markPersistentNotificationsRead,
  resolveOwnerEmail,
  type ClinicRoleLike,
} from './server/notifications.ts';
import {
  buildDashboardUrl,
  isRedFlagWebhookConfigured,
} from './server/webhook.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Simple in-memory rate limiter for /api/consult (10 requests / minute per IP)
const CONSULT_LIMIT = 10;
const CONSULT_WINDOW_MS = 60_000;
const consultBuckets = new Map<string, number[]>();
const mutationBuckets = new Map<string, number[]>();

function isRateLimited(
  buckets: Map<string, number[]>,
  key: string,
  limit: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const timestamps = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (timestamps.length >= limit) {
    buckets.set(key, timestamps);
    return true;
  }
  timestamps.push(now);
  buckets.set(key, timestamps);
  return false;
}

function isConsultRateLimited(ip: string): boolean {
  return isRateLimited(consultBuckets, ip, CONSULT_LIMIT, CONSULT_WINDOW_MS);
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
  const defaultJson = express.json({ limit: '64kb' });
  const imageJson = express.json({ limit: '8mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/analyze-report-image') return next();
    return defaultJson(req, res, next);
  });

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
      redFlagWebhookConfigured: isRedFlagWebhookConfigured(),
      ownerEmailConfigured: Boolean(resolveOwnerEmail()),
      emailDeliveryConfigured: isEmailDeliveryConfigured(),
      gmailOAuthConfigured: isGmailOAuthConfigured(),
      gmailOAuthClientConfigured: isGmailOAuthClientConfigured(),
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
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.set('Pragma', 'no-cache');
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

  app.post('/api/analyze-report-image', imageJson, async (req: Request, res: Response) => {
    await analyzeReportImageHandler(
      {
        method: req.method,
        body: req.body,
        headers: req.headers as Record<string, string | string[] | undefined>,
      },
      res
    );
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

  app.post('/api/cases', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(mutationBuckets, `cases:${clientIp}`, 20, 60_000)) {
      return res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before adding another case.',
      });
    }

    try {
      const created = await createSyntheticCase(req.body);
      const reqOrigin =
        typeof req.headers.origin === 'string'
          ? req.headers.origin
          : `${req.protocol}://${req.get('host') ?? ''}`;
      const dashboardUrl = buildDashboardUrl(process.env.APP_URL, reqOrigin);

      const notification =
        created.redFlagStatus === 'YES'
          ? await dispatchRedFlagNotification({
              caseId: created.caseId,
              redFlagStatus: created.redFlagStatus,
              severity: created.severity,
              diagnosis: created.diagnosis,
              eventDate: created.visitDate,
              isSynthetic: created.isSynthetic,
              dashboardUrl,
            })
          : { triggered: false, reason: 'not_red_flag' };
      const wh = notification.channels?.zapier_webhook;
      const webhook =
        created.redFlagStatus !== 'YES'
          ? { attempted: false, sent: false, reason: 'not_red_flag' }
          : {
              attempted: wh ? wh.status !== 'not_configured' && wh.attempts > 0 : false,
              sent: wh?.status === 'sent',
              ...(wh?.httpStatus !== undefined ? { status: wh.httpStatus } : {}),
              ...(wh?.error ? { reason: wh.error } : {}),
            };
      return res.status(201).json({
        ...created,
        webhook,
        notification,
      });
    } catch (err) {
      sendKnownError(res, err, 'Case could not be saved.');
    }
  });

  app.post('/api/subscriptions', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(mutationBuckets, `subs:${clientIp}`, 15, 60_000)) {
      return res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before updating subscriptions.',
      });
    }

    try {
      const result = await upsertEmailSubscription(req.body);
      return res.json(result);
    } catch (err) {
      sendKnownError(res, err, 'Subscription could not be saved.');
    }
  });

  app.get('/api/gmail/oauth/start', async (req: Request, res: Response) => {
    await gmailOAuthStartHandler(
      {
        method: req.method,
        headers: req.headers as Record<string, string | string[] | undefined>,
      },
      res
    );
  });

  app.get(['/api/gmail/oauth/callback', '/api/gmail/oauth/callback/'], async (req: Request, res: Response) => {
    await gmailOAuthCallbackHandler(
      {
        method: req.method,
        query: req.query as Record<string, string | string[] | undefined>,
        url: req.originalUrl,
        headers: req.headers as Record<string, string | string[] | undefined>,
      },
      res
    );
  });

  app.get('/api/notifications', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(mutationBuckets, `notif-get:${clientIp}`, 60, 60_000)) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
    }
    try {
      const roleRaw = String(req.query.role ?? '').trim().toLowerCase();
      const role: ClinicRoleLike =
        roleRaw === 'physician' || roleRaw === 'admin' ? roleRaw : 'receptionist';
      const result = await listPersistentNotifications({ role });
      return res.json(result);
    } catch (err) {
      sendKnownError(res, err, 'Could not load notifications.');
    }
  });

  app.post('/api/notifications/read', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(mutationBuckets, `notif-read:${clientIp}`, 60, 60_000)) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
    }
    try {
      const roleRaw = String(req.body?.role ?? '').trim().toLowerCase();
      const role: ClinicRoleLike =
        roleRaw === 'physician' || roleRaw === 'admin' ? roleRaw : 'receptionist';
      const idsRaw = Array.isArray(req.body?.eventIds)
        ? req.body.eventIds
        : typeof req.body?.eventId === 'string'
          ? [req.body.eventId]
          : [];
      const eventIds = idsRaw
        .map((x: unknown) => String(x ?? '').trim())
        .filter((x: string) => x.length > 0 && x.length <= 128)
        .slice(0, 100);
      if (eventIds.length === 0) {
        return res.status(400).json({ error: 'Provide eventId or eventIds to mark as read.' });
      }
      const result = await markPersistentNotificationsRead({ eventIds, role });
      return res.json({ ok: true, ...result });
    } catch (err) {
      sendKnownError(res, err, 'Could not update notification read state.');
    }
  });

  app.post('/api/subscriptions/unsubscribe', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(mutationBuckets, `subs:${clientIp}`, 15, 60_000)) {
      return res.status(429).json({
        error: 'Rate limit exceeded. Please wait a minute before updating subscriptions.',
      });
    }

    try {
      const result = await unsubscribeEmail(req.body);
      return res.json(result);
    } catch (err) {
      sendKnownError(res, err, 'Unsubscribe could not be saved.');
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
