import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("SoapReportRecord types Patient_Release_Status and ReportsView displays it with HOLD fallback", () => {
  const typesSrc = fs.readFileSync(path.resolve("src/types/ortho.ts"), "utf8");
  assert.match(typesSrc, /Patient_Release_Status:\s*string;/);
  assert.match(typesSrc, /Referral_Status\?:\s*string;/);
  assert.match(typesSrc, /Referral_Draft\?:\s*string;/);
  assert.match(typesSrc, /Referral_QA\?:\s*string;/);

  const reportsSrc = fs.readFileSync(path.resolve("src/components/ReportsView.tsx"), "utf8");
  const matches = reportsSrc.match(/selected\.Patient_Release_Status/g) ?? [];
  assert.ok(matches.length >= 2, "Expected Patient_Release_Status in both UI and printable report");
  assert.match(reportsSrc, /HOLD — SYNTHETIC DEMONSTRATION ONLY; NO PATIENT RELEASE/);
});

test("OverviewView uses buildDiagnosisGroups instead of truncating keys before aggregation", () => {
  const src = fs.readFileSync(path.resolve("src/components/OverviewView.tsx"), "utf8");
  assert.match(src, /import\s*\{\s*buildDiagnosisGroups\s*\}\s*from\s*'\.\.\/utils\/chartLabels';/);
  assert.match(src, /buildDiagnosisGroups\(/);
  assert.doesNotMatch(src, /map\.get\(short\)/);
});

test("export.ts exports csvCell with formula-injection neutralization", () => {
  const src = fs.readFileSync(path.resolve("src/utils/export.ts"), "utf8");
  assert.match(src, /export function csvCell\(/);
  assert.match(src, /\[=\+\\-@\\t\\r\]/);
  assert.match(src, /headers\.map\(csvCell\)/);
});

test("registers.ts accurately documents ORTHO-003/004 demo sign-off write-back via POST /api/signoff", () => {
  const src = fs.readFileSync(path.resolve("src/data/registers.ts"), "utf8");
  assert.match(src, /SOAP_Reports A:V/);
  assert.match(src, /POST \/api\/signoff/);
  assert.doesNotMatch(src, /does NOT write to Google Sheets/);
});

test("server/sheets.ts widens read ranges safely and preserves extra Email_Subscriptions columns", () => {
  const src = fs.readFileSync(path.resolve("server/sheets.ts"), "utf8");
  assert.match(src, /casesRange = `'\$\{CASES_TAB\.replace\(\/\x27\/g, "''"\)\}'!A1:Z`/);
  assert.match(src, /readRange = `'\$\{safeTab\}'!A:Z`/);
  assert.match(src, /EMAIL_SUBSCRIPTIONS_RANGE = `'\$\{EMAIL_SUBSCRIPTIONS_TAB\}'!A:Z`/);
  assert.match(src, /export function buildSubscriptionRowValues/);
  assert.doesNotMatch(src, /return out\.slice\(0, 7\);/);
  assert.match(src, /columnIndexToA1\(rowValues\.length - 1\)/);
  assert.ok((src.match(/'SOAP_Reports'!A:V/g) ?? []).length >= 2, "SOAP_Reports!A:V range must remain intact");
});

test("serverless mutation handlers enforce rate limits and return 429", () => {
  const handlers = [
    "api/cases.ts",
    "api/signoff.ts",
    "api/subscriptions.ts",
    "api/subscriptions/unsubscribe.ts",
  ];
  for (const rel of handlers) {
    const src = fs.readFileSync(path.resolve(rel), "utf8");
    assert.match(src, /createRateLimiter/, `${rel} must import/use createRateLimiter`);
    assert.match(src, /extractClientIp/, `${rel} must import/use extractClientIp`);
    assert.match(src, /status\(429\)/, `${rel} must return 429 when rate limited`);
  }
});
