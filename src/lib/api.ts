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
  redFlagWebhookConfigured?: boolean;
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
  const contentType = res.headers.get('content-type') || '';
  const body = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : null;
  if (!res.ok) {
    throw new Error(
      (body && typeof body === 'object' && 'error' in body && String((body as { error?: unknown }).error)) ||
        `Server returned ${res.status}.`
    );
  }
  if (!body || typeof body !== 'object') {
    throw new Error('Server returned an unexpected non-JSON response for /api/data.');
  }
  const raw = body as Partial<DashboardData>;
  const hasAnyExpectedArray =
    Array.isArray(raw.patients) ||
    Array.isArray(raw.doctors) ||
    Array.isArray(raw.reports) ||
    Array.isArray(raw.kpis);
  if (!hasAnyExpectedArray) {
    throw new Error('Dashboard data payload was incomplete. Retry or refresh the page.');
  }
  return {
    patients: Array.isArray(raw.patients) ? raw.patients : [],
    doctors: Array.isArray(raw.doctors) ? raw.doctors : [],
    reports: Array.isArray(raw.reports) ? raw.reports : [],
    kpis: Array.isArray(raw.kpis) ? raw.kpis : [],
    projectTables:
      raw.projectTables && typeof raw.projectTables === 'object' ? raw.projectTables : {},
    syncedAt: typeof raw.syncedAt === 'string' ? raw.syncedAt : new Date().toISOString(),
    ...(typeof raw.casesWarning === 'string' ? { casesWarning: raw.casesWarning } : {}),
  };
}

export async function fetchSheetMeta(refresh = false): Promise<SheetMeta> {
  const res = await fetch(refresh ? '/api/meta?refresh=1' : '/api/meta');
  const contentType = res.headers.get('content-type') || '';
  const body = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : null;
  if (!res.ok) {
    throw new Error(
      (body && typeof body === 'object' && 'error' in body && String((body as { error?: unknown }).error)) ||
        `Server returned ${res.status}.`
    );
  }
  if (!body || typeof body !== 'object') {
    throw new Error('Server returned an unexpected non-JSON response for /api/meta.');
  }
  const raw = body as Partial<SheetMeta>;
  return {
    mainSheetId: typeof raw.mainSheetId === 'string' ? raw.mainSheetId : '',
    casesSheetId: typeof raw.casesSheetId === 'string' ? raw.casesSheetId : '',
    casesTab: typeof raw.casesTab === 'string' ? raw.casesTab : '',
    gids: raw.gids && typeof raw.gids === 'object' ? raw.gids : {},
  };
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

export interface CreateCaseInput {
  age: number | string;
  sex: string;
  diagnosis: string;
  visitDate: string;
  mainComplaint: string;
  redFlagStatus: 'YES' | 'NO';
  severity?: string;
  followUpStatus?: string;
  redFlagDetails?: string;
  recommendedAction?: string;
  isSynthetic: true;
}

export interface CreateCaseResponse {
  ok: true;
  caseId: string;
  redFlagStatus: 'YES' | 'NO';
  isSynthetic: true;
  createdAt: string;
  updatedRange?: string;
  webhook: {
    attempted: boolean;
    sent: boolean;
    status?: number;
    reason?: string;
  };
}

export interface SubscriptionResponse {
  ok: true;
  status: 'SUBSCRIBED' | 'UNSUBSCRIBED';
  updatedAt: string;
  alreadyExisted?: boolean;
}

export async function createCase(input: CreateCaseInput): Promise<CreateCaseResponse> {
  const res = await fetch('/api/cases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || 'Case could not be saved to Google Sheets.');
  }
  return body as CreateCaseResponse;
}

export async function subscribeReviewer(
  email: string,
  consent: boolean
): Promise<SubscriptionResponse> {
  const res = await fetch('/api/subscriptions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, consent }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || 'Subscription could not be saved.');
  }
  return body as SubscriptionResponse;
}

export async function unsubscribeReviewer(email: string): Promise<SubscriptionResponse> {
  const res = await fetch('/api/subscriptions/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error || 'Unsubscribe could not be saved.');
  }
  return body as SubscriptionResponse;
}
