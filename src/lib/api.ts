export type SheetRow = Record<string, any> & { _row: number };

export interface DashboardData {
  patients: SheetRow[];
  doctors: SheetRow[];
  reports: SheetRow[];
  kpis: SheetRow[];
  projectTables: Record<string, SheetRow[]>;
  syncedAt: string;
  casesWarning?: string;
}

export interface SheetMeta {
  mainSheetId: string;
  casesSheetId: string;
  casesTab: string;
  gids: Record<string, number>;
}

export interface HealthStatus {
  ok: boolean;
  sheetsReachable: boolean;
  geminiConfigured: boolean;
  serviceAccountConfigured: boolean;
  casesTab: string;
}

export interface ClinicalConsultInput {
  presentingComplaint: string;
  historyOfPresentIllness?: string;
  duration?: string;
  painCharacteristics?: string;
  medicalHistory?: string;
  physicalExam?: string;
  investigations?: string;
  previousTreatments?: string;
  redFlagSymptoms?: string;
  language?: 'en' | 'ar';
}

export interface ClinicalConsultOutput {
  clinicalSummary: string;
  differentials: Array<{ condition: string; rationale: string; status: string }>;
  supportingFeatures: string[];
  contradictingOrAbsentFeatures: string[];
  medicationSafetyChecks: string[];
  missingInformation: string[];
  examRecommendations: string[];
  investigationsToConsider: string[];
  redFlags: string[];
  guidelineReferences: string[];
  suggestedNextSteps: string[];
  suppliedSummary: string;
  inferenceNote: string;
  verifiedEvidenceNote: string;
  safetyNotice: string;
  inputInsufficient: boolean;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch('/api/health');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || `Server returned ${res.status}.`);
  }
  return body as HealthStatus;
}

export async function fetchDashboardData(refresh = false): Promise<DashboardData> {
  const res = await fetch(refresh ? '/api/data?refresh=1' : '/api/data');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || `Server returned ${res.status}.`);
  }
  return body as DashboardData;
}

export async function fetchSheetMeta(refresh = false): Promise<SheetMeta> {
  const res = await fetch(refresh ? '/api/meta?refresh=1' : '/api/meta');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || `Server returned ${res.status}.`);
  }
  return body as SheetMeta;
}

export async function postConsult(
  question: string
): Promise<{ answer: string; limitations: string }> {
  const res = await fetch('/api/consult', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || 'The AI consultation could not be completed.');
  }
  return {
    answer: String(body?.answer ?? 'No answer was returned.'),
    limitations: String(
      body?.limitations ?? 'AI-generated aggregate summary; verify against the source spreadsheet.'
    ),
  };
}

export async function postClinicalConsult(
  input: ClinicalConsultInput
): Promise<ClinicalConsultOutput> {
  const res = await fetch('/api/clinical-consult', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || 'The structured clinical consultation could not be completed.');
  }
  return body as ClinicalConsultOutput;
}

export async function postSignoff(params: {
  reportId: string;
  reviewer: string;
  attested: boolean;
}): Promise<{ ok: true; timestamp: string }> {
  const res = await fetch('/api/signoff', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || 'Sign-off could not be saved.');
  }
  return body as { ok: true; timestamp: string };
}
