export type DashboardView =
  | 'overview'
  | 'patients'
  | 'reports'
  | 'prescriptions'
  | 'favourites'
  | 'consultation'
  | 'intake'
  | 'scheduling'
  | 'followups'
  | 'guidelines'
  | 'prompts'
  | 'analytics'
  | 'library'
  | 'staff'
  | 'settings';

export type DiseaseGroup =
  | 'Low back pain / sciatica / neck pain'
  | 'Tendinopathy / bursitis / overuse'
  | 'Fractures'
  | 'Osteoarthritis'
  | 'Carpal tunnel syndrome';

export type AnatomicalRegion =
  | 'Knee'
  | 'Hip'
  | 'Shoulder'
  | 'Elbow'
  | 'Hand / wrist'
  | 'Lower leg / ankle'
  | 'Neck'
  | 'Back / spine'
  | 'Leg'
  | 'Other';

export interface IntakeSection {
  title: string;
  items: string[];
  isRedFlag?: boolean;
}

export interface IntakeTemplate {
  id: 'back' | 'tendon' | 'fracture' | 'oa' | 'cts';
  name: string;
  diagnosisMatch: string;
  guardrailNote: string;
  sections: IntakeSection[];
}

export interface SyntheticCaseRecord {
  _row: number;
  Case_ID: string;
  'Patient ID': string;
  Disease_Group: DiseaseGroup;
  'Main Complaint': string;
  Chief_Complaint: string;
  Diagnosis: string;
  Primary_Diagnosis: string;
  Anatomical_Region: AnatomicalRegion;
  Age: number;
  Sex: 'Male' | 'Female';
  'Visit Date': string;
  Visit_Date: string;
  Encounter_Date: string;
  'Red Flag Status': 'Flagged' | 'Indeterminate' | 'Clear';
  Red_Flag_Status: 'Flagged' | 'Indeterminate' | 'Clear';
  'Red Flag Details': string;
  Red_Flags: string;
  Synthetic_Label: 'SYNTHETIC DEMO';
}

export interface SoapReportRecord {
  _row: number;
  Report_ID: string;
  Case_ID: string;
  Generated_At: string;
  Review_Status: string;
  Red_Flag_Status: string;
  Patient_Summary: string;
  Subjective_S: string;
  Objective_O: string;
  Assessment_A: string;
  Plan_P: string;
  Missing_Information: string;
  Evidence_Notes: string;
  Patient_Version_EN: string;
  Patient_Version_AR: string;
  Patient_Version_QA: string;
  Doctor_Reviewer: string;
  Doctor_Signoff_Date: string;
  Patient_Release_Status: string;
  Release_Status?: string;
  Referral_Status?: string;
  Referral_Draft?: string;
  Referral_QA?: string;
  AI_Disclaimer: string;
}

export interface KpiDefinitionRow {
  _row: number;
  KPI_Name: string;
  Definition: string;
  Calculation: string;
}

export interface DoctorResponseRow {
  _row: number;
  Response_ID: string;
  Case_ID: string;
  Assessment_Date: string;
  Template_Used: string;
  Working_Diagnosis: string;
  Red_Flag_Assessment: string;
  Status: string;
}

export interface SheetRegisterLink {
  id: string;
  title: string;
  sheetName: string;
  gid: string;
  url: string;
  description: string;
  alternateGidNote?: string;
}

export interface Phase1CategoryScore {
  id: 'intake' | 'differential' | 'workup' | 'education';
  shortLabel: string;
  label: string;
  score: number;
  maxScore: number;
  promptCount: number;
  detail: string;
  isCaveated?: boolean;
}

export interface PromptTraceabilityRow {
  _row: number;
  Prompt_ID: string;
  Disease_Group: DiseaseGroup;
  Category: 'Structured intake' | 'Differential diagnosis' | 'Guideline-based work-up' | 'Patient education';
  Objective: string;
  Recorded_Result: string;
  Evidence_IDs: string;
  Assessment_Date: string;
  Raw_Trace_Status: string;
}

export interface ClinicalPathwayItem {
  _row: number;
  Pathway_ID: string;
  Disease_Group: DiseaseGroup;
  Pathway_Title: string;
  Status: string;
  Primary_References: string;
  Key_Guardrail: string;
}

export interface EvidenceRegisterItem {
  _row: number;
  Evidence_ID: string;
  Title: string;
  Body_Or_Jurisdiction: string;
  Date_Version: string;
  Audit_Status: string;
  Notes: string;
}

export interface LocalAdaptationGapRow {
  _row: number;
  Gap_ID: string;
  Domain: string;
  Description: string;
  Accountable_Role: string;
  Status: string;
}

export interface IntegrationComponentStatus {
  id: string;
  name: string;
  category: 'UI & Reconstructed Views' | 'Google Sheets & External Links' | 'Missing Modules & Backend';
  status: 'working-local' | 'synthetic-only' | 'not-connected' | 'requires-backend';
  statusLabel: string;
  detail: string;
  sourceRef: string;
  nextStep: string;
}
