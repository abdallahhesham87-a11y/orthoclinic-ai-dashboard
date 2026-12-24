import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("PatientsView uses shared multi-source registry, surfaces duplicates, and syncs navigation props", () => {
  const src = fs.readFileSync(path.resolve("src/components/PatientsView.tsx"), "utf8");
  assert.match(src, /buildUnifiedPatientRegistry/);
  assert.match(src, /Linked Cases DB Rows/);
  assert.match(src, /Linked Doctor Form Rows/);
  assert.match(src, /Duplicate \/ conflicting IDs detected across sources/);
  assert.match(src, /if \(initialPatientId\)/);
  assert.match(src, /if \(initialLocalPatientId\)/);
  assert.match(src, /apiUnavailable/);
  assert.match(src, /0 overlapping IDs between Cases DB & Doctor Form/);
});

test("LocalPatientsPanel syncs initialSelectedId from global search", () => {
  const src = fs.readFileSync(path.resolve("src/components/LocalPatientsPanel.tsx"), "utf8");
  assert.match(src, /initialSelectedId\?: string;/);
  assert.match(src, /useEffect\(\(\) => \{\s*if \(initialSelectedId\) \{\s*setSelectedId\(initialSelectedId\);/);
});

test("OverviewView aligns active unique patient counts with PatientsView via buildUnifiedPatientRegistry", () => {
  const src = fs.readFileSync(path.resolve("src/components/OverviewView.tsx"), "utf8");
  assert.match(src, /buildUnifiedPatientRegistry\(patients, doctors, reports\)/);
  assert.match(src, /const activePatientIds = registryCounts\.totalUnique;/);
});

test("AppShell and App wire patient deep links, full red-flag notifications, duplicate SOAP alerts, and offline local views", () => {
  const shellSrc = fs.readFileSync(path.resolve("src/components/AppShell.tsx"), "utf8");
  assert.match(shellSrc, /patientId\?: string;/);
  assert.match(shellSrc, /localPatientId\?: string;/);
  assert.match(shellSrc, /onSelectNotification\?: \(notif: AppNotification\) => void;/);

  const appSrc = fs.readFileSync(path.resolve("src/App.tsx"), "utf8");
  assert.doesNotMatch(appSrc, /\.filter\(isExplicitRedFlagRow\)\s*\.slice\(0,\s*5\)/);
  assert.match(appSrc, /Duplicate SOAP reports for/);
  assert.match(appSrc, /localPatientId: p\.id/);
  assert.match(appSrc, /onSelectNotification=\{handleSelectNotification\}/);
  assert.match(appSrc, /view === 'patients' && \(clinicData \|\| error\)/);
  assert.match(appSrc, /view === 'scheduling' && \(clinicData \|\| error\)/);
  assert.match(appSrc, /view === 'followups' && \(clinicData \|\| error\)/);
  assert.match(appSrc, /apiUnavailable=\{Boolean\(error\)\}/);
});
