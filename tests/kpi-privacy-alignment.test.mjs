import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const privacySrc = fs.readFileSync(path.resolve("src/utils/privacy.ts"), "utf8");
const overviewSrc = fs.readFileSync(path.resolve("src/components/OverviewView.tsx"), "utf8");
const analyticsSrc = fs.readFileSync(path.resolve("src/components/AnalyticsView.tsx"), "utf8");
const reportsSrc = fs.readFileSync(path.resolve("src/components/ReportsView.tsx"), "utf8");
const geminiSrc = fs.readFileSync(path.resolve("server/gemini.ts"), "utf8");
const formattersSrc = fs.readFileSync(path.resolve("src/utils/formatters.ts"), "utf8");

test("shared age bands match KPI_Definitions row 6 (18–29, 30–44, 45–59, 60+) across dashboard and AI", () => {
  for (const band of ["'18–29'", "'30–44'", "'45–59'", "'60+'"]) {
    assert.ok(privacySrc.includes(band), `Expected ${band} in src/utils/privacy.ts`);
  }
  assert.doesNotMatch(privacySrc, /'30–39'|'40–49'|'50–59'|'60–69'|'70\+'/);
  assert.match(overviewSrc, /AGE_GROUP_ORDER/);
  assert.match(overviewSrc, /getAgeGroup/);
  assert.doesNotMatch(overviewSrc, /'30–39'|'40–49'|'50–59'|'60–69'|'70\+'/);
  assert.match(geminiSrc, /import\s*\{[^}]*getAgeGroup[^}]*\}\s*from\s*'\.\.\/src\/utils\/privacy\.ts'/);
  assert.doesNotMatch(geminiSrc, /'30–39'|'40–49'|'50–59'|'60–69'|'70\+'/);
});

test("printable SOAP report includes Referral_Status, Referral_Draft, and Referral_QA with review warning", () => {
  const printStart = reportsSrc.indexOf("getBodyHtml={() =>");
  const printEnd = reportsSrc.indexOf("className=\"inline-flex items-center gap-1.5 rounded-xl bg-slate-900", printStart);
  assert.ok(printStart > 0 && printEnd > printStart, "Could not locate ReportsView print template");
  const printHtml = reportsSrc.slice(printStart, printEnd);
  assert.match(printHtml, /Referral Draft — Not Sent/);
  assert.match(printHtml, /Clinician Review Required/);
  assert.match(printHtml, /selected\.Referral_Status/);
  assert.match(printHtml, /selected\.Referral_Draft/);
  assert.match(printHtml, /selected\.Referral_QA/);
});

test("server/gemini.ts represents months < 3 explicitly as Suppressed (<3) without numeric count leakage", () => {
  assert.match(geminiSrc, /const hasSuppressedMonths = Object\.values\(monthCounts\)\.some\(\(n\) => n > 0 && n < MIN_GROUP_SIZE\);/);
  assert.match(geminiSrc, /\[SUPPRESSED_LABEL,\s*SUPPRESSED_LABEL\]/);
  assert.match(geminiSrc, /monthly buckets with fewer than 3 cases are represented as Suppressed \(<3\) without exposing counts/);
});

test("row-level Red Flag QA table and CSV export carry explicit synthetic-only labels", () => {
  assert.match(overviewSrc, /Red Flag Cases — Synthetic Demo QA/);
  assert.match(overviewSrc, /Synthetic Only · Not Real Patients/);
  assert.match(overviewSrc, /excluded from aggregate AI snapshots/);
  assert.match(analyticsSrc, /orthoclinic-synthetic-demo-cases\.csv/);
  assert.match(analyticsSrc, /Synthetic Only/);
  assert.match(analyticsSrc, /not real patient data/);
});

test("unused classifyAnatomicalRegion dead export is removed from src/utils/formatters.ts", () => {
  assert.doesNotMatch(formattersSrc, /classifyAnatomicalRegion/);
  assert.doesNotMatch(formattersSrc, /AnatomicalRegion/);
});
