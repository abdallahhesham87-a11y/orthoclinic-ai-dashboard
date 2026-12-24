import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_CLINIC_PROFILE,
  INITIAL_CONDITIONS,
  INITIAL_LOCAL_PATIENTS,
  INITIAL_MEDICATIONS,
  INITIAL_STAFF,
} from '../data/clinicDefaults';
import { hasLocalPatientIdConflict, normalizePatientId } from '../utils/localPatientSafety';
import type {
  AuditLogEntry,
  BloodWorkEntry,
  ClinicProfile,
  ClinicRole,
  ClinicSpecialty,
  ConditionCategory,
  FavouriteTemplate,
  LocalPatientRecord,
  MedicationRecord,
  PatientClinicals,
  PrescriptionItem,
  PrescriptionRecord,
  StaffMember,
  VitalSignEntry,
} from '../types/clinic';

const STORAGE_KEY = 'orthoclinic_egypt_clinic_v1';

interface StoredClinicState {
  profile: ClinicProfile;
  ramadanMode: boolean;
  specialty: ClinicSpecialty;
  activeRole: ClinicRole;
  staff: StaffMember[];
  conditions: ConditionCategory[];
  medications: MedicationRecord[];
  templates: FavouriteTemplate[];
  prescriptions: PrescriptionRecord[];
  localPatients: LocalPatientRecord[];
  patientClinicals: Record<string, PatientClinicals>;
  auditLogs: AuditLogEntry[];
}

function loadInitialState(): StoredClinicState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredClinicState>;
      return {
        profile: { ...DEFAULT_CLINIC_PROFILE, ...(parsed.profile ?? {}) },
        ramadanMode: Boolean(parsed.ramadanMode),
        specialty: parsed.specialty ?? 'orthopedics',
        activeRole: parsed.activeRole ?? 'physician',
        staff: Array.isArray(parsed.staff) && parsed.staff.length ? parsed.staff : INITIAL_STAFF,
        conditions:
          Array.isArray(parsed.conditions) && parsed.conditions.length
            ? [
                ...parsed.conditions,
                ...INITIAL_CONDITIONS.filter(
                  (seed) => !parsed.conditions!.some((c) => c.id === seed.id)
                ),
              ]
            : INITIAL_CONDITIONS,
        medications:
          Array.isArray(parsed.medications) && parsed.medications.length
            ? [
                ...parsed.medications.map((m) => {
                  if (
                    m.egyptianTradeName === 'Not verified in Egyptian market' &&
                    !m.tradeNameVerified
                  ) {
                    const seed = INITIAL_MEDICATIONS.find((s) => s.id === m.id);
                    if (seed) {
                      return {
                        ...m,
                        egyptianTradeName: seed.egyptianTradeName,
                        tradeNameVerified: seed.tradeNameVerified,
                        manufacturer: seed.manufacturer,
                        lastVerificationDate: seed.lastVerificationDate,
                      };
                    }
                  }
                  return m;
                }),
                ...INITIAL_MEDICATIONS.filter(
                  (seed) => !parsed.medications!.some((m) => m.id === seed.id)
                ),
              ]
            : INITIAL_MEDICATIONS,
        templates: Array.isArray(parsed.templates) ? parsed.templates : [],
        prescriptions: Array.isArray(parsed.prescriptions) ? parsed.prescriptions : [],
        localPatients:
          Array.isArray(parsed.localPatients) && parsed.localPatients.length
            ? parsed.localPatients
            : INITIAL_LOCAL_PATIENTS,
        patientClinicals: parsed.patientClinicals ?? {},
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    profile: DEFAULT_CLINIC_PROFILE,
    ramadanMode: false,
    specialty: 'orthopedics',
    activeRole: 'physician',
    staff: INITIAL_STAFF,
    conditions: INITIAL_CONDITIONS,
    medications: INITIAL_MEDICATIONS,
    templates: [],
    prescriptions: [],
    localPatients: INITIAL_LOCAL_PATIENTS,
    patientClinicals: {
      'EG-DEMO-101': {
        vitals: [
          {
            id: 'vit-seed-1',
            recordedAt: '2026-12-10T09:15',
            bpSystolic: '132',
            bpDiastolic: '84',
            heartRate: '76',
            temperature: '36.7',
            respiratoryRate: '16',
            spo2: '98',
            weightKg: '84',
            heightCm: '175',
            painScore: '6',
            notes: 'Synthetic baseline visit reading',
          },
          {
            id: 'vit-seed-2',
            recordedAt: '2026-12-18T11:20',
            bpSystolic: '126',
            bpDiastolic: '80',
            heartRate: '72',
            temperature: '36.6',
            respiratoryRate: '15',
            spo2: '99',
            weightKg: '83',
            heightCm: '175',
            painScore: '4',
            notes: 'Synthetic follow-up reading after PT start',
          },
        ],
        labs: [
          {
            id: 'lab-seed-1',
            date: '2026-12-12',
            testName: 'Vitamin D (25-OH)',
            value: '21',
            unit: 'ng/mL',
            referenceRange: '30–100',
            status: 'Low',
            notes: 'Synthetic demo lab value',
          },
          {
            id: 'lab-seed-2',
            date: '2026-12-12',
            testName: 'CRP (C-Reactive Protein)',
            value: '3.2',
            unit: 'mg/L',
            referenceRange: '< 5.0',
            status: 'Normal',
            notes: 'Synthetic demo lab value',
          },
        ],
      },
    },
    auditLogs: [
      {
        id: 'audit-init',
        timestamp: new Date().toISOString(),
        actorRole: 'admin',
        action: 'Initialize demo workspace',
        entity: 'System',
        detail: 'Synthetic Egyptian clinic workspace loaded (local demo storage).',
      },
    ],
  };
}

interface ClinicContextValue {
  profile: ClinicProfile;
  ramadanMode: boolean;
  specialty: ClinicSpecialty;
  activeRole: ClinicRole;
  staff: StaffMember[];
  conditions: ConditionCategory[];
  medications: MedicationRecord[];
  templates: FavouriteTemplate[];
  prescriptions: PrescriptionRecord[];
  localPatients: LocalPatientRecord[];
  patientClinicals: Record<string, PatientClinicals>;
  auditLogs: AuditLogEntry[];
  /** Handoff queue from Favourites / Consultation / Patients into Prescription Editor */
  pendingRxItems: PrescriptionItem[];
  pendingRxPatient: Partial<PrescriptionRecord> | null;
  consumePendingRx: () => {
    items: PrescriptionItem[];
    patient: Partial<PrescriptionRecord> | null;
  };
  queueMedicationForRx: (med: MedicationRecord) => void;
  queueTemplateForRx: (tpl: FavouriteTemplate) => void;
  queuePatientForRx: (patient: Partial<PrescriptionRecord>) => void;
  /** Mutations */
  updateProfile: (patch: Partial<ClinicProfile>) => void;
  setRamadanMode: (on: boolean) => void;
  setSpecialty: (spec: ClinicSpecialty) => void;
  setActiveRole: (role: ClinicRole) => void;
  addStaffMember: (member: Omit<StaffMember, 'id'>) => void;
  updateStaffMember: (id: string, patch: Partial<StaffMember>) => void;
  removeStaffMember: (id: string) => void;
  addCondition: (cond: Omit<ConditionCategory, 'id'>) => ConditionCategory;
  saveMedication: (med: MedicationRecord) => void;
  toggleFavourite: (id: string) => void;
  togglePinned: (id: string) => void;
  incrementMedUse: (ids: string[]) => void;
  deleteMedication: (id: string) => void;
  saveTemplate: (tpl: Omit<FavouriteTemplate, 'id' | 'createdAt'>) => FavouriteTemplate;
  deleteTemplate: (id: string) => void;
  savePrescription: (rx: PrescriptionRecord) => void;
  deletePrescription: (id: string) => void;
  saveLocalPatient: (patient: LocalPatientRecord, options?: { isNew?: boolean }) => boolean;
  deleteLocalPatient: (id: string) => void;
  addVitalSign: (patientId: string, entry: Omit<VitalSignEntry, 'id'>) => void;
  deleteVitalSign: (patientId: string, entryId: string) => void;
  addBloodWork: (patientId: string, entry: Omit<BloodWorkEntry, 'id'>) => void;
  deleteBloodWork: (patientId: string, entryId: string) => void;
  logAudit: (action: string, entity: string, detail: string) => void;
  resetClinicDemoData: () => void;
}

const ClinicContext = createContext<ClinicContextValue | null>(null);

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function ClinicProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StoredClinicState>(() =>
    typeof window !== 'undefined' ? loadInitialState() : {
      profile: DEFAULT_CLINIC_PROFILE,
      ramadanMode: false,
      specialty: 'orthopedics',
      activeRole: 'physician',
      staff: INITIAL_STAFF,
      conditions: INITIAL_CONDITIONS,
      medications: INITIAL_MEDICATIONS,
      templates: [],
      prescriptions: [],
      localPatients: INITIAL_LOCAL_PATIENTS,
      patientClinicals: {},
      auditLogs: [],
    }
  );

  const [pendingRxItems, setPendingRxItems] = useState<PrescriptionItem[]>([]);
  const [pendingRxPatient, setPendingRxPatient] = useState<Partial<PrescriptionRecord> | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const appendAudit = (
    prev: StoredClinicState,
    action: string,
    entity: string,
    detail: string
  ): AuditLogEntry[] => {
    const entry: AuditLogEntry = {
      id: uid('aud'),
      timestamp: new Date().toISOString(),
      actorRole: prev.activeRole,
      action,
      entity,
      detail,
    };
    return [entry, ...prev.auditLogs].slice(0, 200);
  };

  const logAudit = useCallback((action: string, entity: string, detail: string) => {
    setState((prev) => ({
      ...prev,
      auditLogs: appendAudit(prev, action, entity, detail),
    }));
  }, []);

  const updateProfile = useCallback((patch: Partial<ClinicProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
      auditLogs: appendAudit(prev, 'Update clinic profile', 'Settings', Object.keys(patch).join(', ')),
    }));
  }, []);

  const setRamadanMode = useCallback((on: boolean) => {
    setState((prev) => ({
      ...prev,
      ramadanMode: on,
      auditLogs: appendAudit(prev, on ? 'Enable Ramadan mode' : 'Disable Ramadan mode', 'Settings', `Ramadan schedule ${on ? 'active' : 'off'}`),
    }));
  }, []);

  const setSpecialty = useCallback((spec: ClinicSpecialty) => {
    setState((prev) => ({
      ...prev,
      specialty: spec,
      auditLogs: appendAudit(prev, 'Switch specialty mode', 'Settings', spec),
    }));
  }, []);

  const setActiveRole = useCallback((role: ClinicRole) => {
    setState((prev) => ({
      ...prev,
      activeRole: role,
      auditLogs: appendAudit(prev, 'Switch demo role', 'Permissions', role),
    }));
  }, []);

  const addStaffMember = useCallback((member: Omit<StaffMember, 'id'>) => {
    setState((prev) => ({
      ...prev,
      staff: [...prev.staff, { ...member, id: uid('st') }],
      auditLogs: appendAudit(prev, 'Add staff member', 'Staff', `${member.name} (${member.role})`),
    }));
  }, []);

  const updateStaffMember = useCallback((id: string, patch: Partial<StaffMember>) => {
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      auditLogs: appendAudit(prev, 'Update staff member', 'Staff', id),
    }));
  }, []);

  const removeStaffMember = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      staff: prev.staff.filter((m) => m.id !== id),
      auditLogs: appendAudit(prev, 'Remove staff member', 'Staff', id),
    }));
  }, []);

  const addCondition = useCallback((cond: Omit<ConditionCategory, 'id'>): ConditionCategory => {
    const created: ConditionCategory = { ...cond, id: uid('cond'), custom: true };
    setState((prev) => ({
      ...prev,
      conditions: [created, ...prev.conditions],
      auditLogs: appendAudit(prev, 'Create custom condition', 'Favourites', created.name),
    }));
    return created;
  }, []);

  const saveMedication = useCallback((med: MedicationRecord) => {
    setState((prev) => {
      const exists = prev.medications.some((m) => m.id === med.id);
      const nextMeds = exists
        ? prev.medications.map((m) => (m.id === med.id ? med : m))
        : [med, ...prev.medications];
      return {
        ...prev,
        medications: nextMeds,
        auditLogs: appendAudit(
          prev,
          exists ? 'Edit medication' : 'Add medication',
          'Favourites',
          med.innName
        ),
      };
    });
  }, []);

  const toggleFavourite = useCallback((id: string) => {
    setState((prev) => {
      const target = prev.medications.find((m) => m.id === id);
      return {
        ...prev,
        medications: prev.medications.map((m) =>
          m.id === id ? { ...m, isFavourite: !m.isFavourite } : m
        ),
        auditLogs: appendAudit(
          prev,
          target?.isFavourite ? 'Remove favourite' : 'Add favourite',
          'Favourites',
          target?.innName ?? id
        ),
      };
    });
  }, []);

  const togglePinned = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      medications: prev.medications.map((m) =>
        m.id === id ? { ...m, pinned: !m.pinned } : m
      ),
    }));
  }, []);

  const incrementMedUse = useCallback((ids: string[]) => {
    const set = new Set(ids.filter(Boolean));
    if (set.size === 0) return;
    setState((prev) => ({
      ...prev,
      medications: prev.medications.map((m) =>
        set.has(m.id) ? { ...m, useCount: m.useCount + 1 } : m
      ),
    }));
  }, []);

  const deleteMedication = useCallback((id: string) => {
    setState((prev) => {
      const target = prev.medications.find((m) => m.id === id);
      return {
        ...prev,
        medications: prev.medications.filter((m) => m.id !== id),
        auditLogs: appendAudit(prev, 'Delete medication', 'Favourites', target?.innName ?? id),
      };
    });
  }, []);

  const saveTemplate = useCallback(
    (tpl: Omit<FavouriteTemplate, 'id' | 'createdAt'>): FavouriteTemplate => {
      const created: FavouriteTemplate = {
        ...tpl,
        id: uid('tpl'),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        templates: [created, ...prev.templates],
        auditLogs: appendAudit(prev, 'Save prescription template', 'Favourites', created.name),
      }));
      return created;
    },
    []
  );

  const deleteTemplate = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      templates: prev.templates.filter((t) => t.id !== id),
      auditLogs: appendAudit(prev, 'Delete template', 'Favourites', id),
    }));
  }, []);

  const savePrescription = useCallback((rx: PrescriptionRecord) => {
    setState((prev) => {
      const exists = prev.prescriptions.some((p) => p.id === rx.id);
      const next = exists
        ? prev.prescriptions.map((p) => (p.id === rx.id ? rx : p))
        : [rx, ...prev.prescriptions];
      return {
        ...prev,
        prescriptions: next,
        auditLogs: appendAudit(
          prev,
          rx.status === 'approved' ? 'Approve prescription' : exists ? 'Update prescription draft' : 'Create prescription draft',
          'Prescriptions',
          `${rx.id} · ${rx.patientNameEn || rx.patientId || 'Unassigned'} (${rx.items.length} item(s))`
        ),
      };
    });
  }, []);

  const deletePrescription = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      prescriptions: prev.prescriptions.filter((p) => p.id !== id),
      auditLogs: appendAudit(prev, 'Delete prescription', 'Prescriptions', id),
    }));
  }, []);

  const saveLocalPatient = useCallback(
    (patient: LocalPatientRecord, options?: { isNew?: boolean }): boolean => {
      const normalizedId = normalizePatientId(patient.id);
      if (!normalizedId) return false;
      if (options?.isNew && hasLocalPatientIdConflict(state.localPatients, patient.id)) {
        return false;
      }
      setState((prev) => {
        const conflict = hasLocalPatientIdConflict(prev.localPatients, patient.id);
        if (options?.isNew && conflict) {
          return prev;
        }
        const exists = prev.localPatients.some((p) => normalizePatientId(p.id) === normalizedId);
        const trimmedPatient: LocalPatientRecord = { ...patient, id: patient.id.trim() };
        const next = exists
          ? prev.localPatients.map((p) =>
              normalizePatientId(p.id) === normalizedId ? trimmedPatient : p
            )
          : [trimmedPatient, ...prev.localPatients];
        return {
          ...prev,
          localPatients: next,
          auditLogs: appendAudit(
            prev,
            exists ? 'Update patient record' : 'Register patient',
            'Patients',
            `${trimmedPatient.id} · ${trimmedPatient.fullNameEn || trimmedPatient.fullNameAr}`
          ),
        };
      });
      return true;
    },
    [state.localPatients]
  );

  const deleteLocalPatient = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      localPatients: prev.localPatients.filter((p) => p.id !== id),
      auditLogs: appendAudit(prev, 'Delete local patient', 'Patients', id),
    }));
  }, []);

  const queueMedicationForRx = useCallback((med: MedicationRecord) => {
    const item: PrescriptionItem = {
      id: uid('rxi'),
      medicationId: med.id,
      genericName: med.genericName,
      arabicGenericName: med.arabicGenericName,
      tradeName: med.tradeNameVerified ? med.egyptianTradeName : '',
      strength: med.strengths[0] ?? '',
      dosageForm: med.dosageForms[0] ?? '',
      dose: '',
      route: med.route,
      frequency: med.frequency,
      timing: '',
      duration: med.duration,
      quantity: '',
      instructions: med.defaultInstructions,
      instructionsAr: med.defaultInstructionsAr,
      ramadanAlternative: med.ramadanTimingNote,
    };
    setPendingRxItems((prev) => [...prev, item]);
  }, []);

  const queueTemplateForRx = useCallback((tpl: FavouriteTemplate) => {
    setPendingRxItems((prev) => [
      ...prev,
      ...tpl.items.map((it) => ({ ...it, id: uid('rxi') })),
    ]);
  }, []);

  const queuePatientForRx = useCallback((patient: Partial<PrescriptionRecord>) => {
    setPendingRxPatient(patient);
  }, []);

  const consumePendingRx = useCallback(() => {
    const items = pendingRxItems;
    const patient = pendingRxPatient;
    if (items.length) setPendingRxItems([]);
    if (patient) setPendingRxPatient(null);
    return { items, patient };
  }, [pendingRxItems, pendingRxPatient]);

  const addVitalSign = useCallback((patientId: string, entry: Omit<VitalSignEntry, 'id'>) => {
    setState((prev) => {
      const existing = prev.patientClinicals[patientId] ?? { vitals: [], labs: [] };
      return {
        ...prev,
        patientClinicals: {
          ...prev.patientClinicals,
          [patientId]: {
            ...existing,
            vitals: [{ ...entry, id: uid('vit') }, ...existing.vitals],
          },
        },
        auditLogs: appendAudit(prev, 'Record vital signs', 'Vitals', patientId),
      };
    });
  }, []);

  const deleteVitalSign = useCallback((patientId: string, entryId: string) => {
    setState((prev) => {
      const existing = prev.patientClinicals[patientId] ?? { vitals: [], labs: [] };
      return {
        ...prev,
        patientClinicals: {
          ...prev.patientClinicals,
          [patientId]: {
            ...existing,
            vitals: existing.vitals.filter((v) => v.id !== entryId),
          },
        },
      };
    });
  }, []);

  const addBloodWork = useCallback((patientId: string, entry: Omit<BloodWorkEntry, 'id'>) => {
    setState((prev) => {
      const existing = prev.patientClinicals[patientId] ?? { vitals: [], labs: [] };
      return {
        ...prev,
        patientClinicals: {
          ...prev.patientClinicals,
          [patientId]: {
            ...existing,
            labs: [{ ...entry, id: uid('lab') }, ...existing.labs],
          },
        },
        auditLogs: appendAudit(prev, 'Add blood work result', 'Labs', `${patientId}: ${entry.testName}`),
      };
    });
  }, []);

  const deleteBloodWork = useCallback((patientId: string, entryId: string) => {
    setState((prev) => {
      const existing = prev.patientClinicals[patientId] ?? { vitals: [], labs: [] };
      return {
        ...prev,
        patientClinicals: {
          ...prev.patientClinicals,
          [patientId]: {
            ...existing,
            labs: existing.labs.filter((l) => l.id !== entryId),
          },
        },
      };
    });
  }, []);

  const resetClinicDemoData = useCallback(() => {
    setState({
      profile: DEFAULT_CLINIC_PROFILE,
      ramadanMode: false,
      specialty: 'orthopedics',
      activeRole: 'physician',
      staff: INITIAL_STAFF,
      conditions: INITIAL_CONDITIONS,
      medications: INITIAL_MEDICATIONS,
      templates: [],
      prescriptions: [],
      localPatients: INITIAL_LOCAL_PATIENTS,
      patientClinicals: {},
      auditLogs: [
        {
          id: uid('aud'),
          timestamp: new Date().toISOString(),
          actorRole: 'admin',
          action: 'Reset demo data',
          entity: 'System',
          detail: 'Local clinic demo records restored to defaults.',
        },
      ],
    });
  }, []);

  return (
    <ClinicContext.Provider
      value={{
        ...state,
        pendingRxItems,
        pendingRxPatient,
        consumePendingRx,
        queueMedicationForRx,
        queueTemplateForRx,
        queuePatientForRx,
        updateProfile,
        setRamadanMode,
        setSpecialty,
        setActiveRole,
        addStaffMember,
        updateStaffMember,
        removeStaffMember,
        addCondition,
        saveMedication,
        toggleFavourite,
        togglePinned,
        incrementMedUse,
        deleteMedication,
        saveTemplate,
        deleteTemplate,
        savePrescription,
        deletePrescription,
        saveLocalPatient,
        deleteLocalPatient,
        addVitalSign,
        deleteVitalSign,
        addBloodWork,
        deleteBloodWork,
        logAudit,
        resetClinicDemoData,
      }}
    >
      {children}
    </ClinicContext.Provider>
  );
}

export function useClinic() {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used within ClinicProvider');
  return ctx;
}
