import type { ClinicRole } from '../types/clinic';
import type { DashboardView } from '../types/ortho';

export const ALLOWED_VIEWS_BY_ROLE: Record<ClinicRole, DashboardView[]> = {
  physician: [
    'overview',
    'patients',
    'consultation',
    'prescriptions',
    'favourites',
    'reports',
    'intake',
    'scheduling',
    'followups',
    'guidelines',
    'prompts',
    'analytics',
    'library',
    'staff',
    'settings',
  ],
  receptionist: [
    'overview',
    'patients',
    'intake',
    'scheduling',
    'followups',
    'staff',
    'settings',
  ],
  admin: [
    'overview',
    'patients',
    'favourites',
    'intake',
    'scheduling',
    'followups',
    'analytics',
    'library',
    'staff',
    'settings',
  ],
};

export function canAccessView(role: ClinicRole, view: DashboardView): boolean {
  return ALLOWED_VIEWS_BY_ROLE[role].includes(view);
}

/** Strict rule: ONLY the physician role may view patient names. */
export function canViewPatientName(role: ClinicRole): boolean {
  return role === 'physician';
}

export function canDocumentClinical(role: ClinicRole): boolean {
  return role === 'physician';
}

export function canPrescribe(role: ClinicRole): boolean {
  return role === 'physician';
}

export function canManageMedications(role: ClinicRole): boolean {
  return role === 'physician' || role === 'admin';
}

export function canViewRevenue(role: ClinicRole): boolean {
  return role === 'physician' || role === 'admin';
}

export function canManageStaff(role: ClinicRole): boolean {
  return role === 'admin';
}

export function maskPatientName(
  name: string | undefined | null,
  patientId: string | undefined | null,
  role: ClinicRole,
  isAr = false
): string {
  const safeId = (patientId || '').trim();
  if (canViewPatientName(role)) {
    return (name || '').trim() || safeId || (isAr ? 'مريض' : 'Patient');
  }
  return safeId
    ? isAr
      ? `اسم محمي (${safeId})`
      : `Protected (${safeId})`
    : isAr
      ? 'اسم محمي (لطبيب فقط)'
      : 'Protected (Physician only)';
}

export function getRequiredRoleLabel(view: DashboardView, isAr = false): string {
  const physicianOnly: DashboardView[] = ['consultation', 'prescriptions', 'reports', 'guidelines', 'prompts'];
  if (physicianOnly.includes(view)) {
    return isAr ? 'الطبيب (Physician) فقط' : 'Physician only';
  }
  return isAr ? 'الطبيب أو مدير العيادة' : 'Physician or Clinic Admin';
}

export function getRoleLabel(role: ClinicRole, isAr = false): string {
  if (role === 'physician') return isAr ? 'طبيب' : 'Physician';
  if (role === 'receptionist') return isAr ? 'استقبال' : 'Receptionist';
  return isAr ? 'مدير العيادة' : 'Clinic Admin';
}

/** Redact likely names in local audit log strings when viewed by non-physicians. */
export function redactAuditDetail(detail: string, entity: string, role: ClinicRole): string {
  if (canViewPatientName(role)) return detail;
  if (entity === 'Patients' || entity === 'Prescriptions') {
    const parts = detail.split('·');
    if (parts.length >= 2) {
      return `${parts[0].trim()} · [Name protected — Physician only]`;
    }
  }
  return detail;
}
