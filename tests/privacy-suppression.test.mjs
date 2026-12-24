import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sheetsPath = path.resolve("server/sheets.ts");
const privacyPath = path.resolve("src/utils/privacy.ts");
const overviewPath = path.resolve("src/components/OverviewView.tsx");
const analyticsPath = path.resolve("src/components/AnalyticsView.tsx");

test("server/sheets.ts does not derive Anatomical_Region from free-text Main Complaint", () => {
  const src = fs.readFileSync(sheetsPath, "utf8");
  assert.doesNotMatch(src, /function\s+classifyAnatomicalRegion/);
  assert.doesNotMatch(src, /classifyAnatomicalRegion\s*\(/);
  assert.match(src, /Anatomical_Region:\s*String\(r\.Anatomical_Region\s*\?\?\s*''\)\.trim\(\)/);
});

test("server/sheets.ts keeps SOAP_Reports range covering referral columns A:V", () => {
  const src = fs.readFileSync(sheetsPath, "utf8");
  const matches = src.match(/'?SOAP_Reports'?!A:V/g) ?? [];
  assert.ok(matches.length >= 2, `Expected >=2 SOAP_Reports!A:V ranges, got ${matches.length}`);
});

test("shared privacy utility enforces MIN_GROUP_SIZE = 3 and Suppressed (<3)", () => {
  const src = fs.readFileSync(privacyPath, "utf8");
  assert.match(src, /export const MIN_GROUP_SIZE = 3;/);
  assert.match(src, /export const SUPPRESSED_LABEL = 'Suppressed \(<3\)';/);
  assert.match(src, /export function hasSmallNonZeroGroup/);
  assert.match(src, /export function hasStructuredField/);
});

test("OverviewView and AnalyticsView apply shared <3 suppression and unavailable metric labeling", () => {
  const overview = fs.readFileSync(overviewPath, "utf8");
  const analytics = fs.readFileSync(analyticsPath, "utf8");
  assert.match(overview, /from '\.\.\/utils\/privacy'/);
  assert.match(overview, /suppressSmallNamedCounts/);
  assert.match(overview, /suppressSmallPieSlices/);
  assert.match(overview, /UNAVAILABLE_KPI_METRICS/);
  assert.match(analytics, /from '\.\.\/utils\/privacy'/);
  assert.match(analytics, /suppressSmallNamedCounts/);
  assert.match(analytics, /hasSmallNonZeroGroup/);
  assert.match(analytics, /UNAVAILABLE_KPI_METRICS/);
});
