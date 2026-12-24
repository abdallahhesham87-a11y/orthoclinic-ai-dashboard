import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('demo red-flag button visibility: no-store headers, optimistic insert, newest-first sorting, filter reset', () => {
  const apiData = read('api/data.ts');
  assert.match(apiData, /Cache-Control.*no-store/i);

  const server = read('server.ts');
  assert.match(server, /app\.get\('\/api\/data'[\s\S]*?no-store/i);

  const libApi = read('src/lib/api.ts');
  assert.match(libApi, /cache:\s*'no-store'/);

  const app = read('src/App.tsx');
  assert.match(app, /makeOptimisticRow/);
  assert.match(app, /const hasCreated = fresh\.patients\.some/);

  const overview = read('src/components/OverviewView.tsx');
  assert.match(overview, /parseDateMs\(b\)\s*-\s*parseDateMs\(a\)/);
  assert.match(overview, /setPage\(0\)/);

  const patientsView = read('src/components/PatientsView.tsx');
  assert.match(patientsView, /setQuery\(''\)/);
  assert.match(patientsView, /setRiskFilter\('all'\)/);
});

test('email subscription preferences: explicit Critical_Red_Flag_Alerts flag and never fabricates Verified_At', () => {
  const sheets = read('server/sheets.ts');
  assert.match(sheets, /criticalRedFlagAlerts/);
  assert.match(sheets, /h === 'verified_at'[\s\S]*?out\.push\(prev\)/);

  const panel = read('src/components/ReviewerNotificationsPanel.tsx');
  assert.match(panel, /Critical_Red_Flag_Alerts/);
  assert.match(panel, /Verified_At/);
  assert.match(panel, /unsubscribeReviewer/);

  const shell = read('src/components/AppShell.tsx');
  assert.match(shell, /Manage email subscriptions/);
});

test('referrals workflow: local HOLD drafts mounted in PatientsView Records tab and ReportsView', () => {
  const ctx = read('src/context/WorkspaceContext.tsx');
  assert.match(ctx, /export interface ReferralRecord/);
  assert.match(ctx, /isSyntheticDemo: true/);
  assert.match(ctx, /addReferral/);

  const panel = read('src/components/ReferralsPanel.tsx');
  assert.match(panel, /HOLD — NOT SENT/);
  assert.match(panel, /escapeHtml/);

  const patientsView = read('src/components/PatientsView.tsx');
  assert.match(patientsView, /<ReferralsPanel/);

  const reportsView = read('src/components/ReportsView.tsx');
  assert.match(reportsView, /linkedLocalReferrals/);
  assert.match(reportsView, /Local Referral Drafts \(HOLD/);
});

test('AI report camera: server-side Gemini Interactions API, PII isolation, size/MIME/rate limits, local Case ID attachment', () => {
  const gemini = read('server/gemini.ts');
  assert.match(gemini, /export async function analyzeReportImage/);
  assert.match(gemini, /store:\s*false/);
  assert.match(gemini, /type:\s*'image'/);
  assert.match(gemini, /interaction\.output_text/);
  assert.doesNotMatch(gemini, /interaction\.output_text\s*\(/);
  assert.match(gemini, /\[REDACTED\]/);

  const route = read('api/analyze-report-image.ts');
  assert.match(route, /MAX_IMAGE_BYTES = 5 \* 1024 \* 1024/);
  assert.match(route, /image\/jpeg/);
  assert.match(route, /image\/png/);
  assert.match(route, /image\/webp/);
  assert.match(route, /status\(413\)/);
  assert.match(route, /status\(429\)/);
  assert.match(route, /status\(503\)/);

  const server = read('server.ts');
  assert.match(server, /\/api\/analyze-report-image/);
  assert.match(server, /limit:\s*'8mb'/);

  const camera = read('src/components/ReportCameraPanel.tsx');
  assert.match(camera, /getUserMedia/);
  assert.match(camera, /capture="environment"/);
  assert.match(camera, /MAX_DIM = 1600/);
  assert.match(camera, /Attach Summary to Patient Report/);
  assert.match(camera, /escapeHtml/);
  assert.doesNotMatch(camera, /GEMINI_API_KEY|@google\/genai/);

  const apiCall = read('src/lib/api.ts');
  const analyzeBlock = apiCall.slice(apiCall.indexOf('export interface AnalyzeReportImageInput'));
  assert.doesNotMatch(analyzeBlock, /patientName|caseId|email|phone/i);

  const reportsView = read('src/components/ReportsView.tsx');
  assert.match(reportsView, /linkedAttachments/);
});
