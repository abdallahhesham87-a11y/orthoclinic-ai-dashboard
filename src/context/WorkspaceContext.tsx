import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const WORKSPACE_STORAGE_KEY = 'orthoclinic_workspace_v1';

export type AppointmentStatus = 'Scheduled' | 'Confirmed' | 'Completed' | 'Cancelled' | 'No-show';

export interface AppointmentItem {
  id: string;
  caseId: string;
  patientName: string;
  phone: string;
  doctor: string;
  reason: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  durationMin: number;
  status: AppointmentStatus;
  notes: string;
  createdAt: string;
}

export type FollowUpStatus = 'Pending' | 'Completed' | 'Missed';

export interface FollowUpItem {
  id: string;
  caseId: string;
  patientName: string;
  reason: string;
  dueDate: string; // YYYY-MM-DD
  intervalLabel: string;
  status: FollowUpStatus;
  doctorNote: string;
  completedAt?: string;
}

export interface MedicationScheduleItem {
  id: string;
  caseId: string;
  name: string;
  clinicianEnteredSchedule: string;
  purposeNote: string;
  durationNote: string;
  doctorVerified: boolean;
  addedAt: string;
}

export interface LocalPatientOverrides {
  contactPhone?: string;
  allergies?: string;
  medicalHistory?: string;
  previousComplaints?: string;
  investigationsNote?: string;
  clinicalNotes?: string;
  updatedAt?: string;
}

export interface SoapDraftVersion {
  versionId: string;
  savedAt: string;
  editorName: string;
  note: string;
  Subjective_S: string;
  Objective_O: string;
  Assessment_A: string;
  Plan_P: string;
}

export type ReferralStatus = 'HOLD — Draft' | 'Pending Clinician Review' | 'Ready to Sign (HOLD)' | 'Cancelled';
export type ReferralUrgency = 'Routine' | 'Priority' | 'Urgent (Clinician Review)';

export interface ReferralRecord {
  id: string;
  caseId: string;
  specialty: string;
  recipientClinic: string;
  urgency: ReferralUrgency;
  status: ReferralStatus;
  reason: string;
  clinicalSummary: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  isSyntheticDemo: true;
}

export interface PatientReportAttachmentFinding {
  parameter: string;
  value: string;
  referenceRange: string;
  status: string;
  note: string;
}

export interface PatientReportAttachment {
  id: string;
  caseId: string;
  reportType: 'bloodwork' | 'radiology' | 'other' | 'unreadable';
  documentTitle: string;
  sourceLabel: string;
  summary: string;
  keyFindings: PatientReportAttachmentFinding[];
  abnormalFlags: string[];
  suggestedQuestionsForClinician: string[];
  imageQualityNote: string;
  limitations: string;
  safetyNotice: string;
  attachedAt: string;
  attachedBy: string;
  identityPreservedLocally: true;
}

interface WorkspaceState {
  appointments: AppointmentItem[];
  followUps: FollowUpItem[];
  medications: MedicationScheduleItem[];
  patientOverrides: Record<string, LocalPatientOverrides>;
  soapVersions: Record<string, SoapDraftVersion[]>;
  referrals: ReferralRecord[];
  attachments: PatientReportAttachment[];
  readNotificationIds: string[];
  notifPrefs: {
    redFlags: boolean;
    pendingReviews: boolean;
    followUps: boolean;
    systemAlerts: boolean;
  };
}

function getDefaultState(): WorkspaceState {
  return {
    appointments: [],
    followUps: [],
    medications: [],
    patientOverrides: {},
    soapVersions: {},
    referrals: [],
    attachments: [],
    readNotificationIds: [],
    notifPrefs: {
      redFlags: true,
      pendingReviews: true,
      followUps: true,
      systemAlerts: true,
    },
  };
}

function loadInitialState(): WorkspaceState {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    return {
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
      followUps: Array.isArray(parsed.followUps) ? parsed.followUps : [],
      medications: Array.isArray(parsed.medications) ? parsed.medications : [],
      patientOverrides:
        parsed.patientOverrides && typeof parsed.patientOverrides === 'object'
          ? parsed.patientOverrides
          : {},
      soapVersions:
        parsed.soapVersions && typeof parsed.soapVersions === 'object' ? parsed.soapVersions : {},
      referrals: Array.isArray(parsed.referrals) ? parsed.referrals : [],
      attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
      readNotificationIds: Array.isArray(parsed.readNotificationIds)
        ? parsed.readNotificationIds
        : [],
      notifPrefs: {
        redFlags: parsed.notifPrefs?.redFlags ?? true,
        pendingReviews: parsed.notifPrefs?.pendingReviews ?? true,
        followUps: parsed.notifPrefs?.followUps ?? true,
        systemAlerts: parsed.notifPrefs?.systemAlerts ?? true,
      },
    };
  } catch {
    return getDefaultState();
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface WorkspaceContextValue {
  appointments: AppointmentItem[];
  followUps: FollowUpItem[];
  medications: MedicationScheduleItem[];
  patientOverrides: Record<string, LocalPatientOverrides>;
  soapVersions: Record<string, SoapDraftVersion[]>;
  referrals: ReferralRecord[];
  attachments: PatientReportAttachment[];
  readNotificationIds: string[];
  notifPrefs: WorkspaceState['notifPrefs'];
  addAppointment: (item: Omit<AppointmentItem, 'id' | 'createdAt'>) => AppointmentItem;
  updateAppointment: (id: string, patch: Partial<AppointmentItem>) => void;
  deleteAppointment: (id: string) => void;
  addFollowUp: (item: Omit<FollowUpItem, 'id'>) => FollowUpItem;
  updateFollowUp: (id: string, patch: Partial<FollowUpItem>) => void;
  deleteFollowUp: (id: string) => void;
  addMedication: (item: Omit<MedicationScheduleItem, 'id' | 'addedAt'>) => void;
  deleteMedication: (id: string) => void;
  savePatientOverride: (caseId: string, patch: LocalPatientOverrides) => void;
  saveSoapDraftVersion: (
    reportId: string,
    draft: Omit<SoapDraftVersion, 'versionId' | 'savedAt'>
  ) => void;
  addReferral: (
    item: Omit<ReferralRecord, 'id' | 'createdAt' | 'updatedAt' | 'isSyntheticDemo'>
  ) => ReferralRecord;
  updateReferralStatus: (id: string, status: ReferralStatus) => void;
  deleteReferral: (id: string) => void;
  addAttachment: (
    item: Omit<PatientReportAttachment, 'id' | 'attachedAt' | 'identityPreservedLocally'>
  ) => PatientReportAttachment;
  deleteAttachment: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (ids: string[]) => void;
  updateNotifPrefs: (patch: Partial<WorkspaceState['notifPrefs']>) => void;
  clearLocalWorkspace: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WorkspaceState>(loadInitialState);

  useEffect(() => {
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
      addAppointment: (item) => {
        const created: AppointmentItem = {
          ...item,
          id: uid('APT'),
          createdAt: new Date().toISOString(),
        };
        setState((prev) => ({
          ...prev,
          appointments: [created, ...prev.appointments],
        }));
        return created;
      },
      updateAppointment: (id, patch) =>
        setState((prev) => ({
          ...prev,
          appointments: prev.appointments.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        })),
      deleteAppointment: (id) =>
        setState((prev) => ({
          ...prev,
          appointments: prev.appointments.filter((a) => a.id !== id),
        })),
      addFollowUp: (item) => {
        const created: FollowUpItem = { ...item, id: uid('FU') };
        setState((prev) => ({
          ...prev,
          followUps: [created, ...prev.followUps],
        }));
        return created;
      },
      updateFollowUp: (id, patch) =>
        setState((prev) => ({
          ...prev,
          followUps: prev.followUps.map((f) => (f.id === id ? { ...f, ...patch } : f)),
        })),
      deleteFollowUp: (id) =>
        setState((prev) => ({
          ...prev,
          followUps: prev.followUps.filter((f) => f.id !== id),
        })),
      addMedication: (item) =>
        setState((prev) => ({
          ...prev,
          medications: [
            { ...item, id: uid('MED'), addedAt: new Date().toISOString() },
            ...prev.medications,
          ],
        })),
      deleteMedication: (id) =>
        setState((prev) => ({
          ...prev,
          medications: prev.medications.filter((m) => m.id !== id),
        })),
      savePatientOverride: (caseId, patch) =>
        setState((prev) => ({
          ...prev,
          patientOverrides: {
            ...prev.patientOverrides,
            [caseId]: {
              ...(prev.patientOverrides[caseId] ?? {}),
              ...patch,
              updatedAt: new Date().toISOString(),
            },
          },
        })),
      saveSoapDraftVersion: (reportId, draft) =>
        setState((prev) => {
          const existing = prev.soapVersions[reportId] ?? [];
          const next: SoapDraftVersion = {
            ...draft,
            versionId: `v${existing.length + 1}`,
            savedAt: new Date().toISOString(),
          };
          return {
            ...prev,
            soapVersions: {
              ...prev.soapVersions,
              [reportId]: [next, ...existing],
            },
          };
        }),
      markNotificationRead: (id) =>
        setState((prev) => ({
          ...prev,
          readNotificationIds: prev.readNotificationIds.includes(id)
            ? prev.readNotificationIds
            : [...prev.readNotificationIds, id],
        })),
      markAllNotificationsRead: (ids) =>
        setState((prev) => ({
          ...prev,
          readNotificationIds: Array.from(new Set([...prev.readNotificationIds, ...ids])),
        })),
      updateNotifPrefs: (patch) =>
        setState((prev) => ({
          ...prev,
          notifPrefs: { ...prev.notifPrefs, ...patch },
        })),
      addReferral: (item) => {
        const now = new Date().toISOString();
        const created: ReferralRecord = {
          ...item,
          id: uid('REF'),
          createdAt: now,
          updatedAt: now,
          isSyntheticDemo: true,
        };
        setState((prev) => ({
          ...prev,
          referrals: [created, ...prev.referrals],
        }));
        return created;
      },
      updateReferralStatus: (id, status) =>
        setState((prev) => ({
          ...prev,
          referrals: prev.referrals.map((r) =>
            r.id === id ? { ...r, status, updatedAt: new Date().toISOString() } : r
          ),
        })),
      deleteReferral: (id) =>
        setState((prev) => ({
          ...prev,
          referrals: prev.referrals.filter((r) => r.id !== id),
        })),
      addAttachment: (item) => {
        const created: PatientReportAttachment = {
          ...item,
          id: uid('ATT'),
          attachedAt: new Date().toISOString(),
          identityPreservedLocally: true,
        };
        setState((prev) => ({
          ...prev,
          attachments: [created, ...prev.attachments],
        }));
        return created;
      },
      deleteAttachment: (id) =>
        setState((prev) => ({
          ...prev,
          attachments: prev.attachments.filter((a) => a.id !== id),
        })),
      clearLocalWorkspace: () => setState(getDefaultState()),
    }),
    [state]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
