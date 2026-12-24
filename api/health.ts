import { isGeminiConfigured } from '../server/gemini.ts';
import {
  CASES_TAB,
  fetchSheetMeta,
  isServiceAccountConfigured,
} from '../server/sheets.ts';
import { isGmailOAuthClientConfigured, isGmailOAuthConfigured } from '../server/gmail.ts';
import { isEmailDeliveryConfigured, resolveOwnerEmail } from '../server/notifications.ts';
import { isRedFlagWebhookConfigured } from '../server/webhook.ts';

interface VercelLikeReq {
  method?: string;
}

interface VercelLikeRes {
  status(code: number): VercelLikeRes;
  json(body: unknown): void;
}

export default async function handler(req: VercelLikeReq, res: VercelLikeRes) {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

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

  return res.status(200).json({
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
}
