import { AnatomicalRegion } from '../types/ortho';

export const DEMO_ELIGIBLE_REGEX = /^ORTHO-00[34]$/;

export const clean = (value: unknown, fallback = 'Not documented'): string => {
  const s = String(value ?? '').trim();
  return s || fallback;
};

/**
 * Exact readable() sanitizer preserved from OrthoClinic AI Zapier source.
 */
export const readable = (value: unknown, fallback = 'Not documented'): string => {
  const raw = clean(value, fallback);
  if (raw === fallback) return fallback;
  return raw
    .replace(/(?:patient_intake_json|doctor_assessment_json)\.?/gi, '')
    .replace(/\b[a-z]+_[a-z0-9_]+\b/g, (m) => m.replace(/_/g, ' '))
    .replace(/AI-GENERATED DRAFT\s*[—-]\s*PENDING DOCTOR REVIEW\.?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();
};

export const excerpt = (value: unknown, max = 230): string => {
  const s = readable(value);
  return s.length > max ? s.slice(0, max).replace(/\s+\S*$/, '') + '…' : s;
};

/**
 * Exact tone() status pill styling preserved from OrthoClinic AI Zapier source.
 */
export const tone = (value: unknown): string => {
  const v = String(value ?? '').toLowerCase();
  if (v.includes('flagged') || v.includes('urgent')) {
    return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200';
  }
  if (v.includes('indeterminate') || v.includes('pending')) {
    return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200';
  }
  if (v.includes('signed') || v.includes('reviewed')) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200';
  }
  return 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
};

/**
 * Exact anatomical region mapper preserved from ortho_cases_45 ingestion logic.
 */
export function classifyAnatomicalRegion(complaintRaw: string): AnatomicalRegion {
  const complaint = String(complaintRaw ?? '').toLowerCase();
  if (/knee/.test(complaint)) return 'Knee';
  if (/hip/.test(complaint)) return 'Hip';
  if (/shoulder/.test(complaint)) return 'Shoulder';
  if (/elbow/.test(complaint)) return 'Elbow';
  if (/wrist|forearm|finger|hand|thumb/.test(complaint)) return 'Hand / wrist';
  if (/ankle|foot|achilles|calf/.test(complaint)) return 'Lower leg / ankle';
  if (/neck/.test(complaint)) return 'Neck';
  if (/back|sciatica|saddle/.test(complaint)) return 'Back / spine';
  if (/leg/.test(complaint)) return 'Leg';
  return 'Other';
}

export function isDemoEligibleCase(caseId: unknown): boolean {
  return DEMO_ELIGIBLE_REGEX.test(String(caseId ?? '').trim());
}

export function isReviewedStatus(reviewStatus: unknown): boolean {
  const v = String(reviewStatus ?? '').toLowerCase();
  return v.includes('reviewed') || v.includes('signed');
}

export function isDemoReviewedStatus(reviewStatus: unknown): boolean {
  return String(reviewStatus ?? '').toLowerCase().includes('demo reviewed');
}

export function getShortReviewBadge(reviewStatus: unknown): string {
  const v = clean(reviewStatus, 'Pending').toLowerCase();
  if (v.includes('demo reviewed')) return 'Demo reviewed';
  if (v.includes('signed')) return 'Reviewed';
  return 'Draft';
}

export function filterVisibleSoapReports<T extends Record<string, any>>(rows: T[]): T[] {
  return rows.filter((r) => !String(r.Report_ID ?? '').startsWith('TEST-'));
}
