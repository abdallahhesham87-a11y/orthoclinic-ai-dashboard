import { google } from 'googleapis';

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

export const MAIN_SHEET_ID =
  process.env.MAIN_SHEET_ID?.trim() || '1foIbQyVBORORsn8s1lMZ59WKBVyC4ZRq2ImhgeTkI6U';
export const CASES_SHEET_ID =
  process.env.CASES_SHEET_ID?.trim() || '1paOluiFo3a2cc3TaWzu1CMLML5_-jq1KWtvXmv3QRJE';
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

function getSheetsClient() {
  const credentials = parseServiceAccountCredentials();
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

export function rowsOf(values: unknown[][] = []): SheetRow[] {
  if (!Array.isArray(values) || values.length < 2) return [];
  const headers = values[0].map((x) => String(x ?? '').trim());
  return values
    .slice(1)
    .map((cells, i) => {
      const row: Record<string, string | number> = { _row: i + 2 };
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

function classifyAnatomicalRegion(complaintRaw: string): string {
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
    Anatomical_Region: String(r.Anatomical_Region ?? '').trim() || classifyAnatomicalRegion(complaint),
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

function extractHttpStatus(err: unknown): number {
  const anyErr = err as { code?: number; status?: number; response?: { status?: number } };
  const s = anyErr?.response?.status ?? anyErr?.code ?? anyErr?.status;
  return typeof s === 'number' ? s : 502;
}

function columnIndexToA1(zeroBasedIndex: number): string {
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
    const casesRange = `'${CASES_TAB.replace(/'/g, "''")}'!A1:K`;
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

  // Safe fallback: if external cases sheet failed or was empty, check the main workbook's `Cases` tab
  if (rowsOf(casesValues).length === 0) {
    try {
      const mainCasesRes = await sheets.spreadsheets.values.get({
        spreadsheetId: MAIN_SHEET_ID,
        range: "'Cases'!A1:Z",
        valueRenderOption: 'FORMATTED_VALUE',
      });
      const fallbackValues = mainCasesRes.data.values ?? [];
      if (rowsOf(fallbackValues).length > 0) {
        casesValues = fallbackValues;
        externalCasesErrStatus = undefined;
      }
    } catch {
      // Keep original externalCasesErrStatus warning below if fallback tab is unavailable
    }
  }

  if (rowsOf(casesValues).length === 0 && externalCasesErrStatus !== undefined) {
    casesWarning = `Could not read patient analytics sheet "${CASES_TAB}" (Google Sheets ${externalCasesErrStatus}) and the main workbook "Cases" tab had no records. Verify the spreadsheet exists, CASES_TAB matches, and it is shared with the service account.`;
    console.warn(casesWarning);
  }

  const byKey: Record<string, SheetRow[]> = {};
  MAIN_BATCH_RANGES.forEach((item, idx) => {
    byKey[item.key] = rowsOf(mainBatchValues[idx] ?? []);
  });

  const patients = rowsOf(casesValues).map(mapCaseRow);
  const reports = (byKey.SOAP_Reports ?? []).filter(
    (r) => !String(r.Report_ID ?? '').startsWith('TEST-')
  );

  const projectTables: Record<string, SheetRow[]> = {};
  for (const key of PROJECT_TABLE_KEYS) {
    projectTables[key] = byKey[key] ?? [];
  }

  const payload: DashboardDataPayload = {
    patients,
    doctors: byKey.Doctor_Responses ?? [],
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

    const headers = (soapValues[0] ?? []).map((x) => String(x ?? '').trim());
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
          valueInputOption: 'USER_ENTERED',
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
