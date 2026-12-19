import {
  ClinicalPathwayItem,
  DiseaseGroup,
  EvidenceRegisterItem,
  IntakeTemplate,
  IntegrationComponentStatus,
  KpiDefinitionRow,
  Phase1CategoryScore,
  PromptTraceabilityRow,
  SheetRegisterLink,
} from '../types/ortho';

// Exact spreadsheet & form IDs preserved from OrthoClinic AI Zapier source
export const SHEET = '1foIbQyVBORORsn8s1lMZ59WKBVyC4ZRq2ImhgeTkI6U';
export const SYNTHETIC_CASE_SHEET = '1paOluiFo3a2cc3TaWzu1CMLML5_-jq1KWtvXmv3QRJE';
export const GOOGLE_SHEET_BASE_URL = `https://docs.google.com/spreadsheets/d/${SHEET}/edit`;
export const SYNTHETIC_CASE_SHEET_URL = `https://docs.google.com/spreadsheets/d/${SYNTHETIC_CASE_SHEET}/edit`;

export const KPI_DEFINITIONS_URL = `${GOOGLE_SHEET_BASE_URL}#gid=1917884117`;
export const AUTOMATION_RUN_LOG_URL = `${GOOGLE_SHEET_BASE_URL}#gid=492849150`;

export const PATIENT_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSfpemdP82l35A3slT5MDEveunMmYwGxETFTJQVCl8S3PQU3-A/viewform';
export const DOCTOR_FORM_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSdQgNYzonq366dhC1v5XJIPlSOQScLGMI0Vbo6z5Rud8RA7gQ/viewform';

export const LIVE_SHEET_RANGES = [
  "'Doctor_Responses'!A:Z",
  "'SOAP_Reports'!A:S",
  "'KPI_Definitions'!A:C",
  "'Clinical_Pathways'!A:Z",
  "'Evidence_Register'!A:Z",
  "'Automation_Run_Log'!A:Z",
  "'Phase1_Traceability'!A:Z",
  "'Phase1_Prompt_Library'!A:Z",
  "'Local_Adaptation_Gaps'!A:Z",
  "'Source_Audit'!A:Z",
  "'Assessment_Metadata'!A:Z",
] as const;

export const SYNTHETIC_CASE_RANGE = "'orthopedic_clinic_43_redflags'!A1:K";

/**
 * Verbatim INTAKE_TEMPLATES preserved from OrthoClinic AI Zapier source.
 */
export const INTAKE_TEMPLATES: readonly IntakeTemplate[] = [
  {
    id: 'back',
    name: 'Low back pain / sciatica / neck pain',
    sections: [
      {
        title: 'Symptoms',
        items: [
          'Onset/date, duration, location, radiation, side, character/severity, progression, aggravating/relieving factors and prior episodes.',
        ],
      },
      {
        title: 'Neurology',
        items: [
          'Weakness, sensory change, gait/balance, bilateral symptoms, hand clumsiness (neck), radicular distribution and progression/time course.',
        ],
      },
      {
        title: 'Serious-pathology screen',
        items: [
          'Bladder retention/new incontinence, bowel dysfunction, saddle sensory change, bilateral symptoms, fever/infection risks, cancer history, weight loss, immunosuppression and significant trauma.',
        ],
      },
      {
        title: 'Function and relevant history',
        items: [
          'Walking, sleep, work, lifting, self-care, falls, occupational load and patient goals; previous spine disease/surgery, malignancy, infection, osteoporosis/fracture risk, immunosuppression, medicines and allergies.',
        ],
      },
      {
        title: 'Examination',
        items: [
          'Gait, posture, spinal inspection/palpation, range, motor power by level, dermatomal sensation, reflexes, relevant nerve-tension tests; document items not assessed.',
        ],
      },
      {
        title: 'Investigations and plan',
        items: [
          'Prior imaging/reports; tests and why they change management; working diagnosis/differential; red flags present/absent/uncertain; source/version; escalation, safety-net and follow-up.',
        ],
      },
    ],
  },
  {
    id: 'tendon',
    name: 'Tendinopathy / bursitis / overuse',
    sections: [
      {
        title: 'Structure and symptoms',
        items: [
          'Exact tendon/bursa/joint and side; onset/duration; traumatic or gradual; pain location; load-related pattern; night/rest pain; swelling and stiffness.',
        ],
      },
      {
        title: 'Load and risk',
        items: [
          'Occupation/sport; recent load change; repetitive/overhead activity; previous injury; relevant systemic disease/medicines; prior injection/treatment and response.',
        ],
      },
      {
        title: 'Function',
        items: [
          'Overhead reach, lifting, grip, walking/running, stairs or task-specific limits; sleep/work impact and patient goal.',
        ],
      },
      {
        title: 'Red flags and alternatives',
        items: [
          'Acute traumatic loss of function/marked weakness; suspected rupture; fever/systemic illness; spreading erythema; severe pain out of proportion; neurovascular symptoms; referred symptoms.',
        ],
      },
      {
        title: 'Examination',
        items: [
          'Inspection, swelling/deformity, palpation site, active/passive range, resisted movements, strength, task function, special tests with exact result and distal neurovascular status.',
        ],
      },
      {
        title: 'Investigations and plan',
        items: [
          'Prior imaging/reports and reason for new imaging; prior rehabilitation/injections; working diagnosis/differential; guideline/source/version; escalation and review.',
        ],
      },
    ],
  },
  {
    id: 'fracture',
    name: 'Fractures',
    sections: [
      {
        title: 'Mechanism and timing',
        items: [
          'Date/time, mechanism, energy, fall height/speed, direct/indirect force, crush, time since injury, first aid and transfer.',
        ],
      },
      {
        title: 'Injury description',
        items: [
          'Bone/site/side; suspected pattern; associated dislocation; wound site/size/contamination; possible communication with fracture; photographs only per local policy.',
        ],
      },
      {
        title: 'Patient factors',
        items: [
          'Baseline mobility, osteoporosis/fragility, prior fracture, diabetes/vascular disease, smoking, anticoagulants, allergies and tetanus status.',
        ],
      },
      {
        title: 'Limb threat',
        items: [
          'Open wound, gross contamination, absent/reduced pulse, delayed capillary refill, progressive sensory/motor deficit, severe pain or pain on passive stretch, tense compartment, bleeding/systemic instability.',
        ],
      },
      {
        title: 'Examination',
        items: [
          'Primary survey if indicated; deformity/skin/swelling/compartments; pulses/capillary refill; named-nerve motor/sensory findings; repeat neurovascular check after splint/reduction with time.',
        ],
      },
      {
        title: 'Imaging and immediate actions',
        items: [
          'Radiographs/views; CT reason; vascular imaging if indicated; analgesia/immobilisation; wound cover; antibiotic/time if open fracture; tetanus action; specialist contact/transfer.',
        ],
      },
      {
        title: 'Assessment and plan',
        items: [
          'Classification only if supported; open/closed status; neurovascular status; pathway/version; definitive plan; monitoring and follow-up.',
        ],
      },
    ],
  },
  {
    id: 'oa',
    name: 'Osteoarthritis',
    sections: [
      {
        title: 'Joint and symptoms',
        items: [
          'Joint(s)/side; onset/duration; activity pain; morning stiffness duration; rest/night pain; swelling; instability/locking; progression and previous injury.',
        ],
      },
      {
        title: 'Function and impact',
        items: [
          'Walking distance, stairs, transfers, hand function, work/ADLs, sleep, aids, falls, quality-of-life impact and patient priorities.',
        ],
      },
      {
        title: 'Relevant history',
        items: [
          'Previous joint surgery/injury; inflammatory/crystal disease history; comorbidities; medicines/allergies; previous exercise/physio/aids/injections/surgery and response.',
        ],
      },
      {
        title: 'Red flags and alternatives',
        items: [
          'Hot/red swollen joint; fever/systemic illness; inability to bear weight; acute major change; trauma; inflammatory/systemic features; suspected infection/crystal arthritis.',
        ],
      },
      {
        title: 'Examination',
        items: [
          'Gait, alignment/deformity, effusion/swelling, warmth, tenderness, range, crepitus, stability, functional test and relevant neurovascular findings.',
        ],
      },
      {
        title: 'Investigations and plan',
        items: [
          'Clinical criteria considered; prior imaging/report; reason imaging is atypical/needed; aspiration/labs if alternative diagnosis suspected; working diagnosis/differential; guideline/version; agreed plan and review.',
        ],
      },
    ],
  },
  {
    id: 'cts',
    name: 'Carpal tunnel syndrome',
    sections: [
      {
        title: 'Symptoms',
        items: [
          'Hand/side; median distribution; numbness/tingling/pain; nocturnal symptoms; duration/frequency; progression; hand dominance; provocation/relief.',
        ],
      },
      {
        title: 'Function',
        items: [
          'Dropping objects; grip/pinch; fine motor tasks; work/sleep impact; perceived thenar weakness/atrophy and patient goal.',
        ],
      },
      {
        title: 'Risk and history',
        items: [
          'Pregnancy, diabetes, thyroid disease, inflammatory arthritis, prior wrist fracture/trauma, repetitive wrist loading, prior CTS treatment/surgery, medicines and comorbidities.',
        ],
      },
      {
        title: 'Urgent screen',
        items: [
          'Rapidly progressive sensory/motor deficit; acute onset after trauma/distal radius fracture; severe persistent deficit; alternative nerve/neck pathology.',
        ],
      },
      {
        title: 'Examination',
        items: [
          'Thenar bulk; thumb abduction/opposition strength; median sensory distribution; two-point discrimination if used; Phalen/Tinel/Durkan results with side; other nerve/cervical assessment if indicated.',
        ],
      },
      {
        title: 'Diagnostic support and plan',
        items: [
          'CTS-6 components and total if used; prior nerve conduction/ultrasound report and reason; uncertainty/atypical features; clinical probability; differential; guideline/version; agreed plan, safety-net and follow-up.',
        ],
      },
    ],
  },
] as const;

export const COMMON_TEMPLATE_HEADER =
  'Common header for all templates: case ID/encounter date; clinician name/role; patient age/recorded sex; history source/reliability; chief complaint/patient goal; comorbidities/operations; medicines/allergies/anticoagulants; vitals if obtained; consent/interpreter/chaperone where applicable.';

export const OVERVIEW_SHEET_LINKS: SheetRegisterLink[] = [
  {
    id: 'prompt-library',
    title: '20-prompt library',
    sheetName: 'Phase1_Prompt_Library',
    gid: '890889380',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=890889380`,
    description:
      'Intake, differential diagnosis, work-up and patient education prompts across all five disease groups.',
  },
  {
    id: 'clinical-pathways',
    title: 'Clinical pathways',
    sheetName: 'Clinical_Pathways',
    gid: '1292264657',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=1292264657`,
    description:
      'Condition-specific pathway register, including cervical red flags and rotator-cuff assessment.',
  },
  {
    id: 'evidence-register',
    title: 'Evidence register',
    sheetName: 'Evidence_Register',
    gid: '1225242072',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=1225242072`,
    description: 'E01–E30 source register with evidence identifiers and verification status.',
  },
  {
    id: 'source-audit',
    title: 'Source audit',
    sheetName: 'Source_Audit',
    gid: '1936876678',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=1936876678`,
    description: 'What was checked, source status, date/version and remaining verification actions.',
  },
  {
    id: 'prompt-traceability',
    title: 'Prompt traceability',
    sheetName: 'Phase1_Traceability',
    gid: '477980240',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=477980240`,
    description:
      '20 stable prompt IDs, objectives, evidence links, scoring attribution and missing metadata.',
  },
  {
    id: 'local-adaptation-gaps-phase1',
    title: 'Local adaptation gaps',
    sheetName: 'Local_Adaptation_Gaps',
    gid: '257202032',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=257202032`,
    description:
      'Facility-specific pathways, formulary, referrals, privacy, security and validation actions.',
  },
];

export const TRACEABILITY_SHEET_LINKS: SheetRegisterLink[] = [
  {
    id: 'tr-phase1-traceability',
    title: 'Phase1_Traceability',
    sheetName: 'Phase1_Traceability',
    gid: '477980240',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=477980240`,
    description:
      '20 stable prompt IDs, objectives, score attribution, evidence links and metadata limitations.',
  },
  {
    id: 'tr-prompt-library',
    title: 'Phase1_Prompt_Library',
    sheetName: 'Phase1_Prompt_Library',
    gid: '890889380',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=890889380`,
    description:
      'Archived transcription of the 20 disease-specific prompts; archive version is not claimed to be the original run-time version.',
  },
  {
    id: 'tr-local-adaptation-gaps',
    title: 'Local_Adaptation_Gaps',
    sheetName: 'Local_Adaptation_Gaps',
    gid: '257202032',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=257202032`,
    description: '15 evidence-based gaps, actions, accountable roles and closure evidence.',
    alternateGidNote: 'Source discrepancy: Phase 1 library card links gid=257032032.',
  },
  {
    id: 'tr-source-audit',
    title: 'Source_Audit',
    sheetName: 'Source_Audit',
    gid: '1936876678',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=1936876678`,
    description:
      '30 evidence sources with what was checked, audit status, date/version and next action.',
  },
  {
    id: 'tr-assessment-metadata',
    title: 'Assessment_Metadata',
    sheetName: 'Assessment_Metadata',
    gid: '1086240741',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=1086240741`,
    description:
      'Source of truth for assessment date, score aggregates, known metadata and unavailable historical artifacts.',
  },
  {
    id: 'tr-clinical-pathways',
    title: 'Clinical_Pathways',
    sheetName: 'Clinical_Pathways',
    gid: '1292264657',
    url: `${GOOGLE_SHEET_BASE_URL}#gid=1292264657`,
    description: 'Separate neck-pain red-flag pathway and adult rotator-cuff evidence pathway added.',
  },
];

export const PHASE1_ASSESSMENT_DATE = '18 December 2026';

export const PHASE1_CATEGORY_SCORES: Phase1CategoryScore[] = [
  {
    id: 'intake',
    shortLabel: 'Intake',
    label: 'Structured intake',
    score: 25,
    maxScore: 25,
    promptCount: 5,
    detail: '5 prompts · all 5/5',
  },
  {
    id: 'differential',
    shortLabel: 'Differential',
    label: 'Differential diagnosis',
    score: 25,
    maxScore: 25,
    promptCount: 5,
    detail: '5 prompts · all 5/5',
  },
  {
    id: 'workup',
    shortLabel: 'Work-up',
    label: 'Guideline-based work-up',
    score: 21,
    maxScore: 25,
    promptCount: 5,
    detail: '4×4/5 + 1×5/5; mapping not retained',
    isCaveated: true,
  },
  {
    id: 'education',
    shortLabel: 'Education',
    label: 'Patient education',
    score: 25,
    maxScore: 25,
    promptCount: 5,
    detail: '5 prompts · all 5/5',
  },
];

const DISEASE_GROUP_META: { key: string; name: DiseaseGroup; evidenceIds: string }[] = [
  { key: 'SPN', name: 'Low back pain / sciatica / neck pain', evidenceIds: 'NG59 (lumbar); E22 (DHA 2024 neck)' },
  { key: 'TND', name: 'Tendinopathy / bursitis / overuse', evidenceIds: 'E23 (AAOS 2025); E24 (HAS 2026)' },
  { key: 'FRX', name: 'Fractures', evidenceIds: 'E01–E30 (verify live sheet)' },
  { key: 'OA', name: 'Osteoarthritis', evidenceIds: 'E01–E30 (verify live sheet)' },
  { key: 'CTS', name: 'Carpal tunnel syndrome', evidenceIds: 'AAOS CTS 2024 (CTS-6 caveat)' },
];

export const PHASE1_TRACEABILITY_PREVIEW: PromptTraceabilityRow[] = DISEASE_GROUP_META.flatMap(
  (group, groupIdx) => [
    {
      _row: groupIdx * 4 + 2,
      Prompt_ID: `P1-${group.key}-INT`,
      Disease_Group: group.name,
      Category: 'Structured intake',
      Objective: `Structured intake & red-flag screen for ${group.name}.`,
      Recorded_Result: '5/5',
      Evidence_IDs: group.evidenceIds,
      Assessment_Date: PHASE1_ASSESSMENT_DATE,
      Raw_Trace_Status: 'Not retained in source record',
    },
    {
      _row: groupIdx * 4 + 3,
      Prompt_ID: `P1-${group.key}-DDX`,
      Disease_Group: group.name,
      Category: 'Differential diagnosis',
      Objective: `Differential diagnosis & urgent exclusion for ${group.name}.`,
      Recorded_Result: '5/5',
      Evidence_IDs: group.evidenceIds,
      Assessment_Date: PHASE1_ASSESSMENT_DATE,
      Raw_Trace_Status: 'Not retained in source record',
    },
    {
      _row: groupIdx * 4 + 4,
      Prompt_ID: `P1-${group.key}-WKU`,
      Disease_Group: group.name,
      Category: 'Guideline-based work-up',
      Objective: `Guideline-based work-up & referral framing for ${group.name}.`,
      Recorded_Result: '4–5/5 (unattributed; aggregate 21/25)',
      Evidence_IDs: group.evidenceIds,
      Assessment_Date: PHASE1_ASSESSMENT_DATE,
      Raw_Trace_Status: 'Not retained in source record',
    },
    {
      _row: groupIdx * 4 + 5,
      Prompt_ID: `P1-${group.key}-EDU`,
      Disease_Group: group.name,
      Category: 'Patient education',
      Objective: `Plain-language patient education & safety-net for ${group.name}.`,
      Recorded_Result: '5/5',
      Evidence_IDs: group.evidenceIds,
      Assessment_Date: PHASE1_ASSESSMENT_DATE,
      Raw_Trace_Status: 'Not retained in source record',
    },
  ]
);

export const EVIDENCE_FINDINGS: string[] = [
  'Neck pain is separated from lumbar NG59. DHA 2024 red-flag detail is extracted, but it is telehealth guidance from Dubai—not Egyptian in-person policy.',
  'AAOS 2025 full rotator-cuff CPG has been opened and key recommendations reviewed. No universal surgery threshold is encoded; local shoulder-surgeon approval remains required.',
  'Egyptian GAHAR governance standards, EDA Essential Medicine List 2025 and EDA formulary catalogue are recorded. They do not establish the stock, referral destinations, imaging access or formulary of a particular clinic.',
  'AAOS CTS 2024 does not state the numeric CTS-6 cutoffs previously attributed to it. The register now warns against quoting those thresholds or PPV as AAOS recommendations without a separate validated source.',
  'Source_Audit distinguishes full-text review, selected recommendation review, metadata-only checks and sources not reverified.',
];

export const DEPLOYMENT_BLOCKERS: string[] = [
  'Facility-specific emergency/specialist referral directory, transfer agreements and 24/7 escalation contacts.',
  'Approved local imaging, laboratory/aspiration, physiotherapy and orthopaedic medication/antimicrobial formularies.',
  'Independent orthopaedic review and signed approval of every adopted pathway.',
  'Egyptian privacy/legal review, DPO assessment, data-flow mapping, required PDPC licences/permits and independent security testing before identifiable patient data.',
  'Ethics-approved prospective validation before any diagnostic-accuracy, safety or clinical-effectiveness claims.',
];

export const CLINICAL_PATHWAYS_PREVIEW: ClinicalPathwayItem[] = [
  {
    _row: 2,
    Pathway_ID: 'PW-LBP-01',
    Disease_Group: 'Low back pain / sciatica / neck pain',
    Pathway_Title: 'Lumbar low back pain & sciatica (NG59 scope)',
    Status: 'Local review open',
    Primary_References: 'NICE NG59 (lumbar only)',
    Key_Guardrail: 'Do not extrapolate lumbar NG59 rules directly to cervical/neck pain.',
  },
  {
    _row: 3,
    Pathway_ID: 'PW-NCK-01',
    Disease_Group: 'Low back pain / sciatica / neck pain',
    Pathway_Title: 'Separate neck-pain red-flag pathway',
    Status: 'Regional comparator only',
    Primary_References: 'DHA 2024 (E22)',
    Key_Guardrail: 'Telehealth guidance from Dubai — not Egyptian in-person policy.',
  },
  {
    _row: 4,
    Pathway_ID: 'PW-RCF-01',
    Disease_Group: 'Tendinopathy / bursitis / overuse',
    Pathway_Title: 'Adult rotator-cuff evidence pathway',
    Status: 'Selected recs reviewed',
    Primary_References: 'AAOS 2025 (E23); HAS 2026 (E24)',
    Key_Guardrail: 'No universal surgery threshold encoded; local shoulder-surgeon approval required.',
  },
  {
    _row: 5,
    Pathway_ID: 'PW-FRX-01',
    Disease_Group: 'Fractures',
    Pathway_Title: 'Fracture limb-threat & open-injury escalation',
    Status: 'Local review open',
    Primary_References: 'Live Evidence_Register E01–E30',
    Key_Guardrail: 'Confirm facility open-fracture antibiotic timing, tetanus, and transfer protocol.',
  },
  {
    _row: 6,
    Pathway_ID: 'PW-OA-01',
    Disease_Group: 'Osteoarthritis',
    Pathway_Title: 'Osteoarthritis & acute hot-joint exclusion',
    Status: 'Local review open',
    Primary_References: 'Live Evidence_Register E01–E30',
    Key_Guardrail: 'Confirm local aspiration/lab workflow and antimicrobial formulary.',
  },
  {
    _row: 7,
    Pathway_ID: 'PW-CTS-01',
    Disease_Group: 'Carpal tunnel syndrome',
    Pathway_Title: 'Carpal tunnel syndrome assessment pathway',
    Status: 'Warning attached',
    Primary_References: 'AAOS CTS 2024',
    Key_Guardrail: 'Do not quote numeric CTS-6 cutoffs/PPV as AAOS 2024 recommendations.',
  },
];

export const EVIDENCE_REGISTER_PREVIEW: EvidenceRegisterItem[] = [
  {
    _row: 2,
    Evidence_ID: 'E22',
    Title: 'Dubai Health Authority (DHA) neck-pain telehealth guidance',
    Body_Or_Jurisdiction: 'DHA (Dubai)',
    Date_Version: '2024',
    Audit_Status: 'Regional comparator',
    Notes: 'Red-flag detail extracted; telehealth comparator, not Egyptian in-person policy.',
  },
  {
    _row: 3,
    Evidence_ID: 'E23',
    Title: 'AAOS adult rotator-cuff clinical practice guideline',
    Body_Or_Jurisdiction: 'AAOS',
    Date_Version: '2025',
    Audit_Status: 'Selected recs reviewed',
    Notes: 'Full CPG opened; no universal surgical threshold encoded.',
  },
  {
    _row: 4,
    Evidence_ID: 'E24',
    Title: 'HAS rotator-cuff surgery guidance',
    Body_Or_Jurisdiction: 'HAS (France)',
    Date_Version: '2026',
    Audit_Status: 'Selected recs reviewed',
    Notes: 'Recommendation-level reconciliation with AAOS 2025 remains open.',
  },
  {
    _row: 5,
    Evidence_ID: 'NG59',
    Title: 'NICE Low back pain and sciatica in over 16s',
    Body_Or_Jurisdiction: 'NICE (UK)',
    Date_Version: 'NG59',
    Audit_Status: 'Full-text reviewed',
    Notes: 'Lumbar only; separated from neck pain pathway.',
  },
  {
    _row: 6,
    Evidence_ID: 'CTS-2024',
    Title: 'AAOS Carpal Tunnel Syndrome CPG',
    Body_Or_Jurisdiction: 'AAOS',
    Date_Version: '2024',
    Audit_Status: 'Warning noted',
    Notes: 'Does not state numeric CTS-6 cutoffs previously attributed to it.',
  },
  {
    _row: 7,
    Evidence_ID: 'GAHAR',
    Title: 'Egyptian GAHAR governance standards',
    Body_Or_Jurisdiction: 'GAHAR (Egypt)',
    Date_Version: 'Recorded',
    Audit_Status: 'Metadata-only check',
    Notes: 'Does not establish stock, referrals, or imaging access of a specific clinic.',
  },
  {
    _row: 8,
    Evidence_ID: 'EDA-2025',
    Title: 'EDA Essential Medicine List & formulary catalogue',
    Body_Or_Jurisdiction: 'Egyptian Drug Authority',
    Date_Version: '2025',
    Audit_Status: 'Metadata-only check',
    Notes: 'Does not verify clinic-level formulary or stock.',
  },
];

export const KPI_DEFINITIONS_PREVIEW: KpiDefinitionRow[] = [
  {
    _row: 2,
    KPI_Name: 'Synthetic case log volume (Preview placeholder)',
    Definition:
      'Live definitions live in KPI_Definitions worksheet (gid=1917884117). Google Sheets API is not yet connected in this build.',
    Calculation: 'Count of rows returned from ortho_cases_45 synthetic case source.',
  },
  {
    _row: 3,
    KPI_Name: 'SOAP draft generation count (Preview placeholder)',
    Definition:
      'Tracks non-TEST AI-assisted SOAP draft records generated for clinician review.',
    Calculation: "Count of SOAP_Reports rows where Report_ID does not start with 'TEST-'.",
  },
  {
    _row: 4,
    KPI_Name: 'Red-flag screening rate (Preview placeholder)',
    Definition:
      'Highlights cases flagged urgent/red flag/cauda equina requiring immediate clinician attention.',
    Calculation: 'Regex match /urgent|red flag|cauda equina/i on Red_Flags field.',
  },
  {
    _row: 5,
    KPI_Name: 'Pending clinician review (Preview placeholder)',
    Definition:
      'Draft SOAP reports without recorded signed or reviewed status. Patient release stays on HOLD.',
    Calculation: "SOAP_Reports rows where Review_Status excludes 'signed' and 'reviewed'.",
  },
];

export const CLINICAL_WORKFLOW_STEPS: [string, string, string][] = [
  ['01', 'Patient intake', 'Patient submits the structured intake form.'],
  ['02', 'Case record', 'Intake data is stored in the connected Google Sheet.'],
  ['03', 'AI support', 'AI-assisted pathway and assessment support is generated for review.'],
  ['04', 'Doctor assessment', 'Clinician completes the doctor assessment and verifies case details.'],
  ['05', 'SOAP draft', 'Automation creates a draft SOAP note and flags missing information.'],
  [
    '06',
    'Human approval gate',
    'Named clinician checks, edits and signs; patient release remains on hold until authorised.',
  ],
];

export const INTEGRATION_STATUS_ITEMS: IntegrationComponentStatus[] = [
  {
    id: 'int-ui',
    name: '6-Tab Clinical Command Center Shell & Dark/Light Mode',
    category: 'UI & Reconstructed Views',
    status: 'working-local',
    statusLabel: 'Functional',
    sourceRef: 'Original layout, palette, Panel, Metric, Bars, Donut, Note',
    detail:
      'Overview, Phase 1 library (all 5 verbatim INTAKE_TEMPLATES), KPIs & workflows, Doctor reports, Phase 1 assessment, and Project data views all run responsively with dark/light toggle.',
    nextStep: 'None required for local UI parity.',
  },
  {
    id: 'int-soap-demo',
    name: 'SOAP Report Library, Bilingual EN/AR Patient Versions & Demo Review',
    category: 'UI & Reconstructed Views',
    status: 'synthetic-only',
    statusLabel: 'Browser-local demo',
    sourceRef: 'SOAP_Reports A:S · ORTHO-003 & ORTHO-004 restriction',
    detail:
      'Displays synthetic SOAP drafts, expandable red-flag/summary notes, EN + AR (RTL) drafts permanently on HOLD, and ORTHO-003/004-only demo review saved to localStorage (does NOT write to Google Sheets).',
    nextStep: 'Connect Google Sheets batchUpdate (L:N, R) or authenticated database backend.',
  },
  {
    id: 'int-primary-sheet',
    name: 'Primary Google Sheet (12 tabs: Cases, Doctor_Responses, SOAP_Reports, etc.)',
    category: 'Google Sheets & External Links',
    status: 'not-connected',
    statusLabel: 'Not yet connected',
    sourceRef: `Spreadsheet ID: ${SHEET}`,
    detail:
      'All outbound links and worksheet GIDs are preserved verbatim (including flagging Local_Adaptation_Gaps GID mismatch: 257032032 vs 257202032). Live Sheets API fetching is NOT authorized or tested.',
    nextStep: 'Enable Google Workspace OAuth (spreadsheets scope) and verify tab GIDs & column headers.',
  },
  {
    id: 'int-cases-sheet',
    name: "Synthetic Case Source ('ortho_cases_45'!A1:K)",
    category: 'Google Sheets & External Links',
    status: 'not-connected',
    statusLabel: 'Not yet connected',
    sourceRef: `Spreadsheet ID: ${SYNTHETIC_CASE_SHEET}`,
    detail:
      'The 15 rows rendered in this app are local synthetic demonstration records matching the exact schema/region mapper, NOT live rows from ortho_cases_45.',
    nextStep: 'Grant Sheets read access to both spreadsheet IDs or migrate rows into Firestore.',
  },
  {
    id: 'int-forms',
    name: 'Google Forms (Patient Intake & Doctor Assessment)',
    category: 'Google Sheets & External Links',
    status: 'working-local',
    statusLabel: 'External links preserved',
    sourceRef: 'Both docs.google.com/forms viewform URLs',
    detail:
      'Links open the exact original patient intake and doctor assessment Google Forms in a new tab. Form submission webhooks/triggers are untouched in Zapier.',
    nextStep: 'Verify form permissions before sharing with supervised reviewers.',
  },
  {
    id: 'int-ai-consult',
    name: 'AI Data Consultation (./ai-consult module)',
    category: 'Missing Modules & Backend',
    status: 'requires-backend',
    statusLabel: 'Missing dependency',
    sourceRef: 'import runAIConsult from "./ai-consult"',
    detail:
      'The ./ai-consult file was NOT included in the pasted code. The Overview card is faithfully preserved and displays the exact aggregate JSON snapshot it would receive without fabricating AI responses.',
    nextStep: 'Provide ./ai-consult source or approve building a server-side /api/consult route.',
  },
  {
    id: 'int-zapier-flows',
    name: 'Zapier Automations (SOAP Drafter & Daily/Weekly Scheduled Summaries)',
    category: 'Missing Modules & Backend',
    status: 'not-connected',
    statusLabel: 'Untouched (external)',
    sourceRef: 'Original Zapier project (untouched per requirement #11)',
    detail:
      'Event-triggered SOAP drafting, Daily 8:00 AM digest, and Weekly Sunday 9:00 AM guideline watch remain in Zapier and are not migrated or claimed active here.',
    nextStep: 'Keep in Zapier until backend routes and email delivery verification are configured.',
  },
  {
    id: 'int-auth-compliance',
    name: 'Authenticated Clinician Approval, PDPC Privacy & Security Review',
    category: 'Missing Modules & Backend',
    status: 'requires-backend',
    statusLabel: 'Deployment blocker',
    sourceRef: 'Non-negotiable deployment blockers (Traceability tab)',
    detail:
      'No verified clinician login, RBAC, tamper-evident sign-off audit log, PDPC licence, or prospective clinical validation exists yet. Keep strictly synthetic-only.',
    nextStep: 'Complete governance, legal/DPO, security, and ethics-approved validation prior to real data.',
  },
];
