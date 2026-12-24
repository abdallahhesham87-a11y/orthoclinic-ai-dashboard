import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("PrescriptionsView resets patient context and approval via applyPatientSelectionToRx", () => {
  const rxSrc = fs.readFileSync(path.resolve("src/components/PrescriptionsView.tsx"), "utf8");
  assert.match(rxSrc, /applyPatientSelectionToRx/);
  assert.doesNotMatch(rxSrc, /allergies:\s*allergies\s*\|\|\s*prev\.allergies/);
  assert.doesNotMatch(rxSrc, /diagnosis:\s*diagnosis\s*\|\|\s*prev\.diagnosis/);

  const helperSrc = fs.readFileSync(path.resolve("src/utils/prescriptionSafety.ts"), "utf8");
  for (const field of [
    "patientId",
    "patientNameEn",
    "patientNameAr",
    "patientAge",
    "patientSex",
    "patientWeight",
    "allergies",
    "diagnosis",
    "approvedBy: undefined",
    "approvedAt: undefined",
    "status: 'draft'",
  ]) {
    assert.ok(helperSrc.includes(field), `Expected ${field} reset in prescriptionSafety.ts`);
  }
});

test("LocalPatientsPanel and ClinicContext prevent ID collisions and silent overwrites", () => {
  const panelSrc = fs.readFileSync(path.resolve("src/components/LocalPatientsPanel.tsx"), "utf8");
  assert.match(panelSrc, /generateLocalPatientId/);
  assert.match(panelSrc, /validateLocalPatientId/);
  assert.match(panelSrc, /saveLocalPatient\(record,\s*\{\s*isNew:\s*isNewDraft\s*\}\)/);
  assert.doesNotMatch(panelSrc, /PT-EG-\$\{suffix\}/);

  const ctxSrc = fs.readFileSync(path.resolve("src/context/ClinicContext.tsx"), "utf8");
  assert.match(ctxSrc, /hasLocalPatientIdConflict/);
  assert.match(ctxSrc, /if \(options\?\.isNew && conflict\)/);
});

test("red-flag detection is centralized in src/utils/privacy.ts without free-text regex fallbacks", () => {
  const files = [
    "server/gemini.ts",
    "src/components/AnalyticsView.tsx",
    "src/components/OverviewView.tsx",
    "src/components/Phase1LibraryView.tsx",
    "src/components/PatientsView.tsx",
    "src/App.tsx",
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.resolve(rel), "utf8");
    assert.match(src, /utils\/privacy/, `Expected ${rel} to import from utils/privacy`);
    assert.doesNotMatch(
      src,
      /cauda equina\|compartment\|absent distal pulse/i,
      `Free-text red-flag regex fallback must not remain in ${rel}`
    );
  }
  const sheetsSrc = fs.readFileSync(path.resolve("server/sheets.ts"), "utf8");
  assert.match(sheetsSrc, /import \{ isExplicitRedFlagStatus \} from '\.\.\/src\/utils\/privacy\.ts'/);
  assert.match(sheetsSrc, /export \{ isExplicitRedFlagStatus \};/);
});
