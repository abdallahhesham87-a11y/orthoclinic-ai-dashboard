export type ClinicSpecialty = 'orthopedics' | 'ophthalmology' | 'dermatology';
export type PrescriptionLang = 'en' | 'ar' | 'bilingual';
export type ClinicRole = 'physician' | 'receptionist' | 'admin';

export interface MedicationRecord {
  id: string;
  conditionId: string;
  conditionName: string;
  drugClass: string;
  tier: 'first-line' | 'alternative';
  /** International Nonproprietary Name (INN) */
  innName: string;
  /** Medical generic name (usually matches INN) */
  genericName: string;
  /** Arabic transliteration / Arabic generic name — NOT a commercial trade name */
  arabicGenericName: string;
  /** Common Egyptian trade names — NEVER fabricated; default "Not verified in Egyptian market" */
  egyptianTradeName: string;
  tradeNameVerified: boolean;
  activeIngredient: string;
  /** Brand manufacturer — NEVER fabricated; default "Not verified" */
  manufacturer: string;
  dosageForms: string[];
  strengths: string[];
  route: string;
  standardAdultDosing: string;
  frequency: string;
  duration: string;
  maxDailyDose: string;
  renalAdjustment: string;
  hepaticAdjustment: string;
  contraindications: string;
  interactions: string;
  adverseEffects: string;
  pregnancyBreastfeeding: string;
  monitoring: string;
  referenceSource: string;
  lastVerificationDate: string;
  /** Favourite metadata */
  isFavourite: boolean;
  pinned: boolean;
  scope: 'private' | 'clinic';
  useCount: number;
  defaultInstructions: string;
  defaultInstructionsAr: string;
  ramadanTimingNote?: string;
}

export interface ConditionCategory {
  id: string;
  name: string;
  nameAr: string;
  specialty: 'general' | ClinicSpecialty;
  considerations: string;
  warnings: string;
  custom?: boolean;
}

export interface PrescriptionItem {
  id: string;
  medicationId?: string;
  genericName: string;
  arabicGenericName: string;
  tradeName: string;
  strength: string;
  dosageForm: string;
  dose: string;
  route: string;
  frequency: string;
  timing: string;
  duration: string;
  quantity: string;
  instructions: string;
  instructionsAr: string;
  ramadanAlternative?: string;
}

export interface PrescriptionRecord {
  id: string;
  date: string;
  patientId: string;
  patientNameEn: string;
  patientNameAr: string;
  patientAge: string;
  patientSex: string;
  patientWeight: string;
  allergies: string;
  diagnosis: string;
  language: PrescriptionLang;
  items: PrescriptionItem[];
  generalInstructions: string;
  lifestyleAdvice: string;
  investigations: string;
  followUpDate: string;
  warningSigns: string;
  status: 'draft' | 'approved';
  approvedBy?: string;
  approvedAt?: string;
  updatedAt: string;
  ramadanModeActive?: boolean;
}

export interface LocalPatientRecord {
  id: string;
  fullNameEn: string;
  fullNameAr: string;
  dob: string;
  age: string;
  sex: 'Male' | 'Female' | 'Unspecified';
  phone: string;
  address: string;
  emergencyContact: string;
  allergies: string;
  chronicIllnesses: string;
  pastMedicalHistory: string;
  surgicalHistory: string;
  currentMedications: string;
  consultationFeeEgp: number;
  notes: string;
  /** Specialty-specific lightweight structured measurements */
  specialtyData?: {
    // Orthopedics
    rom?: string;
    rehabPlan?: string;
    imagingSummary?: string;
    functionalScore?: string;
    // Ophthalmology
    visualAcuityOD?: string;
    visualAcuityOS?: string;
    iopOD?: string;
    iopOS?: string;
    eyeDropSchedule?: string;
    // Dermatology
    skinArea?: string;
    topicalRegimen?: string;
    consentForPhotos?: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ClinicProfile {
  clinicNameEn: string;
  clinicNameAr: string;
  physicianNameEn: string;
  physicianNameAr: string;
  specialtyEn: string;
  specialtyAr: string;
  qualifications: string;
  /** Never fabricated — blank until clinician enters their real number */
  registrationNumber: string;
  addressEn: string;
  addressAr: string;
  phone: string;
  email: string;
  defaultFeeEgp: number;
  ramadanHours: string;
  ramadanWorkflowNote: string;
  regularHours: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: ClinicRole;
  title: string;
  email: string;
  active: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: ClinicRole;
  action: string;
  entity: string;
  detail: string;
}

export interface FavouriteTemplate {
  id: string;
  name: string;
  conditionId: string;
  scope: 'private' | 'clinic';
  items: PrescriptionItem[];
  generalInstructions: string;
  createdAt: string;
}

export interface VitalSignEntry {
  id: string;
  recordedAt: string;
  bpSystolic: string;
  bpDiastolic: string;
  heartRate: string;
  temperature: string;
  respiratoryRate: string;
  spo2: string;
  weightKg: string;
  heightCm: string;
  painScore: string;
  notes: string;
}

export interface BloodWorkEntry {
  id: string;
  date: string;
  testName: string;
  value: string;
  unit: string;
  referenceRange: string;
  status: 'Normal' | 'High' | 'Low' | 'Pending';
  notes: string;
}

export interface PatientClinicals {
  vitals: VitalSignEntry[];
  labs: BloodWorkEntry[];
}

