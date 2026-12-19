import { GoogleGenAI } from '@google/genai';
import type { DashboardDataPayload, SheetRow } from './sheets.ts';

const SYSTEM_INSTRUCTION =
  'You are the OrthoClinic AI aggregate data assistant for an academic demonstration. Answer only from the supplied synthetic aggregate dataset. Do not claim these cases represent real clinic prevalence, outcomes, or epidemiology. Do not infer causation, make patient-specific diagnoses, triage individuals, prescribe, or provide treatment instructions. If asked a clinical question, state that this panel is for aggregate service data and direct the user to the Phase 1 clinical knowledge library and a responsible clinician. Show counts and denominators when available. State when the data do not support an answer. Never invent missing values. Return a concise answer and a separate limitations note.';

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
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}

export function buildAggregateSnapshot(data: DashboardDataPayload) {
  const patients = data.patients;

  const ageGroupCounts: Record<string, number> = {};
  for (const r of patients) {
    const raw = String(r.Age ?? '').trim();
    const n = Number(raw);
    const group =
      !raw || !Number.isFinite(n)
        ? 'Not recorded'
        : n < 30
          ? '18–29'
          : n < 45
            ? '30–44'
            : n < 60
              ? '45–59'
              : '60+';
    ageGroupCounts[group] = (ageGroupCounts[group] || 0) + 1;
  }
  const ageGroups = Object.entries(ageGroupCounts).sort((a, b) => b[1] - a[1]);

  const monthCounts: Record<string, number> = {};
  for (const r of patients) {
    const d = String(r.Encounter_Date ?? r['Visit Date'] ?? '');
    const parsed = new Date(d);
    const m = Number.isNaN(parsed.getTime())
      ? 'Not recorded'
      : `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
    monthCounts[m] = (monthCounts[m] || 0) + 1;
  }
  const monthlyTrend = Object.entries(monthCounts).sort((a, b) => a[0].localeCompare(b[0]));

  const redFlagCases = patients
    .filter((r) => {
      const status = String(r['Red Flag Status'] ?? r.Red_Flag_Status ?? '').trim().toLowerCase();
      if (status === 'yes' || status === 'true' || status.includes('flag') || status.includes('urgent')) {
        return true;
      }
      if (status === 'no' || status === 'false' || status === 'clear' || status === 'none') {
        return false;
      }
      return /urgent|red flag|cauda equina|compartment|absent distal pulse|open fracture|necrotising|rupture|weight loss/i.test(
        String(r.Red_Flags ?? r['Red Flag Details'] ?? '')
      );
    })
    .map((r) => ({
      caseId: String(r.Case_ID ?? ''),
      diagnosis: String(r.Primary_Diagnosis ?? ''),
      redFlag: String(r.Red_Flags ?? ''),
      encounterDate: String(r.Encounter_Date ?? ''),
    }));

  return {
    totalSyntheticCases: patients.length,
    redFlagCount: redFlagCases.length,
    diseaseGroupCounts: countField(patients, 'Disease_Group'),
    diagnosisCounts: countField(patients, 'Primary_Diagnosis'),
    anatomicalRegions: countField(patients, 'Anatomical_Region'),
    sexDistribution: countField(patients, 'Sex'),
    ageGroups,
    monthlyTrend,
    redFlagCases,
  };
}

export async function runAggregateConsult(
  question: string,
  data: DashboardDataPayload
): Promise<{ answer: string; limitations: string }> {
  const ai = getGeminiClient();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-helium';
  const snapshot = buildAggregateSnapshot(data);

  const interaction = await ai.interactions.create({
    model,
    system_instruction: SYSTEM_INSTRUCTION,
    input: `Question: ${question}\n\nclinic_data_snapshot (JSON):\n${JSON.stringify(snapshot)}`,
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
