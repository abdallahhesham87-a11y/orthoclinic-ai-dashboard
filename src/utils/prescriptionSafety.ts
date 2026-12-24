import type { PrescriptionRecord } from '../types/clinic';

/**
 * Replaces ALL patient-identifying and clinical-context fields strictly from
 * the incoming patient record so stale allergies, diagnoses, names, or
 * approval state never carry over from a previously loaded patient.
 */
export function applyPatientSelectionToRx(
  prev: PrescriptionRecord,
  incoming: Partial<PrescriptionRecord>,
  nowIso: string = new Date().toISOString()
): PrescriptionRecord {
  return {
    ...prev,
    patientId: typeof incoming.patientId === 'string' ? incoming.patientId : '',
    patientNameEn: typeof incoming.patientNameEn === 'string' ? incoming.patientNameEn : '',
    patientNameAr: typeof incoming.patientNameAr === 'string' ? incoming.patientNameAr : '',
    patientAge: typeof incoming.patientAge === 'string' ? incoming.patientAge : '',
    patientSex: typeof incoming.patientSex === 'string' ? incoming.patientSex : '',
    patientWeight: typeof incoming.patientWeight === 'string' ? incoming.patientWeight : '',
    allergies: typeof incoming.allergies === 'string' ? incoming.allergies : '',
    diagnosis: typeof incoming.diagnosis === 'string' ? incoming.diagnosis : '',
    status: 'draft',
    approvedBy: undefined,
    approvedAt: undefined,
    updatedAt: nowIso,
  };
}
