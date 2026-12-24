import test from 'node:test';
import assert from 'node:assert/strict';
import type { PrescriptionRecord } from '../src/types/clinic.ts';
import { applyPatientSelectionToRx } from '../src/utils/prescriptionSafety.ts';
import {
  generateLocalPatientId,
  hasLocalPatientIdConflict,
  validateLocalPatientId,
} from '../src/utils/localPatientSafety.ts';
import {
  isExplicitRedFlagRow,
  isExplicitRedFlagStatus,
  isExplicitSoapRedFlagStatus,
} from '../src/utils/privacy.ts';

function makeApprovedPatientARx(): PrescriptionRecord {
  return {
    id: 'RX-20261224-ABCD',
    date: '2026-12-24',
    patientId: 'EG-DEMO-102',
    patientNameEn: 'Nadia S. (Synthetic Demo)',
    patientNameAr: 'نادية س. (حالة تجريبية)',
    patientAge: '38',
    patientSex: 'Female',
    patientWeight: '65 kg',
    allergies: 'Penicillin (reported rash — verify)',
    diagnosis: 'Acute lumbar strain',
    language: 'en',
    items: [],
    generalInstructions: '',
    lifestyleAdvice: '',
    investigations: '',
    followUpDate: '',
    warningSigns: '',
    status: 'approved',
    approvedBy: 'Dr. Demo',
    approvedAt: '2026-12-24T10:00:00Z',
    updatedAt: '2026-12-24T10:00:00Z',
  };
}

test('switching from allergic approved patient to Sheets case without Allergies clears stale fields', () => {
  const prev = makeApprovedPatientARx();
  const next = applyPatientSelectionToRx(
    prev,
    {
      patientId: 'P001',
      patientNameEn: 'P001',
      patientNameAr: '',
      patientAge: '52',
      patientSex: 'Male',
      allergies: '',
      diagnosis: 'Osteoarthritis',
    },
    '2026-12-24T12:00:00Z'
  );

  assert.equal(next.patientId, 'P001');
  assert.equal(next.patientNameEn, 'P001');
  assert.equal(next.patientNameAr, '');
  assert.equal(next.patientAge, '52');
  assert.equal(next.patientSex, 'Male');
  assert.equal(next.patientWeight, '');
  assert.equal(next.allergies, '');
  assert.equal(next.diagnosis, 'Osteoarthritis');
  assert.equal(next.status, 'draft');
  assert.equal(next.approvedBy, undefined);
  assert.equal(next.approvedAt, undefined);
  assert.equal(next.updatedAt, '2026-12-24T12:00:00Z');
});

test('switching to partial handoff or Doctor Form record never carries over prior name, allergy, diagnosis, or approval', () => {
  const prev = makeApprovedPatientARx();
  const next = applyPatientSelectionToRx(prev, {
    patientId: 'ORTHO-003',
    patientNameEn: 'ORTHO-003',
  });

  assert.equal(next.patientId, 'ORTHO-003');
  assert.equal(next.patientNameEn, 'ORTHO-003');
  assert.equal(next.patientNameAr, '');
  assert.equal(next.patientAge, '');
  assert.equal(next.patientSex, '');
  assert.equal(next.patientWeight, '');
  assert.equal(next.allergies, '');
  assert.equal(next.diagnosis, '');
  assert.equal(next.status, 'draft');
  assert.equal(next.approvedBy, undefined);
  assert.equal(next.approvedAt, undefined);
});

test('generateLocalPatientId produces collision-safe IDs', () => {
  const existing = new Set<string>(['EG-DEMO-101', 'EG-DEMO-102']);
  const generated = new Set<string>();
  const now = new Date('2026-12-24T12:00:00Z');
  for (let i = 0; i < 200; i += 1) {
    const id = generateLocalPatientId([...existing, ...generated], now);
    assert.match(id, /^PT-EG-20261224-[0-9A-F]{4}/);
    assert.equal(generated.has(id), false, `Collision generated: ${id}`);
    generated.add(id);
  }
});

test('validateLocalPatientId blocks duplicate creation (case-insensitive & trimmed) and empty IDs', () => {
  const existing = [{ id: 'EG-DEMO-101' }, { id: 'PT-EG-20261224-ABCD' }];

  assert.deepEqual(validateLocalPatientId(existing, '   ', true), { ok: false, reason: 'empty' });
  assert.deepEqual(validateLocalPatientId(existing, 'eg-demo-101', true), { ok: false, reason: 'duplicate' });
  assert.deepEqual(validateLocalPatientId(existing, '  PT-EG-20261224-abcd  ', true), { ok: false, reason: 'duplicate' });
  assert.deepEqual(validateLocalPatientId(existing, '  PT-EG-UNIQUE  ', true), { ok: true, id: 'PT-EG-UNIQUE' });

  // Edit mode allows keeping own ID, blocks colliding with another patient's ID
  assert.equal(hasLocalPatientIdConflict(existing, 'EG-DEMO-101', 'EG-DEMO-101'), false);
  assert.equal(hasLocalPatientIdConflict(existing, 'pt-eg-20261224-abcd', 'EG-DEMO-101'), true);
});

test('isExplicitRedFlagStatus and isExplicitRedFlagRow enforce explicit status only', () => {
  assert.equal(isExplicitRedFlagStatus('Yes'), true);
  assert.equal(isExplicitRedFlagStatus('  URGENT '), true);
  assert.equal(isExplicitRedFlagStatus('FLAGGED'), true);
  assert.equal(isExplicitRedFlagStatus('true'), true);
  assert.equal(isExplicitRedFlagStatus('No'), false);
  assert.equal(isExplicitRedFlagStatus('No red flags identified in this synthetic clinician assessment'), false);
  assert.equal(isExplicitRedFlagStatus(''), false);

  // Live-shaped cases
  assert.equal(isExplicitRedFlagRow({ 'Red Flag Status': 'Yes', 'Red Flag Details': '' }), true);
  assert.equal(
    isExplicitRedFlagRow({
      'Red Flag Status': 'No',
      'Red Flag Details': 'Urgent cauda equina mentioned in free text only',
    }),
    false
  );
  // Missing structured status must NEVER infer from free-text details
  assert.equal(
    isExplicitRedFlagRow({
      'Red Flag Status': '',
      'Red Flag Details': 'cauda equina syndrome compartment open fracture urgent',
    }),
    false
  );
  // Live-shaped Doctor_Responses
  assert.equal(
    isExplicitRedFlagRow({
      'Are there red flags requiring escalation?': 'Yes',
    }),
    true
  );
  assert.equal(
    isExplicitRedFlagRow({
      'Are there red flags requiring escalation?':
        'No red flags identified in this synthetic clinician assessment',
    }),
    false
  );
});

test('isExplicitSoapRedFlagStatus rejects NO RED FLAG DOCUMENTED and INDETERMINATE', () => {
  assert.equal(
    isExplicitSoapRedFlagStatus(
      'NO RED FLAG DOCUMENTED. Explanation: Explicit complete documentation supports no red flags identified.'
    ),
    false
  );
  assert.equal(
    isExplicitSoapRedFlagStatus(
      'NO RED FLAG DOCUMENTED — Explicit, complete documentation across all required source fields.'
    ),
    false
  );
  assert.equal(isExplicitSoapRedFlagStatus('INDETERMINATE — missing exam'), false);
  assert.equal(isExplicitSoapRedFlagStatus('FLAGGED — urgent review required'), true);
  assert.equal(isExplicitSoapRedFlagStatus('URGENT — suspected septic joint'), true);
  assert.equal(isExplicitSoapRedFlagStatus('Yes'), true);
  assert.equal(isExplicitSoapRedFlagStatus(''), false);
});
