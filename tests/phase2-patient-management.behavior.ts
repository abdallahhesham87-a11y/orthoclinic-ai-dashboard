import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUnifiedPatientRegistry } from '../src/utils/patientRegistry.ts';

test('buildUnifiedPatientRegistry normalizes IDs across all 3 sources and keeps duplicate rows visible', () => {
  const patients = [
    { _row: 2, 'Patient ID': 'P001', Diagnosis: 'Osteoarthritis', 'Red Flag Status': 'No' },
    { _row: 3, 'Patient ID': ' p001 ', Diagnosis: 'Osteoarthritis follow-up', 'Red Flag Status': 'Yes' },
    { _row: 4, 'Patient ID': 'P002', Diagnosis: 'Fractures', 'Red Flag Status': 'No', 'Red Flag Details': 'urgent cauda equina text only' },
  ];
  const doctors = [
    { _row: 2, Case_ID: 'ORTHO-003', 'Primary working diagnosis': 'Carpal Tunnel Syndrome', 'Are there red flags requiring escalation?': 'No red flags identified' },
    { _row: 3, Case_ID: 'ORTHO-004', 'Primary working diagnosis': 'Tendinopathy', 'Are there red flags requiring escalation?': 'No' },
    { _row: 4, Case_ID: 'ortho-004', 'Primary working diagnosis': 'Tendinopathy re-check', 'Are there red flags requiring escalation?': 'Yes' },
  ];
  const reports = [
    { _row: 2, Report_ID: 'SOAP-ORTHO-003-5', Case_ID: 'ORTHO-003', Red_Flag_Status: 'NO RED FLAG DOCUMENTED' },
    { _row: 3, Report_ID: 'SOAP-ORTHO-004-6', Case_ID: 'ORTHO-004', Red_Flag_Status: 'NO RED FLAG DOCUMENTED' },
    { _row: 4, Report_ID: 'SOAP-ORTHO-004-7', Case_ID: 'ORTHO-004', Red_Flag_Status: 'NO RED FLAG DOCUMENTED' },
  ];

  const reg = buildUnifiedPatientRegistry(patients, doctors, reports);

  // Counts: P001 (merged 2 rows), P002, ORTHO-003, ORTHO-004 (merged 2 doctor + 2 SOAP)
  assert.equal(reg.counts.totalUnique, 4);
  assert.equal(reg.counts.casesRows, 3);
  assert.equal(reg.counts.casesUnique, 2);
  assert.equal(reg.counts.doctorsRows, 3);
  assert.equal(reg.counts.doctorsUnique, 2);
  assert.equal(reg.counts.reportsRows, 3);
  assert.equal(reg.counts.reportsUniqueCases, 2);
  assert.equal(reg.counts.casesOnly, 2);
  assert.equal(reg.counts.doctorsOnly, 0);
  assert.equal(reg.counts.reportsOnly, 0);
  assert.equal(reg.counts.overlapCount, 2);

  // Duplicates detected across all 3 sources
  assert.equal(reg.duplicates.cases.length, 1);
  assert.equal(reg.duplicates.cases[0].displayId, 'P001');
  assert.equal(reg.duplicates.cases[0].count, 2);
  assert.equal(reg.duplicates.cases[0].hasCasingMismatch, true);
  assert.deepEqual(reg.duplicates.cases[0].rowNumbers, [2, 3]);

  assert.equal(reg.duplicates.doctors.length, 1);
  assert.equal(reg.duplicates.doctors[0].normalizedId, 'ortho-004');
  assert.equal(reg.duplicates.doctors[0].count, 2);
  assert.equal(reg.duplicates.doctors[0].hasCasingMismatch, true);

  assert.equal(reg.duplicates.reports.length, 1);
  assert.equal(reg.duplicates.reports[0].displayId, 'ORTHO-004');
  assert.deepEqual(reg.duplicates.reports[0].reportIds, ['SOAP-ORTHO-004-6', 'SOAP-ORTHO-004-7']);

  // No duplicate rows silently dropped
  const p001 = reg.unified.find((e) => e.normalizedId === 'p001')!;
  assert.equal(p001.linkedCaseRows.length, 2);
  assert.equal(p001.redFlag, true); // Escalated by explicit Yes on row 3
  assert.equal(p001.hasDuplicateRecord, true);

  // Free-text narrative must NOT trigger red flag on P002
  const p002 = reg.unified.find((e) => e.normalizedId === 'p002')!;
  assert.equal(p002.redFlag, false);

  // ORTHO-004 preserves both doctor rows and both SOAP reports
  const ortho4 = reg.unified.find((e) => e.normalizedId === 'ortho-004')!;
  assert.equal(ortho4.linkedDoctorRows.length, 2);
  assert.equal(ortho4.linkedReports.length, 2);
  assert.equal(ortho4.redFlag, true);
  assert.equal(ortho4.hasDuplicateRecord, true);
  assert.ok(ortho4.duplicateReasons.some((r) => r.includes('SOAP-ORTHO-004-6')));
  assert.ok(ortho4.duplicateReasons.some((r) => r.includes('SOAP-ORTHO-004-7')));
});
