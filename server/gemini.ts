import { GoogleGenAI } from '@google/genai';
import { getAgeGroup, isExplicitRedFlagRow, MIN_GROUP_SIZE, SUPPRESSED_LABEL } from '../src/utils/privacy.ts';
import type { DashboardDataPayload, SheetRow } from './sheets.ts';

const SYSTEM_INSTRUCTION =
  'You are the OrthoClinic AI aggregate data assistant for an academic demonstration. Answer only from the supplied synthetic aggregate dataset. Do not claim these cases represent real clinic prevalence, outcomes, or epidemiology. Do not infer causation, make patient-specific diagnoses, triage individuals, prescribe, or provide treatment instructions. If asked a clinical question, state that this panel is for aggregate service data and direct the user to the Phase 1 clinical knowledge library and a responsible clinician. Show counts and denominators when available. State when the data do not support an answer. Never invent missing values. Return a concise answer and a separate limitations note.';

const CLINICAL_CONSULT_INSTRUCTION =
  'You are OrthoClinic AI, an academic orthopedic clinical decision-support and educational assistant. You are NOT an autonomous diagnostic or prescribing system. Analyze ONLY the clinician-supplied synthetic/de-identified case details. Rules:\n' +
  '1. Strictly distinguish between (a) supplied information, (b) missing information, (c) clinical inference, and (d) verified evidence.\n' +
  '2. NEVER invent physical examination findings, imaging/lab results, patient history, drug doses, or fake PMIDs/DOIs/numeric guideline thresholds (for example, do NOT attribute numeric CTS-6 cutoffs to AAOS 2024).\n' +
  '3. NEVER present a speculative diagnosis as confirmed. Use cautious phrasing ("consider", "evaluate for", "cannot exclude").\n' +
  '4. Do NOT prescribe specific medication doses or authorize procedures/discharge.\n' +
  '5. Highlight potential orthopedic red flags (e.g., cauda equina syndrome, compartment syndrome, neurovascular compromise, open fracture, septic joint, malignancy/infection signs, acute tendon rupture) clearly based on supplied data AND flag which red-flag checks are missing.\n' +
  '6. If input is gibberish, nonsensical, or insufficient for clinical reasoning, explicitly state that the input is insufficient and list what structured orthopedic history is needed rather than hallucinating a differential.\n' +
  '7. Do not recommend medication or dose. If medication/allergy information is absent, explicitly state that reconciliation is required before any treatment decision; if supplied, flag potential allergy/interaction/contraindication concerns for clinician verification without inventing interactions.\n' +
  '8. Return concise, structured JSON strictly matching the schema. Respond in the requested language (English or Arabic) for prose fields while keeping standard medical terms clear.';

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

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function countField(rows: SheetRow[], key: string): [string, number][] {
  const counts: Record<string, number> = {};
  for (const r of rows) {
    const val = String(r[key] ?? '').trim() || 'Not specified';
    counts[val] = (counts[val] || 0) + 1;
  }
  const visible = Object.entries(counts).filter(([, count]) => count >= 3);
  const suppressed = Object.entries(counts)
    .filter(([, count]) => count < 3)
    .reduce((sum, [, count]) => sum + count, 0);
  return [...visible, ...(suppressed > 0 ? [['Suppressed (<3)', suppressed] as [string, number]] : [])].sort(
    (a, b) => b[1] - a[1]
  );
}

export function buildAggregateSnapshot(data: DashboardDataPayload) {
  const patients = data.patients;

  const ageGroupCounts: Record<string, number> = {};
  for (const r of patients) {
    const group = getAgeGroup(r.Age);
    ageGroupCounts[group] = (ageGroupCounts[group] || 0) + 1;
  }
  const ageGroups: [string, number][] = Object.entries(ageGroupCounts).filter(
    ([, n]) => n >= MIN_GROUP_SIZE
  );
  const suppressedAge = Object.entries(ageGroupCounts)
    .filter(([, n]) => n < MIN_GROUP_SIZE)
    .reduce((sum, [, n]) => sum + n, 0);
  if (suppressedAge > 0) ageGroups.push([SUPPRESSED_LABEL, suppressedAge]);
  ageGroups.sort((a, b) => b[1] - a[1]);

  const monthCounts: Record<string, number> = {};
  for (const r of patients) {
    const d = String(r.Encounter_Date ?? r['Visit Date'] ?? '');
    const parsed = new Date(d);
    const m = Number.isNaN(parsed.getTime())
      ? 'Not recorded'
      : `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
    monthCounts[m] = (monthCounts[m] || 0) + 1;
  }
  const visibleMonths: [string, number | string][] = Object.entries(monthCounts)
    .filter(([, n]) => n >= MIN_GROUP_SIZE)
    .sort((a, b) => a[0].localeCompare(b[0]));
  const hasSuppressedMonths = Object.values(monthCounts).some((n) => n > 0 && n < MIN_GROUP_SIZE);
  const monthlyTrend: [string, number | string][] = hasSuppressedMonths
    ? [...visibleMonths, [SUPPRESSED_LABEL, SUPPRESSED_LABEL]]
    : visibleMonths;

  const redFlagCount = patients.filter(isExplicitRedFlagRow).length;

  return {
    totalSyntheticCases: patients.length,
    redFlagCount,
    doctorResponsesCount: data.doctors.length,
    soapReportsCount: data.reports.length,
    diseaseGroupCounts: countField(patients, 'Disease_Group'),
    diagnosisCounts: countField(patients, 'Primary_Diagnosis'),
    anatomicalRegions: countField(patients, 'Anatomical_Region'),
    sexDistribution: countField(patients, 'Sex'),
    ageGroups,
    monthlyTrend,
    privacyNote:
      'Small aggregate groups below 3 are suppressed; monthly buckets with fewer than 3 cases are represented as Suppressed (<3) without exposing counts, month labels, or underlying records. No case IDs, dates, or red-flag narratives are sent to aggregate AI.',
  };
}

function resolveGeminiModel(): string {
  const raw = process.env.GEMINI_MODEL?.trim() || '';
  if (!raw || /^gemini-(1\.5|2\.0|2\.5)-/i.test(raw)) {
    return 'gemini-helium';
  }
  return raw;
}

function supportsThinkingLevel(model: string): boolean {
  return /^gemini-(helium|3|4)/i.test(model);
}

export async function runAggregateConsult(
  question: string,
  data: DashboardDataPayload
): Promise<{ answer: string; limitations: string }> {
  const ai = getGeminiClient();
  const model = resolveGeminiModel();
  const snapshot = buildAggregateSnapshot(data);

  const interaction = await ai.interactions.create({
    model,
    system_instruction: SYSTEM_INSTRUCTION,
    input: `Question: ${question}\n\nclinic_data_snapshot (JSON):\n${JSON.stringify(snapshot)}`,
    ...(supportsThinkingLevel(model) ? { generation_config: { thinking_level: 'low' } } : {}),
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          answer: {
            type: 'string',
            description: 'Concise factual answer strictly grounded in the aggregate dataset.',
          },
          limitations: {
            type: 'string',
            description: 'Separate limitations note describing synthetic scope and missing data.',
          },
        },
        required: ['answer', 'limitations'],
      },
    },
  });

  const rawText = interaction.output_text?.trim() || '';
  if (!rawText) {
    return {
      answer: 'No answer was returned.',
      limitations: 'AI-generated aggregate summary; verify against the source spreadsheet.',
    };
  }

  try {
    const parsed = JSON.parse(rawText);
    return {
      answer: String(parsed?.answer ?? '').trim() || 'No answer was returned.',
      limitations:
        String(parsed?.limitations ?? '').trim() ||
        'AI-generated aggregate summary; verify against the source spreadsheet.',
    };
  } catch {
    return {
      answer: rawText,
      limitations: 'AI-generated aggregate summary; verify against the source spreadsheet.',
    };
  }
}

export async function runStructuredClinicalConsult(
  input: ClinicalConsultInput
): Promise<ClinicalConsultOutput> {
  const ai = getGeminiClient();
  const model = resolveGeminiModel();
  const langLabel = input.language === 'ar' ? 'Arabic (with standard English medical terms in parentheses where helpful)' : 'English';

  const casePayload = {
    presentingComplaint: input.presentingComplaint || 'Not supplied',
    historyOfPresentIllness: input.historyOfPresentIllness || 'Not supplied',
    duration: input.duration || 'Not supplied',
    painCharacteristics: input.painCharacteristics || 'Not supplied',
    medicalHistory: input.medicalHistory || 'Not supplied',
    physicalExam: input.physicalExam || 'Not supplied',
    investigations: input.investigations || 'Not supplied',
    previousTreatments: input.previousTreatments || 'Not supplied',
    redFlagSymptoms: input.redFlagSymptoms || 'Not supplied',
  };

  const interaction = await ai.interactions.create({
    model,
    system_instruction: CLINICAL_CONSULT_INSTRUCTION,
    input: `Requested output language: ${langLabel}\n\nClinician-supplied synthetic case fields (JSON):\n${JSON.stringify(casePayload)}`,
    ...(supportsThinkingLevel(model) ? { generation_config: { thinking_level: 'low' } } : {}),
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          inputInsufficient: {
            type: 'boolean',
            description: 'True if the input is nonsensical, gibberish, or too incomplete to generate safe differentials.',
          },
          clinicalSummary: {
            type: 'string',
            description: 'Concise neutral problem summary using only supplied information.',
          },
          differentials: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                condition: { type: 'string' },
                rationale: { type: 'string' },
                status: {
                  type: 'string',
                  description: 'Always speculative/unconfirmed, e.g. "To consider — unconfirmed" or "Rule out urgent".',
                },
              },
              required: ['condition', 'rationale', 'status'],
            },
          },
          supportingFeatures: { type: 'array', items: { type: 'string' } },
          contradictingOrAbsentFeatures: {
            type: 'array',
            items: { type: 'string' },
            description: 'Features that contradict a differential or are not documented; distinguish these clearly.',
          },
          medicationSafetyChecks: {
            type: 'array',
            items: { type: 'string' },
            description: 'Medication/allergy reconciliation checks; no drug or dose recommendations.',
          },
          missingInformation: { type: 'array', items: { type: 'string' } },
          examRecommendations: { type: 'array', items: { type: 'string' } },
          investigationsToConsider: { type: 'array', items: { type: 'string' } },
          redFlags: { type: 'array', items: { type: 'string' } },
          guidelineReferences: {
            type: 'array',
            items: { type: 'string' },
            description: 'General society guideline names only (e.g., AAOS, NICE, ACR) without fabricated PMIDs/DOIs or unverified thresholds.',
          },
          suggestedNextSteps: { type: 'array', items: { type: 'string' } },
          suppliedSummary: {
            type: 'string',
            description: 'Explicit statement of what was directly supplied vs absent.',
          },
          inferenceNote: {
            type: 'string',
            description: 'Explicit statement distinguishing AI clinical reasoning/inference from supplied facts.',
          },
          verifiedEvidenceNote: {
            type: 'string',
            description: 'Statement on evidence verification status (no fabricated citations; clinician must verify against primary guidelines).',
          },
          safetyNotice: {
            type: 'string',
            description: 'Non-autonomous clinical decision-support and educational disclaimer.',
          },
        },
        required: [
          'inputInsufficient',
          'clinicalSummary',
          'differentials',
          'supportingFeatures',
          'contradictingOrAbsentFeatures',
          'medicationSafetyChecks',
          'missingInformation',
          'examRecommendations',
          'investigationsToConsider',
          'redFlags',
          'guidelineReferences',
          'suggestedNextSteps',
          'suppliedSummary',
          'inferenceNote',
          'verifiedEvidenceNote',
          'safetyNotice',
        ],
      },
    },
  });

  const rawText = interaction.output_text?.trim() || '';
  if (!rawText) {
    throw new Error('Empty response received from Gemini clinical consultation.');
  }

  const parsed = JSON.parse(rawText) as Partial<ClinicalConsultOutput>;
  const asArr = (val: unknown): string[] =>
    Array.isArray(val) ? val.map((x) => String(x ?? '').trim()).filter(Boolean) : [];
  const asDiffs = (val: unknown) =>
    Array.isArray(val)
      ? val
          .map((item) => ({
            condition: String((item as Record<string, unknown>)?.condition ?? '').trim(),
            rationale: String((item as Record<string, unknown>)?.rationale ?? '').trim(),
            status: String((item as Record<string, unknown>)?.status ?? 'Unconfirmed — for clinician review').trim(),
          }))
          .filter((d) => d.condition)
      : [];

  return {
    inputInsufficient: Boolean(parsed.inputInsufficient),
    clinicalSummary: String(parsed.clinicalSummary ?? '').trim() || 'No clinical summary returned.',
    differentials: asDiffs(parsed.differentials),
    supportingFeatures: asArr(parsed.supportingFeatures),
    contradictingOrAbsentFeatures: asArr(parsed.contradictingOrAbsentFeatures),
    medicationSafetyChecks: asArr(parsed.medicationSafetyChecks),
    missingInformation: asArr(parsed.missingInformation),
    examRecommendations: asArr(parsed.examRecommendations),
    investigationsToConsider: asArr(parsed.investigationsToConsider),
    redFlags: asArr(parsed.redFlags),
    guidelineReferences: asArr(parsed.guidelineReferences),
    suggestedNextSteps: asArr(parsed.suggestedNextSteps),
    suppliedSummary: String(parsed.suppliedSummary ?? '').trim(),
    inferenceNote: String(parsed.inferenceNote ?? '').trim(),
    verifiedEvidenceNote:
      String(parsed.verifiedEvidenceNote ?? '').trim() ||
      'Verify all guideline recommendations against the official primary documents in the Clinical Guidelines module.',
    safetyNotice:
      String(parsed.safetyNotice ?? '').trim() ||
      'AI-generated educational clinical support only. Not a diagnosis, triage order, or prescription. Clinician verification is mandatory.',
  };
}


const REPORT_IMAGE_INSTRUCTION =
  'You are OrthoClinic AI, an academic orthopedic documentation assistant that extracts structured summaries from de-identified bloodwork/lab or radiological report images. ' +
  'CRITICAL PRIVACY & SAFETY RULES:\n' +
  '1. NEVER output or repeat any patient-identifiable information visible in the image (do NOT include patient names, national IDs, MRNs, phone numbers, emails, addresses, dates of birth, or physician signatures). Replace any detected identifiers with "[REDACTED]".\n' +
  '2. ONLY extract values, units, reference ranges, or impression lines that are clearly legible in the image. NEVER guess, invent, or fill in blurry/cropped/missing values.\n' +
  '3. If the image is unreadable, unrelated to bloodwork/radiology, or too blurry to read reliably, set reportType to "unreadable", explain clearly in imageQualityNote and summary, and return empty keyFindings/abnormalFlags arrays.\n' +
  '4. For bloodwork: extract legible test names, reported values with units, reference ranges if shown, and flag status strictly based on markers printed on the report (e.g., High, Low, Normal, Unclear).\n' +
  '5. For radiology (X-ray, MRI, CT, ultrasound report text or film): summarize only what is written/clearly visible without making a definitive diagnosis or recommending surgery/medication doses.\n' +
  '6. Do NOT diagnose, prescribe, dose medications, or issue autonomous triage orders. Clearly mark output as requiring clinician verification.\n' +
  '7. Return concise structured JSON strictly matching the schema. Respond in the requested language while preserving standard medical abbreviations/units.';

export type ReportImageCategory = 'auto' | 'bloodwork' | 'radiology';
export type AllowedReportImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface AnalyzedReportFinding {
  parameter: string;
  value: string;
  referenceRange: string;
  status: string;
  note: string;
}

export interface AnalyzeReportImageInput {
  imageBase64: string;
  mimeType: AllowedReportImageMime;
  reportCategory: ReportImageCategory;
  language: 'en' | 'ar';
}

export interface AnalyzeReportImageOutput {
  reportType: 'bloodwork' | 'radiology' | 'other' | 'unreadable';
  documentTitle: string;
  summary: string;
  keyFindings: AnalyzedReportFinding[];
  abnormalFlags: string[];
  suggestedQuestionsForClinician: string[];
  imageQualityNote: string;
  limitations: string;
  safetyNotice: string;
  analyzedAt: string;
}

export async function analyzeReportImage(
  input: AnalyzeReportImageInput
): Promise<AnalyzeReportImageOutput> {
  const ai = getGeminiClient();
  const model = resolveGeminiModel();
  const langLabel =
    input.language === 'ar'
      ? 'Arabic (keep numeric values, lab abbreviations, and units accurate in standard format)'
      : 'English';

  const categoryHint =
    input.reportCategory === 'bloodwork'
      ? 'User indicated this is likely a bloodwork/laboratory report.'
      : input.reportCategory === 'radiology'
        ? 'User indicated this is likely a radiological report (X-ray, MRI, CT, or ultrasound).'
        : 'Auto-detect whether this image is bloodwork/laboratory, radiology, other clinical document, or unreadable.';

  const interaction = await ai.interactions.create({
    model,
    system_instruction: REPORT_IMAGE_INSTRUCTION,
    store: false,
    ...(supportsThinkingLevel(model) ? { generation_config: { thinking_level: 'low' } } : {}),
    input: [
      {
        type: 'image',
        mime_type: input.mimeType,
        data: input.imageBase64,
      },
      {
        type: 'text',
        text: `Analyze this uploaded clinical report image and return structured JSON in ${langLabel}. ${categoryHint} Strictly omit any patient-identifying text visible in the image (use "[REDACTED]" if needed). Do not invent unreadable values.`,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reportType: {
            type: 'string',
            enum: ['bloodwork', 'radiology', 'other', 'unreadable'],
            description: 'Detected document category.',
          },
          documentTitle: {
            type: 'string',
            description: 'Short de-identified title (e.g., "Complete Blood Count" or "Knee MRI Report").',
          },
          summary: {
            type: 'string',
            description: 'Concise factual summary of clearly legible findings only, without any PII.',
          },
          keyFindings: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                parameter: { type: 'string' },
                value: { type: 'string' },
                referenceRange: { type: 'string' },
                status: { type: 'string' },
                note: { type: 'string' },
              },
              required: ['parameter', 'value', 'referenceRange', 'status', 'note'],
            },
          },
          abnormalFlags: {
            type: 'array',
            items: { type: 'string' },
          },
          suggestedQuestionsForClinician: {
            type: 'array',
            items: { type: 'string' },
          },
          imageQualityNote: { type: 'string' },
          limitations: { type: 'string' },
          safetyNotice: { type: 'string' },
        },
        required: [
          'reportType',
          'documentTitle',
          'summary',
          'keyFindings',
          'abnormalFlags',
          'suggestedQuestionsForClinician',
          'imageQualityNote',
          'limitations',
          'safetyNotice',
        ],
      },
    },
  });

  const rawText = interaction.output_text?.trim() || '';
  if (!rawText) {
    throw new Error('Empty response received from Gemini report image analyzer.');
  }

  const parsed = JSON.parse(rawText) as Partial<AnalyzeReportImageOutput>;
  const allowedTypes = new Set(['bloodwork', 'radiology', 'other', 'unreadable']);
  const reportType = allowedTypes.has(String(parsed.reportType))
    ? (String(parsed.reportType) as AnalyzeReportImageOutput['reportType'])
    : 'other';

  const asArr = (val: unknown): string[] =>
    Array.isArray(val) ? val.map((x) => String(x ?? '').trim()).filter(Boolean) : [];
  const asFindings = (val: unknown): AnalyzedReportFinding[] =>
    Array.isArray(val)
      ? val
          .map((item) => {
            const obj = (item ?? {}) as Record<string, unknown>;
            return {
              parameter: String(obj.parameter ?? '').trim(),
              value: String(obj.value ?? '').trim(),
              referenceRange: String(obj.referenceRange ?? '').trim(),
              status: String(obj.status ?? 'Unspecified').trim(),
              note: String(obj.note ?? '').trim(),
            };
          })
          .filter((f) => f.parameter || f.value)
      : [];

  return {
    reportType,
    documentTitle: String(parsed.documentTitle ?? '').trim() || 'De-identified Report Scan',
    summary: String(parsed.summary ?? '').trim() || 'No legible summary could be extracted.',
    keyFindings: asFindings(parsed.keyFindings),
    abnormalFlags: asArr(parsed.abnormalFlags),
    suggestedQuestionsForClinician: asArr(parsed.suggestedQuestionsForClinician),
    imageQualityNote: String(parsed.imageQualityNote ?? '').trim() || 'Image clarity should be checked against the original document.',
    limitations:
      String(parsed.limitations ?? '').trim() ||
      'AI-assisted extraction may miss or misread characters. Always verify every value against the original lab or radiology report.',
    safetyNotice:
      String(parsed.safetyNotice ?? '').trim() ||
      'HOLD — Academic documentation aid only. Not a diagnosis or treatment order. Clinician verification required.',
    analyzedAt: new Date().toISOString(),
  };
}
