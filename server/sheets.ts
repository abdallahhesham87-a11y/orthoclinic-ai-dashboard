import { randomBytes } from 'node:crypto';
import { google } from 'googleapis';
import { isExplicitRedFlagStatus } from '../src/utils/privacy.ts';

export type SheetRow = Record<string, string | number> & { _row: number };

export interface DashboardDataPayload {
  patients: SheetRow[];
  doctors: SheetRow[];
  reports: SheetRow[];
  kpis: SheetRow[];
  projectTables: Record<string, SheetRow[]>;
  syncedAt: string;
  casesWarning?: string;
}

export interface SheetMetaPayload {
  mainSheetId: string;
  casesSheetId: string;
  casesTab: string;
  gids: Record<string, number>;
}

export class ServiceAccountNotConfiguredError extends Error {
  statusCode: number;
  constructor() {
    super(
      'Google service account not configured. Add GOOGLE_SERVICE_ACCOUNT_JSON in Secrets and share both spreadsheets with its client_email.'
    );
    this.name = 'ServiceAccountNotConfiguredError';
    this.statusCode = 503;
  }
}

export class SheetsApiError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'SheetsApiError';
    this.statusCode = statusCode;
  }
}

export class ValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = statusCode;
  }
}

const DEFAULT_CASES_SHEET_ID = '1paOluiFo3a2cc3TaWzu1CMLML5_-jq1KWtvXmv3QRJE';
export const MAIN_SHEET_ID =
  process.env.MAIN_SHEET_ID?.trim() || '1foIbQyVBORORsn8s1lMZ59WKBVyC4ZRq2ImhgeTkI6U';
const rawCasesSheetId = process.env.CASES_SHEET_ID?.trim() || '';
export const CASES_SHEET_ID =
  !rawCasesSheetId ||
  (rawCasesSheetId.length >= 20 &&
    rawCasesSheetId.length < DEFAULT_CASES_SHEET_ID.length &&
    DEFAULT_CASES_SHEET_ID.startsWith(rawCasesSheetId))
    ? DEFAULT_CASES_SHEET_ID
    : rawCasesSheetId;
export const CASES_TAB = process.env.CASES_TAB?.trim() || 'orthopedic_clinic_43_redflags';

const MAIN_BATCH_RANGES = [
  { key: 'Doctor_Responses', range: "'Doctor_Responses'!A:Z" },
  { key: 'SOAP_Reports', range: "'SOAP_Reports'!A:V" },
  { key: 'KPI_Definitions', range: "'KPI_Definitions'!A:Z" },
  { key: 'Clinical_Pathways', range: "'Clinical_Pathways'!A:Z" },
  { key: 'Evidence_Register', range: "'Evidence_Register'!A:Z" },
  { key: 'Automation_Run_Log', range: "'Automation_Run_Log'!A:Z" },
  { key: 'Phase1_Traceability', range: "'Phase1_Traceability'!A:Z" },
  { key: 'Phase1_Prompt_Library', range: "'Phase1_Prompt_Library'!A:Z" },
  { key: 'Local_Adaptation_Gaps', range: "'Local_Adaptation_Gaps'!A:Z" },
  { key: 'Source_Audit', range: "'Source_Audit'!A:Z" },
  { key: 'Assessment_Metadata', range: "'Assessment_Metadata'!A:Z" },
] as const;

const PROJECT_TABLE_KEYS = [
  'Clinical_Pathways',
  'Evidence_Register',
  'Automation_Run_Log',
  'Phase1_Traceability',
  'Phase1_Prompt_Library',
  'Local_Adaptation_Gaps',
  'Source_Audit',
  'Assessment_Metadata',
] as const;

const CACHE_TTL_MS = 30_000;
let dataCache: { payload: DashboardDataPayload; expiresAt: number } | null = null;
let metaCache: { payload: SheetMetaPayload; expiresAt: number } | null = null;

// Simple mutex to serialize SOAP_Reports write-back requests
let writeLock: Promise<void> = Promise.resolve();

function parseServiceAccountCredentials(): Record<string, unknown> {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) {
    throw new ServiceAccountNotConfiguredError();
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.client_email || !parsed.private_key) {
      throw new Error('Missing client_email or private_key');
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    throw new SheetsApiError(
      `Invalid GOOGLE_SERVICE_ACCOUNT_JSON secret: ${
        err instanceof Error ? err.message : 'could not parse JSON'
      }`,
      503
    );
  }
}

export function isServiceAccountConfigured(): boolean {
  return Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim());
}

export function getSheetsClient() {
  const credentials = parseServiceAccountCredentials();
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

export function rowsOf(values: unknown[][] = []): SheetRow[] {
  if (!Array.isArray(values) || values.length < 2) return [];
  const headerIdx = values.findIndex(
    (row) => Array.isArray(row) && row.some((x) => String(x ?? '').trim() !== '')
  );
  if (headerIdx < 0 || headerIdx >= values.length - 1) return [];
  const headers = values[headerIdx].map((x) => String(x ?? '').trim());
  return values
    .slice(headerIdx + 1)
    .map((cells, i) => {
      const row: Record<string, string | number> = { _row: headerIdx + i + 2 };
      headers.forEach((h, j) => {
        if (h) {
          row[h] = String((cells as unknown[])?.[j] ?? '').trim();
        }
      });
      return row as SheetRow;
    })
    .filter((r) =>
      Object.entries(r).some(([k, v]) => k !== '_row' && String(v ?? '').trim() !== '')
    );
}

function mapCaseRow(r: SheetRow): SheetRow {
  const complaint = String(
    r['Main Complaint'] ?? r.Chief_Complaint ?? r.Complaint ?? r.Symptoms ?? ''
  ).trim();
  const diagnosis = String(
    r.Diagnosis ?? r.Primary_Diagnosis ?? r.Condition ?? r.Disease_Group ?? ''
  ).trim();
  const visitDate = String(
    r['Visit Date'] ?? r.Visit_Date ?? r.Encounter_Date ?? r.Date ?? ''
  ).trim();
  const redFlagStatus = String(
    r['Red Flag Status'] ?? r.Red_Flag_Status ?? r.Red_Flag ?? ''
  ).trim();
  const redFlagDetails = String(
    r['Red Flag Details'] ?? r.Red_Flag_Details ?? r.Red_Flags ?? ''
  ).trim();
  const patientId = String(r['Patient ID'] ?? r.Patient_ID ?? r.Case_ID ?? '').trim();

  return {
    ...r,
    'Patient ID': patientId || String(r['Patient ID'] ?? ''),
    Case_ID: patientId || String(r.Case_ID ?? ''),
    Diagnosis: diagnosis || String(r.Diagnosis ?? ''),
    Primary_Diagnosis: diagnosis,
    Anatomical_Region: String(r.Anatomical_Region ?? '').trim(),
    Pain_Score: String(r.Pain_Score ?? r['Pain Score'] ?? '').trim(),
    Trauma_Flag: String(r.Trauma_Flag ?? r['Trauma Flag'] ?? '').trim(),
    'Main Complaint': complaint || String(r['Main Complaint'] ?? ''),
    'Visit Date': visitDate || String(r['Visit Date'] ?? ''),
    Visit_Date: visitDate,
    Encounter_Date: visitDate,
    Chief_Complaint: complaint,
    Disease_Group: String(r.Disease_Group ?? '').trim() || diagnosis,
    Red_Flags: redFlagDetails || redFlagStatus,
    Red_Flag_Status: redFlagStatus,
  };
}

export function mapDoctorRow(r: SheetRow): SheetRow {
  const caseId = String(r['Case ID'] ?? r.Case_ID ?? r.Patient_ID ?? '').trim();
  const encounterDate = String(
    r['Encounter date'] ?? r.Encounter_Date ?? r.Assessment_Date ?? r.Timestamp ?? ''
  ).trim();
  const workingDiagnosis = String(
    r['Primary working diagnosis'] ??
      r.Working_Diagnosis ??
      r['Working Diagnosis'] ??
      r.Suspected_Diagnosis ??
      r.Diagnosis ??
      ''
  ).trim();
  const redFlagStatus = String(
    r['Are there red flags requiring escalation?'] ??
      r['Red Flag Status'] ??
      r.Red_Flag_Status ??
      ''
  ).trim();
  const redFlags = String(
    r['Are there red flags requiring escalation?'] ??
      r.Red_Flags ??
      r['Red Flag Assessment'] ??
      ''
  ).trim();

  return {
    ...r,
    Case_ID: caseId,
    Encounter_Date: encounterDate,
    Assessment_Date: encounterDate,
    Working_Diagnosis: workingDiagnosis,
    Diagnosis: workingDiagnosis,
    Red_Flag_Status: redFlagStatus,
    Red_Flags: redFlags,
    Clinician_ID: String(r['Clinician ID'] ?? r.Clinician_ID ?? '').trim(),
    Referral_Plan: String(r['Referral or escalation plan'] ?? r.Referral_Plan ?? '').trim(),
    Management_Plan: String(r['Management plan and medications'] ?? r.Management_Plan ?? '').trim(),
    Follow_Up_Interval: String(r['Follow-up interval'] ?? r.Follow_Up_Interval ?? '').trim(),
    Doctor_Review_Notes: String(
      r['Doctor review notes and sign-off name'] ?? r.Doctor_Review_Notes ?? ''
    ).trim(),
  };
}

export function extractHttpStatus(err: unknown): number {
  const anyErr = err as { code?: number; status?: number; response?: { status?: number } };
  const s = anyErr?.response?.status ?? anyErr?.code ?? anyErr?.status;
  return typeof s === 'number' ? s : 502;
}

export function columnIndexToA1(zeroBasedIndex: number): string {
  let num = zeroBasedIndex + 1;
  let col = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    num = Math.floor((num - 1) / 26);
  }
  return col;
}

export function invalidateCache(): void {
  dataCache = null;
}

export async function fetchSheetMeta(bypassCache = false): Promise<SheetMetaPayload> {
  if (!bypassCache && metaCache && metaCache.expiresAt > Date.now()) {
    return metaCache.payload;
  }
  const sheets = getSheetsClient();
  try {
    const res = await sheets.spreadsheets.get({
      spreadsheetId: MAIN_SHEET_ID,
      fields: 'sheets.properties(sheetId,title)',
    });
    const gids: Record<string, number> = {};
    for (const s of res.data.sheets ?? []) {
      const title = s.properties?.title;
      const sheetId = s.properties?.sheetId;
      // Never expose private Patient_Responses metadata
      if (title && title !== 'Patient_Responses' && typeof sheetId === 'number') {
        gids[title] = sheetId;
      }
    }
    const payload: SheetMetaPayload = {
      mainSheetId: MAIN_SHEET_ID,
      casesSheetId: CASES_SHEET_ID,
      casesTab: CASES_TAB,
      gids,
    };
    metaCache = { payload, expiresAt: Date.now() + CACHE_TTL_MS * 10 };
    return payload;
  } catch (err) {
    if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
      throw err;
    }
    const status = extractHttpStatus(err);
    throw new SheetsApiError(
      `Google Sheets returned ${status} (main workbook metadata). Retry or reconnect the account.`,
      502
    );
  }
}

export async function fetchDashboardData(bypassCache = false): Promise<DashboardDataPayload> {
  if (!bypassCache && dataCache && dataCache.expiresAt > Date.now()) {
    return dataCache.payload;
  }

  const sheets = getSheetsClient();

  let mainBatchValues: unknown[][][] = [];
  try {
    const mainRes = await sheets.spreadsheets.values.batchGet({
      spreadsheetId: MAIN_SHEET_ID,
      ranges: MAIN_BATCH_RANGES.map((r) => r.range),
      valueRenderOption: 'FORMATTED_VALUE',
    });
    mainBatchValues = (mainRes.data.valueRanges ?? []).map((vr) => vr.values ?? []);
  } catch (err) {
    if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
      throw err;
    }
    const status = extractHttpStatus(err);
    throw new SheetsApiError(
      `Google Sheets returned ${status} (main workbook OrthoClinic_AI_Database). Retry or check service account permissions.`,
      502
    );
  }

  let casesValues: unknown[][] = [];
  let casesWarning: string | undefined;
  let externalCasesErrStatus: number | undefined;
  try {
    const casesRange = `'${CASES_TAB.replace(/'/g, "''")}'!A1:Z`;
    const casesRes = await sheets.spreadsheets.values.get({
      spreadsheetId: CASES_SHEET_ID,
      range: casesRange,
      valueRenderOption: 'FORMATTED_VALUE',
    });
    casesValues = casesRes.data.values ?? [];
  } catch (err) {
    if (err instanceof ServiceAccountNotConfiguredError) {
      throw err;
    }
    externalCasesErrStatus = extractHttpStatus(err);
  }

  if (externalCasesErrStatus !== undefined) {
    casesWarning = `Could not read synthetic cases sheet "${CASES_TAB}" in spreadsheet ${CASES_SHEET_ID} (Google Sheets ${externalCasesErrStatus}). Verify CASES_SHEET_ID, CASES_TAB, and service account sharing permissions.`;
    console.warn(casesWarning);
  } else if (rowsOf(casesValues).length === 0) {
    casesWarning = `Synthetic cases sheet "${CASES_TAB}" in spreadsheet ${CASES_SHEET_ID} returned no case rows.`;
    console.warn(casesWarning);
  }

  const byKey: Record<string, SheetRow[]> = {};
  MAIN_BATCH_RANGES.forEach((item, idx) => {
    byKey[item.key] = rowsOf(mainBatchValues[idx] ?? []);
  });

  const patients = rowsOf(casesValues).map(mapCaseRow);
  const doctors = (byKey.Doctor_Responses ?? []).map(mapDoctorRow);
  const reports = (byKey.SOAP_Reports ?? []).filter(
    (r) => !String(r.Report_ID ?? '').startsWith('TEST-')
  );

  const projectTables: Record<string, SheetRow[]> = {};
  for (const key of PROJECT_TABLE_KEYS) {
    projectTables[key] = byKey[key] ?? [];
  }

  const payload: DashboardDataPayload = {
    patients,
    doctors,
    reports,
    kpis: byKey.KPI_Definitions ?? [],
    projectTables,
    syncedAt: new Date().toISOString(),
    ...(casesWarning ? { casesWarning } : {}),
  };

  dataCache = { payload, expiresAt: Date.now() + CACHE_TTL_MS };
  return payload;
}

export async function recordDemoSignoff(params: {
  reportId: string;
  reviewer: string;
  attested: boolean;
}): Promise<{ ok: true; timestamp: string }> {
  const reportId = String(params.reportId ?? '').trim();
  const reviewer = String(params.reviewer ?? '').trim();
  const attested = Boolean(params.attested);

  if (!reportId) {
    throw new ValidationError('reportId is required.', 400);
  }
  if (reviewer.length < 2 || reviewer.length > 80) {
    throw new ValidationError('Reviewer name must be between 2 and 80 characters.', 400);
  }
  if (!attested) {
    throw new ValidationError('You must confirm the synthetic demo attestation checkbox.', 400);
  }

  let resultTimestamp = '';

  const nextLock = writeLock.then(async () => {
    const sheets = getSheetsClient();

    // Fresh read bypassing cache to validate exact row and prevent duplicates
    let soapValues: unknown[][] = [];
    try {
      const freshRes = await sheets.spreadsheets.values.get({
        spreadsheetId: MAIN_SHEET_ID,
        range: "'SOAP_Reports'!A:V",
        valueRenderOption: 'FORMATTED_VALUE',
      });
      soapValues = freshRes.data.values ?? [];
    } catch (err) {
      const status = extractHttpStatus(err);
      throw new SheetsApiError(`Sign-off could not verify report (Google Sheets ${status}).`, 502);
    }

    const headerIdx = soapValues.findIndex(
      (row) => Array.isArray(row) && row.some((x) => String(x ?? '').trim() !== '')
    );
    const headers =
      headerIdx >= 0 ? soapValues[headerIdx].map((x) => String(x ?? '').trim()) : [];
    const rows = rowsOf(soapValues);
    const target = rows.find((r) => String(r.Report_ID ?? '').trim() === reportId);

    if (!target) {
      throw new ValidationError('Report not found in SOAP_Reports.', 404);
    }
    if (!/^ORTHO-00[34]$/.test(String(target.Case_ID ?? '').trim())) {
      throw new ValidationError(
        'Demo review recording is restricted to synthetic cases ORTHO-003 and ORTHO-004.',
        403
      );
    }

    const enDraft = String(target.Patient_Version_EN ?? '').trim();
    const arDraft = String(target.Patient_Version_AR ?? '').trim();
    if (!enDraft || !arDraft) {
      throw new ValidationError(
        'Both English and Arabic patient drafts must exist before demo review.',
        400
      );
    }

    const currentStatus = String(target.Review_Status ?? '').toLowerCase();
    if (currentStatus.includes('reviewed') || currentStatus.includes('signed')) {
      throw new ValidationError('This report already has a review record.', 409);
    }

    // Resolve target columns from header row; fall back to fixed L:N and R
    const statusIdx = headers.findIndex((h) => h === 'Review_Status');
    const reviewerIdx = headers.findIndex((h) => h === 'Doctor_Reviewer');
    const dateIdx = headers.findIndex((h) => h === 'Doctor_Signoff_Date');
    const releaseIdx = headers.findIndex((h) => /release[_\s]?status/i.test(h));

    const timestamp = new Date().toISOString();
    const rowNum = target._row;

    let reviewRange = `'SOAP_Reports'!L${rowNum}:N${rowNum}`;
    if (
      statusIdx >= 0 &&
      reviewerIdx === statusIdx + 1 &&
      dateIdx === statusIdx + 2
    ) {
      reviewRange = `'SOAP_Reports'!${columnIndexToA1(statusIdx)}${rowNum}:${columnIndexToA1(
        dateIdx
      )}${rowNum}`;
    } else {
      console.warn(
        'SOAP_Reports review columns did not match adjacent Review_Status/Doctor_Reviewer/Doctor_Signoff_Date headers; falling back to L:N.'
      );
    }

    let releaseRange = `'SOAP_Reports'!R${rowNum}:R${rowNum}`;
    if (releaseIdx >= 0) {
      releaseRange = `'SOAP_Reports'!${columnIndexToA1(releaseIdx)}${rowNum}:${columnIndexToA1(
        releaseIdx
      )}${rowNum}`;
    } else {
      console.warn('SOAP_Reports Release_Status header not found; falling back to column R.');
    }

    try {
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId: MAIN_SHEET_ID,
        requestBody: {
          valueInputOption: 'RAW',
          data: [
            {
              range: reviewRange,
              values: [['DEMO REVIEWED — SYNTHETIC ONLY', reviewer, timestamp]],
            },
            {
              range: releaseRange,
              values: [['HOLD — DEMONSTRATION ONLY; NOT FOR PATIENT RELEASE']],
            },
          ],
        },
      });
    } catch (err) {
      const status = extractHttpStatus(err);
      throw new SheetsApiError(`Sign-off was not saved (Google Sheets ${status}).`, 502);
    }

    invalidateCache();
    resultTimestamp = timestamp;
  });

  writeLock = nextLock.catch(() => {
    // Keep lock chain alive after an error
  });

  await nextLock;
  return { ok: true, timestamp: resultTimestamp };
}

export interface NewCaseInput {
  age: number | string;
  sex: string;
  diagnosis: string;
  visitDate: string;
  mainComplaint: string;
  redFlagStatus: string;
  severity?: string;
  followUpStatus?: string;
  redFlagDetails?: string;
  recommendedAction?: string;
  isSynthetic: boolean;
}

export interface ValidatedNewCase {
  age: number;
  sex: 'Male' | 'Female' | 'Other' | 'Not recorded';
  diagnosis: string;
  visitDate: string;
  mainComplaint: string;
  redFlagStatus: 'YES' | 'NO';
  severity: string;
  followUpStatus: string;
  redFlagDetails: string;
  recommendedAction: string;
  isSynthetic: true;
}

export interface CreateCaseResult {
  ok: true;
  caseId: string;
  redFlagStatus: 'YES' | 'NO';
  isSynthetic: true;
  createdAt: string;
  diagnosis?: string;
  severity?: string;
  visitDate?: string;
  updatedRange?: string;
}

export interface SubscriptionResult {
  ok: true;
  status: 'SUBSCRIBED' | 'UNSUBSCRIBED';
  updatedAt: string;
  alreadyExisted?: boolean;
}

export interface SheetsValueClientLike {
  spreadsheets: {
    values: {
      get: (params: {
        spreadsheetId: string;
        range: string;
        valueRenderOption?: string;
      }) => Promise<{ data: { values?: unknown[][] | null } }>;
      append: (params: {
        spreadsheetId: string;
        range: string;
        valueInputOption: string;
        insertDataOption?: string;
        requestBody: { values: unknown[][] };
      }) => Promise<{ data: { updates?: { updatedRange?: string | null } | null } }>;
      update: (params: {
        spreadsheetId: string;
        range: string;
        valueInputOption: string;
        requestBody: { values: unknown[][] };
      }) => Promise<{ data: { updatedRange?: string | null } }>;
    };
  };
}

const DEFAULT_CASES_HEADERS = [
  'Patient ID',
  'Age',
  'Sex',
  'Diagnosis',
  'Visit Date',
  'Main Complaint',
  'Red Flag Status',
  'Severity',
  'Follow-up Status',
  'Red Flag Details',
  'Recommended Action',
] as const;

const EMAIL_SUBSCRIPTIONS_TAB = 'Email_Subscriptions';
const EMAIL_SUBSCRIPTIONS_RANGE = `'${EMAIL_SUBSCRIPTIONS_TAB}'!A:Z`;

/**
 * Explicit red-flag filter: matches ONLY explicit structured status values
 * and never infers red flags from free-text narratives.
 */
export { isExplicitRedFlagStatus };

export function generateUniqueCaseId(
  existingIds: Iterable<string> = [],
  now: Date = new Date()
): string {
  const used = new Set<string>();
  for (const id of existingIds) {
    const cleanId = String(id ?? '').trim().toLowerCase();
    if (cleanId) used.add(cleanId);
  }
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const datePart = `${yyyy}${mm}${dd}`;

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    const candidate = `SYNTH-${datePart}-${suffix}`;
    if (!used.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  throw new SheetsApiError('Could not generate a unique Case_ID.', 500);
}

function cleanSingleLine(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validateNewCaseInput(raw: unknown): ValidatedNewCase {
  if (!raw || typeof raw !== 'object') {
    throw new ValidationError('Request body must be a valid JSON object.', 400);
  }
  const input = raw as Record<string, unknown>;

  if (input.isSynthetic !== true) {
    throw new ValidationError(
      'Only clearly labelled synthetic cases may be submitted (isSynthetic must be true).',
      400
    );
  }

  const ageRaw = String(input.age ?? '').trim();
  const ageNum = Number(ageRaw);
  if (!ageRaw || !Number.isInteger(ageNum) || ageNum < 0 || ageNum > 120) {
    throw new ValidationError('Age must be a whole number between 0 and 120.', 400);
  }

  const sexRaw = cleanSingleLine(input.sex, 24).toLowerCase();
  let sex: ValidatedNewCase['sex'];
  if (sexRaw === 'male' || sexRaw === 'm') sex = 'Male';
  else if (sexRaw === 'female' || sexRaw === 'f') sex = 'Female';
  else if (sexRaw === 'other') sex = 'Other';
  else if (sexRaw === 'not recorded' || sexRaw === 'unknown') sex = 'Not recorded';
  else {
    throw new ValidationError('Sex must be Male, Female, Other, or Not recorded.', 400);
  }

  const diagnosis = cleanSingleLine(input.diagnosis, 160);
  if (diagnosis.length < 2) {
    throw new ValidationError('Diagnosis must be at least 2 characters.', 400);
  }

  const visitDate = cleanSingleLine(input.visitDate, 20);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) {
    throw new ValidationError('Visit date must use YYYY-MM-DD format.', 400);
  }
  const parsedDate = new Date(`${visitDate}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== visitDate) {
    throw new ValidationError('Visit date must be a valid calendar date.', 400);
  }

  const mainComplaint = cleanSingleLine(input.mainComplaint, 500);
  if (mainComplaint.length < 3) {
    throw new ValidationError('Main complaint must be at least 3 characters.', 400);
  }

  const rfRaw = cleanSingleLine(input.redFlagStatus, 16).toUpperCase();
  if (rfRaw !== 'YES' && rfRaw !== 'NO') {
    throw new ValidationError('Red_Flag_Status must be explicitly YES or NO.', 400);
  }
  const redFlagStatus: 'YES' | 'NO' = rfRaw;

  const severity = cleanSingleLine(input.severity, 60) || 'Not recorded';
  const followUpStatus = cleanSingleLine(input.followUpStatus, 80) || 'Pending review';
  const redFlagDetails = cleanSingleLine(input.redFlagDetails, 500);
  if (redFlagStatus === 'YES' && redFlagDetails.length < 3) {
    throw new ValidationError(
      'Red flag details are required (at least 3 characters) when Red_Flag_Status is YES.',
      400
    );
  }

  const recommendedAction =
    cleanSingleLine(input.recommendedAction, 500) ||
    (redFlagStatus === 'YES'
      ? 'Urgent clinician review required (synthetic demo case)'
      : 'Routine clinician review required (synthetic demo case)');

  return {
    age: ageNum,
    sex,
    diagnosis: /\[synthetic\]/i.test(diagnosis) ? diagnosis : `[SYNTHETIC] ${diagnosis}`,
    visitDate,
    mainComplaint,
    redFlagStatus,
    severity,
    followUpStatus,
    redFlagDetails: redFlagDetails || 'None documented',
    recommendedAction,
    isSynthetic: true,
  };
}

export function mapCaseValuesToHeaders(
  headers: string[],
  caseId: string,
  data: ValidatedNewCase
): string[] {
  const effectiveHeaders =
    headers.length > 0 && headers.some((h) => h.trim() !== '')
      ? headers
      : [...DEFAULT_CASES_HEADERS];

  return effectiveHeaders.map((rawHeader) => {
    const h = rawHeader.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (h === 'patient_id' || h === 'case_id' || h === 'id') return caseId;
    if (h === 'age') return String(data.age);
    if (h === 'sex' || h === 'gender') return data.sex;
    if (h === 'diagnosis' || h === 'primary_diagnosis' || h === 'disease_group' || h === 'condition') {
      return data.diagnosis;
    }
    if (h === 'visit_date' || h === 'encounter_date' || h === 'date') return data.visitDate;
    if (h === 'main_complaint' || h === 'chief_complaint' || h === 'complaint' || h === 'symptoms') {
      return data.mainComplaint;
    }
    if (h === 'red_flag_status' || h === 'red_flag') return data.redFlagStatus;
    if (h === 'severity') return data.severity;
    if (h === 'follow_up_status' || h === 'followup_status') return data.followUpStatus;
    if (h === 'red_flag_details' || h === 'red_flags') return data.redFlagDetails;
    if (h === 'recommended_action' || h === 'action') return data.recommendedAction;
    if (h === 'is_synthetic' || h === 'synthetic') return 'TRUE';
    return '';
  });
}

export async function createSyntheticCase(
  rawInput: unknown,
  deps?: {
    sheetsClient?: SheetsValueClientLike;
    casesSheetId?: string;
    casesTab?: string;
    now?: Date;
  }
): Promise<CreateCaseResult> {
  const validated = validateNewCaseInput(rawInput);
  const spreadsheetId = deps?.casesSheetId ?? CASES_SHEET_ID;
  const tabName = deps?.casesTab ?? CASES_TAB;

  if (tabName === 'Patient_Responses') {
    throw new ValidationError('Writing to Patient_Responses is strictly prohibited.', 403);
  }

  let result: CreateCaseResult | null = null;

  const nextLock = writeLock.then(async () => {
    const sheets = deps?.sheetsClient ?? (getSheetsClient() as unknown as SheetsValueClientLike);
    const safeTab = tabName.replace(/'/g, "''");
    const readRange = `'${safeTab}'!A:Z`;

    let existingValues: unknown[][] = [];
    try {
      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: readRange,
        valueRenderOption: 'FORMATTED_VALUE',
      });
      existingValues = res.data.values ?? [];
    } catch (err) {
      if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
        throw err;
      }
      const status = extractHttpStatus(err);
      throw new SheetsApiError(
        `Could not read existing Case IDs from "${tabName}" (Google Sheets ${status}). Case was not saved.`,
        502
      );
    }

    const headerIdx = existingValues.findIndex(
      (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
    );
    const headers =
      headerIdx >= 0
        ? existingValues[headerIdx].map((cell) => String(cell ?? '').trim())
        : [...DEFAULT_CASES_HEADERS];

    const idColIdx = headers.findIndex((h) =>
      /^(patient[_\s]?id|case[_\s]?id|id)$/i.test(h.trim())
    );
    const resolvedIdCol = idColIdx >= 0 ? idColIdx : 0;
    const existingIds =
      headerIdx >= 0
        ? existingValues
            .slice(headerIdx + 1)
            .map((row) => String((row as unknown[])?.[resolvedIdCol] ?? '').trim())
            .filter(Boolean)
        : [];

    const now = deps?.now ?? new Date();
    const caseId = generateUniqueCaseId(existingIds, now);
    const rowValues = mapCaseValuesToHeaders(headers, caseId, validated);

    let updatedRange: string | undefined;
    try {
      const appendRes = await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: readRange,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: {
          values: [rowValues],
        },
      });
      updatedRange = appendRes.data.updates?.updatedRange ?? undefined;
    } catch (err) {
      if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
        throw err;
      }
      const status = extractHttpStatus(err);
      throw new SheetsApiError(
        `Could not save new case to "${tabName}" (Google Sheets ${status}).`,
        502
      );
    }

    invalidateCache();
    result = {
      ok: true,
      caseId,
      redFlagStatus: validated.redFlagStatus,
      isSynthetic: true,
      createdAt: now.toISOString(),
      diagnosis: validated.diagnosis,
      severity: validated.severity,
      visitDate: validated.visitDate,
      ...(updatedRange ? { updatedRange } : {}),
    };
  });

  writeLock = nextLock.catch(() => {
    // Keep lock chain alive after an error
  });

  await nextLock;
  if (!result) {
    throw new SheetsApiError('Case write did not complete.', 502);
  }
  return result;
}

export function validateSubscriptionInput(
  raw: unknown,
  requireConsent = true
): { email: string; consent: boolean; criticalRedFlagAlerts: boolean } {
  if (!raw || typeof raw !== 'object') {
    throw new ValidationError('Request body must be a valid JSON object.', 400);
  }
  const input = raw as Record<string, unknown>;
  const rawEmail = String(input.email ?? '');
  if (/[\r\n\0]/.test(rawEmail)) {
    throw new ValidationError('Invalid email address.', 400);
  }
  const email = rawEmail.trim().toLowerCase();
  if (email.length < 5 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new ValidationError('Please enter a valid email address.', 400);
  }
  const consent = input.consent === true;
  if (requireConsent && !consent) {
    throw new ValidationError(
      'Explicit consent is required to subscribe to reviewer notifications.',
      400
    );
  }
  const criticalRedFlagAlerts =
    typeof input.criticalRedFlagAlerts === 'boolean'
      ? input.criticalRedFlagAlerts
      : consent;
  return { email, consent, criticalRedFlagAlerts };
}

export function buildSubscriptionRowValues(
  headers: string[],
  params: {
    subscriptionId: string;
    email: string;
    status: 'SUBSCRIBED' | 'UNSUBSCRIBED';
    consented: boolean;
    criticalRedFlagAlerts?: boolean;
    subscribedAt: string;
    unsubscribedAt: string;
    updatedAt: string;
    existingRow?: unknown[];
  }
): string[] {
  const colCount = Math.max(7, headers.length);
  const out: string[] = [];

  for (let i = 0; i < colCount; i += 1) {
    const h = String(headers[i] ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
    const prev = String(params.existingRow?.[i] ?? '').trim();

    if (h === 'subscription_id' || h === 'id' || (!h && i === 0)) {
      out.push(prev || params.subscriptionId);
    } else if (h === 'email' || h === 'reviewer_email' || (!h && i === 1)) {
      out.push(params.email);
    } else if (h === 'status' || h === 'subscription_status') {
      out.push(params.status);
    } else if (
      h === 'critical_red_flag_alerts' ||
      h === 'red_flag_alerts' ||
      h === 'alerts_enabled'
    ) {
      const alertsOn = params.criticalRedFlagAlerts ?? params.consented;
      out.push(params.status === 'SUBSCRIBED' && params.consented && alertsOn ? 'YES' : 'NO');
    } else if (
      h === 'consent' ||
      h === 'consented' ||
      h === 'explicit_consent' ||
      h === 'daily_enabled' ||
      h === 'weekly_enabled'
    ) {
      out.push(params.status === 'SUBSCRIBED' && params.consented ? 'YES' : 'NO');
    } else if (h === 'verified_at') {
      // Never fabricate email verification on opt-in; preserve existing verification timestamp only
      out.push(prev);
    } else if (h === 'subscribed_at' || h === 'created_at' || h === 'consent_at') {
      out.push(params.status === 'SUBSCRIBED' ? prev || params.subscribedAt : prev);
    } else if (h === 'unsubscribed_at') {
      out.push(params.status === 'UNSUBSCRIBED' ? params.unsubscribedAt : '');
    } else if (h === 'updated_at' || h === 'last_updated' || h === 'last_updated_at') {
      out.push(params.updatedAt);
    } else if (i === 2) {
      out.push(params.status === 'SUBSCRIBED' && params.consented ? 'YES' : 'NO');
    } else if (i === 3) {
      out.push(params.status);
    } else if (i === 4) {
      out.push(params.status === 'SUBSCRIBED' ? prev || params.subscribedAt : prev);
    } else if (i === 5) {
      out.push(params.status === 'UNSUBSCRIBED' ? params.unsubscribedAt : '');
    } else if (i === 6) {
      out.push(params.updatedAt);
    } else {
      out.push(prev);
    }
  }

  return out;
}

function findEmailColumnIndex(headers: string[]): number {
  const idx = headers.findIndex((h) => {
    const norm = h.trim().toLowerCase().replace(/[\s-]+/g, '_');
    return norm === 'email' || norm === 'reviewer_email';
  });
  return idx >= 0 ? idx : 1;
}

export async function upsertEmailSubscription(
  rawInput: unknown,
  deps?: {
    sheetsClient?: SheetsValueClientLike;
    mainSheetId?: string;
    now?: Date;
  }
): Promise<SubscriptionResult> {
  const { email, consent, criticalRedFlagAlerts } = validateSubscriptionInput(rawInput, true);
  const spreadsheetId = deps?.mainSheetId ?? MAIN_SHEET_ID;
  let result: SubscriptionResult | null = null;

  const nextLock = writeLock.then(async () => {
    const sheets = deps?.sheetsClient ?? (getSheetsClient() as unknown as SheetsValueClientLike);
    let values: unknown[][] = [];
    try {
      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: EMAIL_SUBSCRIPTIONS_RANGE,
        valueRenderOption: 'FORMATTED_VALUE',
      });
      values = res.data.values ?? [];
    } catch (err) {
      if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
        throw err;
      }
      const status = extractHttpStatus(err);
      throw new SheetsApiError(
        `Could not read ${EMAIL_SUBSCRIPTIONS_TAB} (Google Sheets ${status}). Subscription was not saved.`,
        502
      );
    }

    const headerIdx = values.findIndex(
      (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
    );
    if (headerIdx < 0) {
      throw new SheetsApiError(
        `${EMAIL_SUBSCRIPTIONS_TAB} worksheet has no header row in columns A:Z.`,
        502
      );
    }

    const headers = values[headerIdx].map((cell) => String(cell ?? '').trim());
    const emailColIdx = findEmailColumnIndex(headers);
    const dataRows = values.slice(headerIdx + 1);
    const existingOffset = dataRows.findIndex(
      (row) => String((row as unknown[])?.[emailColIdx] ?? '').trim().toLowerCase() === email
    );

    const nowIso = (deps?.now ?? new Date()).toISOString();
    const alreadyExisted = existingOffset >= 0;
    const subscriptionId = `SUB-${randomBytes(4).toString('hex').toUpperCase()}`;

    const rowValues = buildSubscriptionRowValues(headers, {
      subscriptionId,
      email,
      status: 'SUBSCRIBED',
      consented: consent,
      criticalRedFlagAlerts,
      subscribedAt: nowIso,
      unsubscribedAt: '',
      updatedAt: nowIso,
      existingRow: alreadyExisted ? (dataRows[existingOffset] as unknown[]) : undefined,
    });

    try {
      if (alreadyExisted) {
        const targetRowNum = headerIdx + existingOffset + 2;
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `'${EMAIL_SUBSCRIPTIONS_TAB}'!A${targetRowNum}:${columnIndexToA1(rowValues.length - 1)}${targetRowNum}`,
          valueInputOption: 'RAW',
          requestBody: {
            values: [rowValues],
          },
        });
      } else {
        await sheets.spreadsheets.values.append({
          spreadsheetId,
          range: EMAIL_SUBSCRIPTIONS_RANGE,
          valueInputOption: 'RAW',
          insertDataOption: 'INSERT_ROWS',
          requestBody: {
            values: [rowValues],
          },
        });
      }
    } catch (err) {
      if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
        throw err;
      }
      const status = extractHttpStatus(err);
      throw new SheetsApiError(
        `Could not save subscription to ${EMAIL_SUBSCRIPTIONS_TAB} (Google Sheets ${status}).`,
        502
      );
    }

    result = {
      ok: true,
      status: 'SUBSCRIBED',
      updatedAt: nowIso,
      alreadyExisted,
    };
  });

  writeLock = nextLock.catch(() => {
    // Keep lock chain alive after an error
  });

  await nextLock;
  if (!result) {
    throw new SheetsApiError('Subscription write did not complete.', 502);
  }
  return result;
}

export async function unsubscribeEmail(
  rawInput: unknown,
  deps?: {
    sheetsClient?: SheetsValueClientLike;
    mainSheetId?: string;
    now?: Date;
  }
): Promise<SubscriptionResult> {
  const { email } = validateSubscriptionInput(rawInput, false);
  const spreadsheetId = deps?.mainSheetId ?? MAIN_SHEET_ID;
  let result: SubscriptionResult | null = null;

  const nextLock = writeLock.then(async () => {
    const sheets = deps?.sheetsClient ?? (getSheetsClient() as unknown as SheetsValueClientLike);
    let values: unknown[][] = [];
    try {
      const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: EMAIL_SUBSCRIPTIONS_RANGE,
        valueRenderOption: 'FORMATTED_VALUE',
      });
      values = res.data.values ?? [];
    } catch (err) {
      if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
        throw err;
      }
      const status = extractHttpStatus(err);
      throw new SheetsApiError(
        `Could not read ${EMAIL_SUBSCRIPTIONS_TAB} (Google Sheets ${status}). Unsubscribe was not saved.`,
        502
      );
    }

    const headerIdx = values.findIndex(
      (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
    );
    if (headerIdx < 0) {
      throw new ValidationError('No subscription was found for that email address.', 404);
    }

    const headers = values[headerIdx].map((cell) => String(cell ?? '').trim());
    const emailColIdx = findEmailColumnIndex(headers);
    const dataRows = values.slice(headerIdx + 1);
    const existingOffset = dataRows.findIndex(
      (row) => String((row as unknown[])?.[emailColIdx] ?? '').trim().toLowerCase() === email
    );

    if (existingOffset < 0) {
      throw new ValidationError('No subscription was found for that email address.', 404);
    }

    const nowIso = (deps?.now ?? new Date()).toISOString();
    const targetRowNum = headerIdx + existingOffset + 2;
    const rowValues = buildSubscriptionRowValues(headers, {
      subscriptionId: '',
      email,
      status: 'UNSUBSCRIBED',
      consented: false,
      subscribedAt: '',
      unsubscribedAt: nowIso,
      updatedAt: nowIso,
      existingRow: dataRows[existingOffset] as unknown[],
    });

    try {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${EMAIL_SUBSCRIPTIONS_TAB}'!A${targetRowNum}:${columnIndexToA1(rowValues.length - 1)}${targetRowNum}`,
        valueInputOption: 'RAW',
        requestBody: {
          values: [rowValues],
        },
      });
    } catch (err) {
      if (err instanceof ServiceAccountNotConfiguredError || err instanceof SheetsApiError) {
        throw err;
      }
      const status = extractHttpStatus(err);
      throw new SheetsApiError(
        `Could not update unsubscribe status in ${EMAIL_SUBSCRIPTIONS_TAB} (Google Sheets ${status}).`,
        502
      );
    }

    result = {
      ok: true,
      status: 'UNSUBSCRIBED',
      updatedAt: nowIso,
    };
  });

  writeLock = nextLock.catch(() => {
    // Keep lock chain alive after an error
  });

  await nextLock;
  if (!result) {
    throw new SheetsApiError('Unsubscribe write did not complete.', 502);
  }
  return result;
}

