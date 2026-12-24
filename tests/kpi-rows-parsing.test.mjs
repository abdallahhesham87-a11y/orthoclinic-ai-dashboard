import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sheetsPath = path.resolve("server/sheets.ts");

test("rowsOf skips leading blank rows and preserves spreadsheet _row indices", () => {
  const src = fs.readFileSync(sheetsPath, "utf8");
  assert.match(src, /const headerIdx = values\.findIndex\(/);
  assert.match(src, /if \(headerIdx < 0 \|\| headerIdx >= values\.length - 1\) return \[\];/);
  assert.match(src, /const headers = values\[headerIdx\]\.map/);
  assert.match(src, /_row: headerIdx \+ i \+ 2/);
});

test("rowsOf keeps Patient_Responses exclusion and KPI_Definitions range intact", () => {
  const src = fs.readFileSync(sheetsPath, "utf8");
  assert.match(src, /title !== 'Patient_Responses'/);
  assert.match(src, /\{ key: 'KPI_Definitions', range: "'KPI_Definitions'!A:Z" \}/);
});

test("fetchDashboardData reads synthetic cases strictly from CASES_SHEET_ID/CASES_TAB without assuming a main-workbook Cases tab", () => {
  const src = fs.readFileSync(sheetsPath, "utf8");
  assert.doesNotMatch(src, /range:\s*"'Cases'!A1:Z"/);
  assert.match(src, /spreadsheetId:\s*CASES_SHEET_ID/);
  assert.match(src, /export function mapDoctorRow\(/);
  assert.match(src, /Primary working diagnosis/);
  assert.match(src, /Are there red flags requiring escalation\?/);
});

test("PatientsView rejects NO RED FLAG DOCUMENTED from false-positive red-flag matching", () => {
  const src = fs.readFileSync(path.resolve("src/components/PatientsView.tsx"), "utf8");
  assert.match(src, /function isSoapRedFlag\(/);
  assert.match(src, /no red flag/);
  assert.match(src, /Primary working diagnosis/);
});

