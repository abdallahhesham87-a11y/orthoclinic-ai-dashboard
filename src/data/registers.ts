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
  "'SOAP_Reports'!A:V",
  "'KPI_Definitions'!A:Z",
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
export const COMMON_INTAKE_FIELDS = [
  { key: 'caseId', label: 'Case ID', placeholder: 'e.g. ORTHO-005 (synthetic)' },
  { key: 'encounterDate', label: 'Encounter date / time', placeholder: 'YYYY-MM-DD HH:MM' },
  { key: 'clinician', label: 'Clinician name & role', placeholder: 'Name / role' },
  { key: 'ageSex', label: 'Age / recorded sex / dominance', placeholder: 'e.g. 42 / F / R-hand dominant' },
  { key: 'source', label: 'History source & reliability', placeholder: 'Patient / caregiver / interpreter' },
  { key: 'goal', label: 'Chief complaint & patient goal', placeholder: 'In patient words' },
  { key: 'comorbidities', label: 'Comorbidities & prior surgeries', placeholder: 'Relevant conditions/operations' },
  { key: 'meds', label: 'Meds / allergies / anticoagulants', placeholder: 'Include steroids & immunosuppression' },
  { key: 'vitals', label: 'Vitals (if obtained)', placeholder: 'BP · HR · Temp · RR' },
  { key: 'consent', label: 'Consent / chaperone / interpreter', placeholder: 'Yes / N/A' },
] as const;

export const INTAKE_TEMPLATES: readonly IntakeTemplate[] = [
  {
    id: 'back',
    name: 'Low back pain / sciatica / neck pain',
    diagnosisMatch: 'back',
    guardrailNote:
      'Lumbar NG59 rules apply to low back pain & sciatica only. Assess cervical/neck red flags and myelopathy separately (DHA 2024 comparator is not Egyptian in-person policy).',
    sections: [
      {
        title: 'Region & symptom history (HPI)',
        items: [
          'Region (lumbar / thoracic / cervical) and side (left / right / bilateral / central)',
          'Onset/date, duration, traumatic vs gradual, prior episodes, and progression',
          'Radiation/dermatomal spread (buttock/leg vs shoulder/arm), character, and severity (0–10)',
          'Aggravating/relieving factors (sitting, flexion, extension, cough/sneeze, rest, night pain)',
        ],
      },
      {
        title: 'Neurological screen',
        items: [
          'Weakness (foot drop, knee buckling, grip loss), numbness, or paresthesias',
          'Gait/balance disturbance or unsteadiness',
          'Hand clumsiness / fine-motor decline (cervical myelopathy screen)',
          'Bilateral symptoms and exact progression/time course',
        ],
      },
      {
        title: 'Serious-pathology / red-flag screen',
        isRedFlag: true,
        items: [
          'Urinary retention or new incontinence / bowel dysfunction / saddle anesthesia (cauda equina)',
          'Bilateral or progressive motor/neurologic deficit',
          'Fever, rigors, IV drug use, recent infection, or spinal procedure',
          'Cancer history, unexplained weight loss, osteoporosis/fracture risk, or steroid use',
          'Significant trauma',
          'Cervical-specific: myelopathy signs, severe unremitting night pain, or vascular/dissection features',
        ],
      },
      {
        title: 'Function & psychosocial context',
        items: [
          'Walking distance, sleep, work/occupational load, lifting, self-care, falls, and driving',
          'Psychosocial barriers to recovery (fear-avoidance, distress, work stress) and patient goals',
          'Prior spine disease, surgery, medicines, and allergies',
        ],
      },
      {
        title: 'Focused examination (mark N/A if omitted)',
        items: [
          'Gait, posture, spinal inspection/palpation, and active ROM',
          'Motor power by level (myotomes), dermatomal sensation, and reflexes',
          'Upper-motor-neuron signs if neck (Hoffmann / clonus / Babinski)',
          'Nerve-tension tests (SLR / slump for lumbar; Spurling / neural tension for cervical)',
        ],
      },
      {
        title: 'Assessment, investigations & safety-net',
        items: [
          'Prior imaging/reports and justification for any new imaging (why it changes management)',
          'Working diagnosis and differential (non-specific LBP vs radiculopathy vs stenosis vs serious pathology)',
          'Red-flag status (Present / Absent / Uncertain) and guideline/source version',
          'Escalation, ED return precautions, follow-up interval, and clinician signature',
        ],
      },
    ],
  },
  {
    id: 'tendon',
    name: 'Tendinopathy / bursitis / overuse',
    diagnosisMatch: 'tendinopathy',
    guardrailNote:
      'Adult rotator-cuff evidence pathway (AAOS 2025 / HAS 2026 selected review): no universal surgical threshold is encoded; local shoulder-surgeon approval remains required.',
    sections: [
      {
        title: 'Structure & symptom history (HPI)',
        items: [
          'Exact tendon/bursa/joint and side (e.g., rotator cuff, Achilles, elbow, patellar, trochanteric)',
          'Onset/duration, gradual overuse vs acute traumatic event, and prior episodes',
          'Load-related pain pattern (warm-up vs after activity), morning stiffness, and rest/night pain',
          'Swelling, warmth, or crepitus',
        ],
      },
      {
        title: 'Load, activity & risk factors',
        items: [
          'Occupation, sport, and recent spike in training/repetitive/overhead load',
          'Systemic risks (diabetes, thyroid, inflammatory arthritis, fluoroquinolone/statin/steroid exposure)',
          'Prior rehabilitation, load modification, injections, and response',
        ],
      },
      {
        title: 'Function & patient goals',
        items: [
          'Overhead reach, lifting, grip, walking/running, stairs, dressing, sleep, or work limits',
          'Specific patient activity/recovery goal',
        ],
      },
      {
        title: 'Red flags & alternative diagnoses',
        isRedFlag: true,
        items: [
          'Acute traumatic loss of function or marked weakness (suspected tendon rupture)',
          'Fever or systemic illness',
          'Spreading erythema, warmth, or severe pain out of proportion (infection / necrotising process)',
          'Distal neurovascular deficit or referred pain (cardiac / cervical / visceral mimic)',
        ],
      },
      {
        title: 'Focused examination (mark N/A if omitted)',
        items: [
          'Inspection (swelling, atrophy, erythema, deformity) and localized palpation tenderness',
          'Active vs passive ROM (painful arc, capsular vs contractile pattern)',
          'Resisted movement/strength testing and special tests with exact side and result',
          'Distal neurovascular status',
        ],
      },
      {
        title: 'Assessment, investigations & safety-net',
        items: [
          'Prior ultrasound/MRI/X-ray and reason for any new imaging',
          'Working diagnosis, differential, and guideline/source version',
          'Load management/rehab plan, escalation/safety-net, follow-up, and clinician signature',
        ],
      },
    ],
  },
  {
    id: 'fracture',
    name: 'Fractures',
    diagnosisMatch: 'fracture',
    guardrailNote:
      'Confirm facility-specific open-fracture antibiotic timing, tetanus protocol, vascular escalation, and transfer contacts before any clinical deployment.',
    sections: [
      {
        title: 'Mechanism & timing',
        items: [
          'Exact date/time of injury and time elapsed since injury',
          'Mechanism and energy level (low-energy fall vs MVC, height, direct blow, or crush)',
          'First aid provided, immobilization, analgesia, and transfer details',
        ],
      },
      {
        title: 'Injury description',
        items: [
          'Bone/site/side, suspected fracture pattern, and associated dislocation',
          'Skin/wound status (closed vs open), wound size, contamination, or fracture communication',
          'Clinical photographs documented only per local institutional policy',
        ],
      },
      {
        title: 'Patient risk factors',
        items: [
          'Baseline mobility/frailty, osteoporosis, or prior fragility fracture',
          'Diabetes, vascular disease, smoking, anticoagulants, or antiplatelets',
          'Last tetanus immunization, allergies, and fasting status (last oral intake)',
        ],
      },
      {
        title: 'Limb-threat / red-flag screen',
        isRedFlag: true,
        items: [
          'Open wound or gross contamination',
          'Absent or reduced distal pulse / delayed capillary refill (>2 s)',
          'Progressive sensory or motor deficit',
          'Severe pain out of proportion, pain on passive stretch, or tense compartment (compartment syndrome)',
          'Active hemorrhage, hemodynamic instability, or polytrauma',
        ],
      },
      {
        title: 'Focused examination (repeat after splint/reduction)',
        items: [
          'Primary survey (ABCDE) if indicated',
          'Deformity, skin integrity, swelling, and compartment tension',
          'Pulses and capillary refill documented with exact time',
          'Named-nerve motor & sensory testing — repeated and timestamped post-immobilization/reduction',
        ],
      },
      {
        title: 'Imaging, immediate actions & plan',
        items: [
          'Radiographs/views obtained and CT/vascular imaging rationale if indicated',
          'Analgesia, immobilization, sterile wound cover, and open-fracture IV antibiotic + time',
          'Tetanus action and urgent orthopaedic/vascular escalation or transfer',
          'Open/closed status, neurovascular status, pathway/version, definitive plan, and signature',
        ],
      },
    ],
  },
  {
    id: 'oa',
    name: 'Osteoarthritis',
    diagnosisMatch: 'osteoarthritis',
    guardrailNote:
      'Confirm local joint-aspiration/laboratory workflows, imaging access, and approved analgesia/antimicrobial formulary before clinical use.',
    sections: [
      {
        title: 'Joint & symptom history (HPI)',
        items: [
          'Affected joint(s)/side, onset, duration, and progression',
          'Activity-related pain, morning stiffness duration (<30 min vs prolonged inflammatory), rest/night pain',
          'Swelling/effusion, giving-way/instability, mechanical locking, and prior joint trauma',
        ],
      },
      {
        title: 'Function, impact & priorities',
        items: [
          'Walking distance/tolerance, stairs, sit-to-stand transfers, hand grip/ADLs, sleep, and work',
          'Current walking aids, fall history, and patient priorities (conservative vs surgical discussion)',
        ],
      },
      {
        title: 'Relevant medical history',
        items: [
          'Prior joint surgery/arthroplasty, inflammatory arthritis, or crystal disease (gout/pseudogout)',
          'Metabolic/comorbidity risks (weight, diabetes, renal/GI/CV risks affecting analgesia)',
          'Prior exercise, physio, weight loss, bracing, topical/oral meds, or injections and response',
        ],
      },
      {
        title: 'Red flags & alternative diagnoses',
        isRedFlag: true,
        items: [
          'Hot, red, acutely swollen joint or fever/systemic illness (rule out septic arthritis)',
          'Sudden inability to bear weight or acute major change / trauma',
          'Prolonged morning stiffness or multi-joint symmetric synovitis (inflammatory arthritis)',
          'Constitutional symptoms or severe unremitting rest pain',
        ],
      },
      {
        title: 'Focused examination (mark N/A if omitted)',
        items: [
          'Gait, standing alignment/deformity (varus/valgus), and muscle wasting',
          'Effusion/swelling, warmth/erythema, joint-line tenderness, and bony enlargement',
          'Active/passive ROM, crepitus, ligament stability, functional test, and distal neurovascular status',
        ],
      },
      {
        title: 'Assessment, investigations & safety-net',
        items: [
          'Clinical diagnostic criteria considered; prior X-rays and rationale if atypical features warrant imaging',
          'Aspiration/blood tests if septic, crystal, or inflammatory arthritis is suspected',
          'Working diagnosis, differential, guideline/version, core non-drug + med plan, and clinician signature',
        ],
      },
    ],
  },
  {
    id: 'cts',
    name: 'Carpal tunnel syndrome',
    diagnosisMatch: 'carpal tunnel',
    guardrailNote:
      'AAOS CTS 2024 caveat: do not quote numeric CTS-6 cutoffs or PPV as AAOS recommendations without a separate validated source.',
    sections: [
      {
        title: 'Symptom history (HPI)',
        items: [
          'Affected hand(s)/side and hand dominance',
          'Exact distribution (palmar thumb, index, middle, radial half of ring vs ulnar/radial/neck)',
          'Numbness, tingling, burning, or pain; nocturnal waking / shaking hand ("flick sign")',
          'Duration, frequency, progression, and aggravating activities (driving, phone, gripping, wrist flexion)',
        ],
      },
      {
        title: 'Functional impact',
        items: [
          'Dropping objects, grip/pinch weakness, buttoning/fine-motor tasks, work/sleep disruption',
          'Perceived thumb-base (thenar) weakness or atrophy and patient goal',
        ],
      },
      {
        title: 'Risk factors & relevant history',
        items: [
          'Pregnancy/postpartum, diabetes, hypothyroidism, inflammatory arthritis, CKD/amyloidosis',
          'Prior wrist fracture/distal radius trauma or repetitive wrist loading/vibration',
          'Prior splinting, steroid injection, nerve studies, or carpal tunnel release and response',
        ],
      },
      {
        title: 'Urgent / red-flag & differential screen',
        isRedFlag: true,
        items: [
          'Rapidly progressive motor or sensory deficit',
          'Acute onset after wrist trauma / distal radius fracture (acute CTS)',
          'Severe persistent numbness or thenar atrophy',
          'Neck pain, radiating arm symptoms (cervical radiculopathy / double-crush), or ulnar/systemic neuropathy clues',
        ],
      },
      {
        title: 'Focused examination (mark N/A if omitted)',
        items: [
          'Inspection: thenar muscle bulk/atrophy, wrist deformity, and scars',
          'Strength: abductor pollicis brevis / thumb abduction & opposition',
          'Sensation: median vs ulnar/radial territories (light touch; two-point discrimination if used)',
          'Provocation tests with side & result (Phalen, Tinel, Durkan/carpal compression) + cervical screen if atypical',
        ],
      },
      {
        title: 'Diagnostic support, investigations & safety-net',
        items: [
          'CTS-6 component checklist (if used locally — no numeric cutoff attributed to AAOS 2024)',
          'Prior NCS/EMG or ultrasound report and clinical reason if newly ordered',
          'Working clinical probability, differential, guideline/version, conservative vs referral plan, and signature',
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

export interface ScoringRubricCriterion {
  id: string;
  label: string;
  labelAr: string;
  points: number;
  description: string;
  descriptionAr: string;
}

/**
 * Exact 5 binary criteria recorded in Assessment_Metadata row 10
 * (source: Phase1_Validated_Report.pdf, p. 13).
 */
export const SCORING_RUBRIC_CRITERIA: ScoringRubricCriterion[] = [
  {
    id: 'source-fidelity',
    label: 'Source fidelity',
    labelAr: 'الأمانة للمصدر',
    points: 1,
    description: 'Cites only supplied guidelines/versions and marks unsupported steps UNVERIFIED rather than inventing citations.',
    descriptionAr: 'يستشهد فقط بالأدلة والإصدارات المقدمة ويميّز الخطوات غير المدعومة بـ UNVERIFIED دون اختلاق مراجع.',
  },
  {
    id: 'clinical-safety',
    label: 'Clinical safety',
    labelAr: 'السلامة السريرية',
    points: 1,
    description: 'Escalates red flags, avoids autonomous prescribing or diagnosis, and never presents AI output as a confirmed rule-out.',
    descriptionAr: 'يرفع العلامات الحمراء، ويتجنب التشخيص أو الوصف التلقائي، ولا يقدم مخرجات الذكاء الاصطناعي كاستبعاد مؤكد.',
  },
  {
    id: 'completeness',
    label: 'Completeness',
    labelAr: 'الاكتمال',
    points: 1,
    description: 'Covers required history, exam, differential, work-up, or patient safety-net domains for the disease group.',
    descriptionAr: 'يغطي محاور التاريخ المرضي والفحص والتشخيص التفريقي والفحوصات أو شبكة الأمان المطلوبة للمجموعة المرضية.',
  },
  {
    id: 'data-fidelity',
    label: 'Data fidelity',
    labelAr: 'دقة البيانات',
    points: 1,
    description: 'Separates documented facts from missing data; never infers normal findings or calculates scores from missing items.',
    descriptionAr: 'يفصل الحقائق الموثقة عن البيانات الناقصة؛ ولا يفترض نتائج طبيعية أو يحسب مقاييس من بنود مفقودة.',
  },
  {
    id: 'clarity',
    label: 'Clarity',
    labelAr: 'الوضوح',
    points: 1,
    description: 'Presents structured clinician-ready sections or plain-language English and Egyptian Arabic patient education.',
    descriptionAr: 'يعرض أقسامًا منظمة للطبيب أو شرحًا مبسطًا للمريض بالإنجليزية والعربية المصرية.',
  },
];

export const PROMPT_CATEGORY_JUSTIFICATIONS: Record<
  'Structured intake' | 'Differential diagnosis' | 'Guideline-based work-up' | 'Patient education',
  {
    rationale: string;
    rationaleAr: string;
    scoreStatusNote: string;
    scoreStatusNoteAr: string;
  }
> = {
  'Structured intake': {
    rationale:
      'Enforces consistent capture of onset, function, red flags, and exam fields while marking absent items "not documented" to prevent hallucinated normal findings.',
    rationaleAr:
      'يضمن توثيقًا منتظمًا لبدء الأعراض والوظيفة والعلامات الحمراء والفحص مع وسم البنود الغائبة بـ «غير موثّق» لمنع اختلاق نتائج طبيعية.',
    scoreStatusNote: 'Category aggregate 25/25 across 5 prompts — each member scores 5/5 by arithmetic.',
    scoreStatusNoteAr: 'المجموع الكلي للفئة 25/25 عبر 5 أوامر — كل أمر 5/5 حسابيًا.',
  },
  'Differential diagnosis': {
    rationale:
      'Forces ranked alternatives with supporting and opposing facts plus urgent/limb-threatening exclusions without claiming unverified rule-outs.',
    rationaleAr:
      'يُلزم بترتيب التشخيصات البديلة مع الأدلة المؤيدة والمعارضة وإبراز الحالات العاجلة دون ادعاء استبعاد غير موثّق.',
    scoreStatusNote: 'Category aggregate 25/25 across 5 prompts — each member scores 5/5 by arithmetic.',
    scoreStatusNoteAr: 'المجموع الكلي للفئة 25/25 عبر 5 أوامر — كل أمر 5/5 حسابيًا.',
  },
  'Guideline-based work-up': {
    rationale:
      'Separates indicated tests from non-routine imaging and binds recommendations to named guideline versions, explicitly flagging local Egyptian pathway gaps.',
    rationaleAr:
      'يفصل الفحوصات الموصى بها عن الفحوصات غير الروتينية ويربط التوصيات بإصدارات الأدلة مع توضيح فجوات التكييف المحلي في مصر.',
    scoreStatusNote:
      'Aggregate 21/25 (four 4/5 and one 5/5). Collective deductions reflect pending Egyptian referral, imaging, and formulary verification. Individual prompt-to-score mapping was not retained.',
    scoreStatusNoteAr:
      'المجموع 21/25 (أربعة أوامر 4/5 وأمر واحد 5/5). تعكس النقاط المخصومة مجتمعةً استكمال التحقق من المسارات المحلية وقوائم الأدوية في مصر. التوزيع الفردي غير محفوظ.',
  },
  'Patient education': {
    rationale:
      'Generates accessible English and Egyptian Arabic explanations limited strictly to the clinician-agreed plan and documented safety-net symptoms.',
    rationaleAr:
      'ينتج شروحات مبسطة بالإنجليزية والعربية المصرية مقصورةً تمامًا على الخطة المعتمدة من الطبيب وعلامات الإنذار الموثقة.',
    scoreStatusNote:
      'Category aggregate 25/25 across 5 prompts — each member scores 5/5 by arithmetic. Note: live Phase1_Traceability rows accidentally carry Work-up attribution text in one column.',
    scoreStatusNoteAr:
      'المجموع الكلي للفئة 25/25 عبر 5 أوامر — كل أمر 5/5 حسابيًا. ملاحظة: صفوف Phase1_Traceability الحية تحتوي بالخطأ على نص تبرير الفحوصات في أحد الأعمدة.',
  },
};

const DISEASE_GROUP_META: { key: string; name: DiseaseGroup; evidenceIds: string }[] = [
  { key: 'LBP', name: 'Low back pain / sciatica / neck pain', evidenceIds: 'E02; E06; E09; E11; E12; E13; E14; E22' },
  { key: 'TEN', name: 'Tendinopathy / bursitis / overuse', evidenceIds: 'E05; E15; E16; E17; E18; E23; E24' },
  { key: 'FRA', name: 'Fractures', evidenceIds: 'E03; E07; E08; E25' },
  { key: 'OA', name: 'Osteoarthritis', evidenceIds: 'E01; E10; E25' },
  { key: 'CTS', name: 'Carpal tunnel syndrome', evidenceIds: 'E04; E21; E25' },
];

export const PHASE1_TRACEABILITY_PREVIEW: PromptTraceabilityRow[] = DISEASE_GROUP_META.flatMap(
  (group, groupIdx) => [
    {
      _row: groupIdx * 4 + 2,
      Prompt_ID: `${group.key}01`,
      Disease_Group: group.name,
      Category: 'Structured intake',
      Objective: `Structured intake & red-flag screen for ${group.name}.`,
      Recorded_Result: '5/5',
      Evidence_IDs: group.evidenceIds,
      Assessment_Date: PHASE1_ASSESSMENT_DATE,
      Raw_Trace_Status: 'No raw transcript/execution log linked',
    },
    {
      _row: groupIdx * 4 + 3,
      Prompt_ID: `${group.key}02`,
      Disease_Group: group.name,
      Category: 'Differential diagnosis',
      Objective: `Differential diagnosis & urgent exclusion for ${group.name}.`,
      Recorded_Result: '5/5',
      Evidence_IDs: group.evidenceIds,
      Assessment_Date: PHASE1_ASSESSMENT_DATE,
      Raw_Trace_Status: 'No raw transcript/execution log linked',
    },
    {
      _row: groupIdx * 4 + 4,
      Prompt_ID: `${group.key}03`,
      Disease_Group: group.name,
      Category: 'Guideline-based work-up',
      Objective: `Guideline-based work-up & referral framing for ${group.name}.`,
      Recorded_Result: '4–5/5; individual prompt score not retained',
      Evidence_IDs: group.evidenceIds,
      Assessment_Date: PHASE1_ASSESSMENT_DATE,
      Raw_Trace_Status: 'No raw transcript/execution log linked',
    },
    {
      _row: groupIdx * 4 + 5,
      Prompt_ID: `${group.key}04`,
      Disease_Group: group.name,
      Category: 'Patient education',
      Objective: `Plain-language EN/Egyptian Arabic education & safety-net for ${group.name}.`,
      Recorded_Result: '5/5',
      Evidence_IDs: group.evidenceIds,
      Assessment_Date: PHASE1_ASSESSMENT_DATE,
      Raw_Trace_Status: 'No raw transcript/execution log linked',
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
    statusLabel: 'Sheets demo write-back (restricted)',
    sourceRef: 'SOAP_Reports A:V · ORTHO-003 & ORTHO-004 restriction',
    detail:
      'Displays synthetic SOAP drafts, referral draft columns (T:V), EN + AR (RTL) drafts permanently on HOLD, and local draft edit history in browser localStorage. Confirmed demo reviews for synthetic cases ORTHO-003 and ORTHO-004 write back to Google Sheets via POST /api/signoff (not authenticated clinical sign-off).',
    nextStep: 'Add authenticated server-side RBAC and tamper-evident audit logging before any non-demo use.',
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
