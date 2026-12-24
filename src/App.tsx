import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { AppShell, type AppNotification, type SearchHit } from './components/AppShell';
import { ConsentTermsModal } from './components/ConsentTermsModal';
import { ConsultationView } from './components/ConsultationView';
import { FavouritesView } from './components/FavouritesView';
import { FollowupsView } from './components/FollowupsView';
import { GuidelinesView } from './components/GuidelinesView';
import { LibraryView } from './components/LibraryView';
import { OverviewView } from './components/OverviewView';
import { PatientsView } from './components/PatientsView';
import { Phase1LibraryView } from './components/Phase1LibraryView';
import { PrescriptionsView } from './components/PrescriptionsView';
import { PromptsView } from './components/PromptsView';
import { ReportsView } from './components/ReportsView';
import { SchedulingView } from './components/SchedulingView';
import { SettingsView } from './components/SettingsView';
import { StaffPermissionsView } from './components/StaffPermissionsView';
import { ClinicProvider, useClinic } from './context/ClinicContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import {
  fetchDashboardData,
  fetchPersistentNotifications,
  fetchSheetMeta,
  markPersistentNotificationsRead,
  postSignoff,
  type CreateCaseInput,
  type CreateCaseResponse,
  type DashboardData,
  type PersistentNotification,
  type SheetMeta,
  type SheetRow,
} from './lib/api';
import { Lock, ShieldCheck } from 'lucide-react';
import type { DashboardView } from './types/ortho';
import { clean } from './utils/formatters';
import { isExplicitRedFlagRow } from './utils/privacy';
import { buildUnifiedPatientRegistry } from './utils/patientRegistry';
import { normalizePatientId } from './utils/localPatientSafety';
import {
  canAccessView,
  canViewPatientName,
  getRequiredRoleLabel,
  getRoleLabel,
  maskPatientName,
} from './utils/permissions';

const THEME_STORAGE_KEY = 'orthoclinic_theme_v1';
const TERMS_ACCEPTED_KEY = 'orthoclinic_terms_accepted_v1';
const DEFAULT_CASES_TAB = 'orthopedic_clinic_43_redflags';

const VALID_VIEWS: DashboardView[] = [
  'overview',
  'patients',
  'reports',
  'prescriptions',
  'favourites',
  'consultation',
  'intake',
  'scheduling',
  'followups',
  'guidelines',
  'prompts',
  'analytics',
  'library',
  'staff',
  'settings',
];

const LEGACY_VIEW_MAP: Record<string, DashboardView> = {
  phase1: 'intake',
  operations: 'analytics',
  traceability: 'library',
};

function resolveViewParam(raw: string | null): DashboardView {
  if (!raw) return 'overview';
  if (VALID_VIEWS.includes(raw as DashboardView)) return raw as DashboardView;
  if (raw in LEGACY_VIEW_MAP) return LEGACY_VIEW_MAP[raw];
  return 'overview';
}

function getInitialView(): DashboardView {
  if (typeof window === 'undefined') return 'overview';
  return resolveViewParam(new URLSearchParams(window.location.search).get('view'));
}

function getInitialReportId(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('report') ?? '';
}

function getInitialCaseId(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('case') ?? '';
}

function OrthoClinicInner() {
  const { isAr, t } = useLanguage();
  const { followUps, readNotificationIds, notifPrefs, markNotificationRead, markAllNotificationsRead } =
    useWorkspace();
  const { localPatients, medications, prescriptions, activeRole, setActiveRole } = useClinic();

  const [view, setViewState] = useState<DashboardView>(getInitialView);
  const [reportId, setReportIdState] = useState<string>(getInitialReportId);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(getInitialCaseId);
  const [selectedLocalPatientId, setSelectedLocalPatientId] = useState<string>('');
  const [preferredPatientTab, setPreferredPatientTab] = useState<'local' | 'sheets' | undefined>(undefined);
  const [schedulePrefill, setSchedulePrefill] = useState<{ caseId: string; patientName: string; reason?: string } | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      // Default to dark navy/teal brand identity when unset
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [termsAccepted, setTermsAccepted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(TERMS_ACCEPTED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [termsManualOpen, setTermsManualOpen] = useState(false);

  const handleAcceptTerms = () => {
    setTermsAccepted(true);
    setTermsManualOpen(false);
    try {
      window.localStorage.setItem(TERMS_ACCEPTED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const [clinicData, setClinicData] = useState<DashboardData | null>(null);
  const [persistentNotifications, setPersistentNotifications] = useState<PersistentNotification[]>([]);
  const [sheetMeta, setSheetMeta] = useState<SheetMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const handlePopState = () => {
      setViewState(getInitialView());
      setReportIdState(getInitialReportId());
      setSelectedPatientId(getInitialCaseId());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const syncUrl = useCallback(
    (nextView: DashboardView, nextReportId: string, nextCaseId: string, push: boolean) => {
      try {
        const params = new URLSearchParams(window.location.search);
        params.set('view', nextView);
        if (nextView === 'reports' && nextReportId) params.set('report', nextReportId);
        else params.delete('report');
        if (nextView === 'patients' && nextCaseId) params.set('case', nextCaseId);
        else params.delete('case');
        const nextUrl = `${window.location.pathname}?${params.toString()}`;
        if (push) window.history.pushState({}, '', nextUrl);
        else window.history.replaceState({}, '', nextUrl);
      } catch {
        // Ignore history restrictions
      }
    },
    []
  );

  const loadData = useCallback(async (refresh = false) => {
    setLoading(true);
    setError('');
    try {
      const [dataResult, metaResult] = await Promise.allSettled([
        fetchDashboardData(refresh),
        fetchSheetMeta(refresh),
      ]);

      if (dataResult.status === 'rejected') {
        setConnected(false);
        setError(
          dataResult.reason instanceof Error
            ? dataResult.reason.message
            : 'Could not load live Google Sheets data.'
        );
        return;
      }

      setClinicData(dataResult.value);
      setConnected(true);
      if (metaResult.status === 'fulfilled') setSheetMeta(metaResult.value);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPersistentAlerts = useCallback(async () => {
    try {
      const res = await fetchPersistentNotifications(activeRole);
      setPersistentNotifications(res.notifications);
    } catch {
      // Keep UI functional if backend notifications endpoint is unavailable
    }
  }, [activeRole]);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    void loadPersistentAlerts();
  }, [loadPersistentAlerts]);

  const handleMarkNotificationRead = useCallback(
    (id: string) => {
      markNotificationRead(id);
      if (id.startsWith('RF-')) {
        setPersistentNotifications((prev) =>
          prev.map((n) => (n.eventId === id ? { ...n, isRead: true } : n))
        );
        void markPersistentNotificationsRead([id], activeRole);
      }
    },
    [markNotificationRead, activeRole]
  );

  const handleMarkAllNotificationsRead = useCallback(
    (ids: string[]) => {
      markAllNotificationsRead(ids);
      const rfIds = ids.filter((id) => id.startsWith('RF-'));
      if (rfIds.length > 0) {
        const idSet = new Set(rfIds);
        setPersistentNotifications((prev) =>
          prev.map((n) => (idSet.has(n.eventId) ? { ...n, isRead: true } : n))
        );
        void markPersistentNotificationsRead(rfIds, activeRole);
      }
    },
    [markAllNotificationsRead, activeRole]
  );

  const handleSubmitDemoReview = async (report: SheetRow, reviewerName: string) => {
    await postSignoff({
      reportId: String(report.Report_ID ?? '').trim(),
      reviewer: reviewerName.trim(),
      attested: true,
    });
    await loadData(true);
  };

  const navigate = (next: DashboardView) => {
    setViewState(next);
    if (next !== 'reports') setReportIdState('');
    syncUrl(next, next === 'reports' ? reportId : '', next === 'patients' ? selectedPatientId : '', true);
  };

  const selectReport = (id: string) => {
    setReportIdState(id);
    syncUrl('reports', id, '', false);
  };

  const openReport = (id: string) => {
    setReportIdState(id);
    setViewState('reports');
    syncUrl('reports', id, '', true);
  };

  const gids = sheetMeta?.gids ?? {};
  const casesTab = sheetMeta?.casesTab || DEFAULT_CASES_TAB;

  // Live derived notifications (zero fake alerts)
  const notifications = useMemo<AppNotification[]>(() => {
    const items: AppNotification[] = [];
    const reports = Array.isArray(clinicData?.reports) ? clinicData.reports : [];
    const patients = Array.isArray(clinicData?.patients) ? clinicData.patients : [];
    const doctors = Array.isArray(clinicData?.doctors) ? clinicData.doctors : [];

    if (notifPrefs.systemAlerts && clinicData?.casesWarning) {
      items.push({
        id: 'sys-cases-warning',
        type: 'system',
        title: isAr ? 'تعذّر قراءة قاعدة الحالات' : 'Cases workbook unreachable',
        detail: clinicData.casesWarning,
        actionView: 'settings',
      });
    }

    if (notifPrefs.systemAlerts && clinicData) {
      const registry = buildUnifiedPatientRegistry(patients, doctors, reports);
      registry.duplicates.reports.forEach((dup) => {
        const firstReportId = dup.reportIds[0] || '';
        items.push({
          id: `dup-soap-${dup.normalizedId}`,
          type: 'review',
          title: isAr
            ? `تقارير SOAP مكررة للحالة: ${dup.displayId}`
            : `Duplicate SOAP reports for ${dup.displayId}`,
          detail: `${dup.count} reports: ${dup.reportIds.join(', ')}`,
          actionView: 'reports',
          reportId: firstReportId || undefined,
          patientId: dup.displayId,
        });
      });
    }

    if (notifPrefs.pendingReviews && canAccessView(activeRole, 'reports')) {
      reports.forEach((r) => {
        const st = String(r.Review_Status ?? '').toLowerCase();
        if (!st.includes('signed') && !st.includes('reviewed')) {
          items.push({
            id: `rev-${clean(r.Report_ID, String(r._row))}`,
            type: 'review',
            title: isAr ? `تقرير SOAP بانتظار المراجعة: ${clean(r.Case_ID)}` : `Pending SOAP review: ${clean(r.Case_ID)}`,
            detail: `${clean(r.Report_ID)} · ${clean(r.Generated_At)}`,
            actionView: 'reports',
            reportId: clean(r.Report_ID),
          });
        }
      });
    }

    const seenRedNorm = new Set<string>();
    if (notifPrefs.redFlags) {
      persistentNotifications.forEach((pn) => {
        const norm = normalizePatientId(pn.caseId);
        if (norm && pn.canOpenPatient) seenRedNorm.add(norm);
        const ownerStatus = pn.delivery.owner_email.status;
        const subStatus = pn.delivery.subscriber_emails.status;
        const whStatus = pn.delivery.zapier_webhook.status;
        const deliverySummary =
          isAr
            ? `التطبيق: محفوظ · المالك: ${ownerStatus} · المشتركون: ${subStatus} · Webhook: ${whStatus}`
            : `In-app: stored · Owner: ${ownerStatus} · Subs: ${subStatus} · Hook: ${whStatus}`;
        items.push({
          id: pn.eventId,
          type: 'red-flag',
          title: pn.canOpenPatient
            ? isAr
              ? `علامة حمراء: ${pn.caseId}`
              : `Red flag: ${pn.caseId}`
            : isAr
              ? 'تنبيه علامة حمراء (مقيّد حسب الدور)'
              : 'Red-flag alert (role-restricted)',
          detail: pn.diagnosis,
          actionView: pn.canOpenPatient ? 'patients' : 'overview',
          patientId: pn.canOpenPatient ? pn.caseId : undefined,
          severity: pn.severity,
          eventDate: pn.eventDate,
          deliverySummary,
          canOpenPatient: pn.canOpenPatient,
          isPersistent: true,
        });
      });
    }
    if (notifPrefs.redFlags && canViewPatientName(activeRole)) {
      patients.filter(isExplicitRedFlagRow).forEach((p) => {
        const pid = clean(p['Patient ID'] || p.Case_ID, String(p._row));
        const norm = normalizePatientId(pid);
        if (norm) seenRedNorm.add(norm);
        items.push({
          id: `rf-${pid}`,
          type: 'red-flag',
          title: isAr ? `علامة حمراء: ${pid}` : `Red flag flagged: ${pid}`,
          detail: clean(p.Diagnosis || p.Primary_Diagnosis, 'Review red-flag details'),
          actionView: 'patients',
          patientId: pid,
        });
      });
      doctors.filter(isExplicitRedFlagRow).forEach((d) => {
        const pid = clean(d.Case_ID || d['Case ID'] || d.Patient_ID, String(d._row));
        const norm = normalizePatientId(pid);
        if (norm && seenRedNorm.has(norm)) return;
        if (norm) seenRedNorm.add(norm);
        items.push({
          id: `rf-doc-${pid}`,
          type: 'red-flag',
          title: isAr ? `علامة حمراء (نموذج الطبيب): ${pid}` : `Red flag (Doctor Form): ${pid}`,
          detail: clean(d['Primary working diagnosis'] || d.Working_Diagnosis || d.Diagnosis, 'Review Doctor Form'),
          actionView: 'patients',
          patientId: pid,
        });
      });
    }

    if (notifPrefs.followUps) {
      const today = new Date().toISOString().slice(0, 10);
      (Array.isArray(followUps) ? followUps : [])
        .filter((f) => (f.status === 'Pending' && f.dueDate < today) || f.status === 'Missed')
        .forEach((f) => {
          items.push({
            id: `fu-${f.id}`,
            type: 'followup',
            title: isAr ? `متابعة متأخرة: ${f.caseId}` : `Overdue follow-up: ${f.caseId}`,
            detail: `${maskPatientName(f.patientName, f.caseId, activeRole, isAr)} · ${f.dueDate}`,
            actionView: 'followups',
          });
        });
    }

    return items;
  }, [clinicData, followUps, notifPrefs, isAr, activeRole, persistentNotifications]);

  // Global cross-module search index
  const searchHits = useMemo<SearchHit[]>(() => {
    const hits: SearchHit[] = [];
    const patients = Array.isArray(clinicData?.patients) ? clinicData.patients : [];
    const doctors = Array.isArray(clinicData?.doctors) ? clinicData.doctors : [];
    const reports = Array.isArray(clinicData?.reports) ? clinicData.reports : [];
    const projectTables = clinicData?.projectTables ?? {};

    if (clinicData) {
      const registry = buildUnifiedPatientRegistry(patients, doctors, reports);
      registry.unified.forEach((entry) => {
        hits.push({
          id: `pat-${entry.normalizedId}`,
          group: 'patient',
          title: entry.id,
          subtitle: `${entry.diagnosis} · ${entry.sources.join(' + ')}${entry.hasDuplicateRecord ? ' · Dup' : ''}`,
          view: 'patients',
          patientId: entry.id,
        });
      });

      reports.forEach((r) => {
        const rid = clean(r.Report_ID, '');
        if (rid) {
          hits.push({
            id: `rep-${rid}`,
            group: 'report',
            title: `${rid} (${clean(r.Case_ID)})`,
            subtitle: clean(r.Review_Status, 'SOAP Draft'),
            view: 'reports',
            reportId: rid,
          });
        }
      });

      (projectTables.Clinical_Pathways ?? []).forEach((row) => {
        const title = clean(row.Pathway_Title || row.Disease_Group, '');
        if (title) {
          hits.push({
            id: `gl-${row._row}`,
            group: 'guideline',
            title,
            subtitle: clean(row.Primary_References, 'Clinical Pathway'),
            view: 'guidelines',
          });
        }
      });

      (projectTables.Phase1_Prompt_Library ?? []).forEach((row) => {
        const pid = clean(row.Prompt_ID, `Prompt ${row._row}`);
        hits.push({
          id: `pr-${row._row}`,
          group: 'prompt',
          title: pid,
          subtitle: clean(row.Prompt_Text || row.Category, 'Phase 1 Prompt'),
          view: 'prompts',
        });
      });
    }

    (Array.isArray(localPatients) ? localPatients : []).forEach((p) => {
      const safeLabel = maskPatientName(p.fullNameEn || p.fullNameAr, p.id, activeRole, isAr);
      hits.push({
        id: `lpat-${p.id}`,
        group: 'patient',
        title: canViewPatientName(activeRole) ? `${safeLabel} (${p.id})` : p.id,
        subtitle: canViewPatientName(activeRole)
          ? p.phone || p.allergies || 'Local clinic patient'
          : isAr ? 'الاسم مخفي (للطبيب فقط)' : 'Name protected (Physician only)',
        view: 'patients',
        localPatientId: p.id,
      });
    });

    if (canAccessView(activeRole, 'favourites')) {
      (Array.isArray(medications) ? medications : []).forEach((m) => {
        hits.push({
          id: `med-${m.id}`,
          group: 'guideline',
          title: `${m.innName} (${m.arabicGenericName})`,
          subtitle: `${m.conditionName} · ${m.drugClass}`,
          view: 'favourites',
        });
      });
    }

    if (canAccessView(activeRole, 'prescriptions')) {
      (Array.isArray(prescriptions) ? prescriptions : []).forEach((rx) => {
        hits.push({
          id: `rx-${rx.id}`,
          group: 'report',
          title: `${rx.id} — ${maskPatientName(rx.patientNameEn || rx.patientNameAr, rx.patientId, activeRole, isAr)}`,
          subtitle: `${rx.date} · ${(rx.items ?? []).length} item(s)`,
          view: 'prescriptions',
        });
      });
    }

    return hits.filter((h) => canAccessView(activeRole, h.view));
  }, [clinicData, localPatients, medications, prescriptions, activeRole, isAr]);

  const openPatient = (pid: string) => {
    setSelectedLocalPatientId('');
    setSelectedPatientId(pid);
    setPreferredPatientTab('sheets');
    setViewState('patients');
    syncUrl('patients', '', pid, true);
  };

  const openLocalPatient = (pid: string) => {
    setSelectedPatientId('');
    setSelectedLocalPatientId(pid);
    setPreferredPatientTab('local');
    setViewState('patients');
    syncUrl('patients', '', '', true);
  };

  const handleSelectSearchHit = (hit: SearchHit) => {
    if (hit.reportId) {
      openReport(hit.reportId);
      return;
    }
    if (hit.localPatientId) {
      openLocalPatient(hit.localPatientId);
      return;
    }
    if (hit.patientId) {
      openPatient(hit.patientId);
      return;
    }
    navigate(hit.view);
  };

  const handleSelectNotification = (notif: AppNotification) => {
    if (notif.reportId && canAccessView(activeRole, 'reports')) {
      openReport(notif.reportId);
      return;
    }
    if (notif.localPatientId && canAccessView(activeRole, 'patients')) {
      openLocalPatient(notif.localPatientId);
      return;
    }
    if (notif.patientId && notif.canOpenPatient !== false && canAccessView(activeRole, 'patients')) {
      openPatient(notif.patientId);
      return;
    }
    navigate(notif.actionView);
  };

  return (
    <AppShell
      view={view}
      onSelectView={navigate}
      theme={theme}
      onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      connected={connected}
      loading={loading}
      syncedAt={clinicData?.syncedAt}
      onRefresh={() => { void loadData(true); void loadPersistentAlerts(); }}
      notifications={notifications}
      readNotificationIds={Array.from(
        new Set([
          ...readNotificationIds,
          ...persistentNotifications.filter((p) => p.isRead).map((p) => p.eventId),
        ])
      )}
      onMarkRead={handleMarkNotificationRead}
      onMarkAllRead={handleMarkAllNotificationsRead}
      onSelectNotification={handleSelectNotification}
      searchHits={searchHits}
      onSelectSearchHit={handleSelectSearchHit}
    >
      {loading && !clinicData && !error && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800/80"
            />
          ))}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <b>{isAr ? 'تعذّر الاتصال بالبيانات.' : 'Data connection unavailable.'}</b> {error}{' '}
          <button
            type="button"
            onClick={() => void loadData(true)}
            className="ms-2 font-semibold underline"
          >
            {t.common.retry}
          </button>
        </div>
      )}

      {!canAccessView(activeRole, view) ? (
        <section className="mx-auto max-w-xl rounded-3xl border border-amber-500/30 bg-white p-8 text-center shadow-lg dark:bg-[#0d1829]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
            <Lock className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-extrabold text-slate-900 dark:text-white">
            {isAr ? 'وصول مقيّد حسب الدور الحالي' : 'Access Restricted by Active Role'}
          </h2>
          <p className="mt-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
            {isAr
              ? `الدور النشط حاليًا هو «${getRoleLabel(activeRole, true)}» ولا يملك صلاحية فتح هذا القسم. المطلوب: ${getRequiredRoleLabel(view, true)}.`
              : `Your active demo session role (${getRoleLabel(activeRole, false)}) does not have permission to access "${t.views[view].nav}". Required role: ${getRequiredRoleLabel(view, false)}.`}
          </p>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {isAr
              ? 'أسماء المرضى والسجلات السريرية والروشتات متاحة للطبيب فقط.'
              : 'Patient full names, consultations, SOAP reports, and prescriptions are strictly restricted to the Physician role.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => navigate('overview')}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {isAr ? 'العودة للوحة الرئيسية' : 'Back to Dashboard'}
            </button>
            <button
              type="button"
              onClick={() => setActiveRole('physician')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {isAr ? 'التبديل إلى دور الطبيب (تجريبي)' : 'Switch Demo Role to Physician'}
            </button>
          </div>
        </section>
      ) : (
        <>
      {!error && clinicData && view === 'overview' && (
        <OverviewView
          patients={clinicData.patients}
          casesTab={casesTab}
          casesWarning={clinicData.casesWarning}
          doctors={clinicData.doctors}
          doctorsCount={clinicData.doctors.length}
          reports={clinicData.reports}
          syncedAt={clinicData.syncedAt}
          onOpenReport={openReport}
          onNavigate={navigate}
        />
      )}

      {view === 'patients' && (clinicData || error) && (
        <PatientsView
          patients={clinicData?.patients ?? []}
          doctors={clinicData?.doctors ?? []}
          reports={clinicData?.reports ?? []}
          casesWarning={clinicData?.casesWarning}
          initialPatientId={selectedPatientId}
          initialLocalPatientId={selectedLocalPatientId}
          initialRegistryTab={preferredPatientTab}
          apiUnavailable={Boolean(error)}
          onOpenReport={openReport}
          onGoToScheduling={() => navigate('scheduling')}
          onGoToFollowups={() => navigate('followups')}
          onOpenPrescriptions={() => navigate('prescriptions')}
          onCaseCreated={
            error
              ? undefined
              : async (created: CreateCaseResponse, input?: CreateCaseInput) => {
                  const caseKey = normalizePatientId(created.caseId);
                  const makeOptimisticRow = (existing: SheetRow[]): SheetRow => {
                    const maxRow = existing.reduce((m, r) => Math.max(m, Number(r._row) || 0), 1);
                    const visitDate = created.visitDate || input?.visitDate || new Date().toISOString().slice(0, 10);
                    const diagnosis = created.diagnosis || input?.diagnosis || '[SYNTHETIC] Demo case';
                    const severity = created.severity || input?.severity || 'High';
                    const redFlagDetails = input?.redFlagDetails || '';
                    const complaint = input?.mainComplaint || '';
                    return {
                      _row: maxRow + 1,
                      'Patient ID': created.caseId,
                      Case_ID: created.caseId,
                      Age: input?.age ?? '',
                      Sex: input?.sex ?? '',
                      Diagnosis: diagnosis,
                      Primary_Diagnosis: diagnosis,
                      Disease_Group: diagnosis,
                      'Visit Date': visitDate,
                      Visit_Date: visitDate,
                      Encounter_Date: visitDate,
                      'Main Complaint': complaint,
                      Chief_Complaint: complaint,
                      'Red Flag Status': created.redFlagStatus,
                      Red_Flag_Status: created.redFlagStatus,
                      'Red Flag Details': redFlagDetails,
                      Red_Flags: redFlagDetails || created.redFlagStatus,
                      Severity: severity,
                      'Follow-up Status': input?.followUpStatus || 'Pending review',
                      'Recommended Action': input?.recommendedAction || 'Clinician review required',
                      Synthetic_Demo: 'YES',
                    };
                  };

                  let optimisticRow: SheetRow | null = null;
                  setClinicData((prev) => {
                    if (!prev) return prev;
                    const alreadyPresent = prev.patients.some(
                      (p) => normalizePatientId(String(p['Patient ID'] ?? p.Case_ID ?? '')) === caseKey
                    );
                    if (alreadyPresent) return prev;
                    optimisticRow = makeOptimisticRow(prev.patients);
                    return {
                      ...prev,
                      patients: [...prev.patients, optimisticRow],
                      syncedAt: new Date().toISOString(),
                    };
                  });

                  try {
                    const fresh = await fetchDashboardData(true);
                    const hasCreated = fresh.patients.some(
                      (p) => normalizePatientId(String(p['Patient ID'] ?? p.Case_ID ?? '')) === caseKey
                    );
                    setClinicData({
                      ...fresh,
                      patients: hasCreated
                        ? fresh.patients
                        : [...fresh.patients, optimisticRow ?? makeOptimisticRow(fresh.patients)],
                    });
                    setConnected(true);
                  } catch {
                    await loadData(true);
                  }
                  await loadPersistentAlerts();
                }
          }
        />
      )}

      {!error && clinicData && view === 'reports' && (
        <ReportsView
          reports={clinicData.reports}
          selectedReportId={reportId}
          onSelectReport={selectReport}
          onSubmitDemoReview={handleSubmitDemoReview}
        />
      )}

      {view === 'prescriptions' && (
        <PrescriptionsView
          sheetPatients={clinicData?.patients ?? []}
          sheetDoctors={clinicData?.doctors ?? []}
        />
      )}

      {view === 'favourites' && (
        <FavouritesView onOpenPrescriptions={() => navigate('prescriptions')} />
      )}

      {!error && view === 'consultation' && (
        <ConsultationView onOpenPrescriptions={() => navigate('prescriptions')} />
      )}

      {!error && clinicData && view === 'intake' && (
        <Phase1LibraryView
          gids={gids}
          patients={clinicData.patients}
          patientsCount={clinicData.patients.length}
          casesTab={casesTab}
          doctorsCount={clinicData.doctors.length}
          onOpenTraceability={() => navigate('library')}
        />
      )}

      {view === 'scheduling' && (clinicData || error) && (
        <SchedulingView
          patients={clinicData?.patients ?? []}
          prefill={schedulePrefill}
          onClearPrefill={() => setSchedulePrefill(null)}
        />
      )}

      {view === 'followups' && (clinicData || error) && (
        <FollowupsView
          patients={clinicData?.patients ?? []}
          onGoToScheduling={(prefill) => {
            if (prefill) setSchedulePrefill(prefill);
            navigate('scheduling');
          }}
        />
      )}

      {!error && clinicData && view === 'guidelines' && (
        <GuidelinesView projectTables={clinicData.projectTables} gids={gids} />
      )}

      {!error && clinicData && view === 'prompts' && (
        <PromptsView projectTables={clinicData.projectTables} gids={gids} />
      )}

      {!error && clinicData && view === 'analytics' && (
        <AnalyticsView
          patients={clinicData.patients}
          doctors={clinicData.doctors}
          reports={clinicData.reports}
          casesWarning={clinicData.casesWarning}
        />
      )}

      {!error && clinicData && view === 'library' && (
        <LibraryView
          patients={clinicData.patients}
          doctors={clinicData.doctors}
          reports={clinicData.reports}
          casesTab={casesTab}
          projectTables={clinicData.projectTables}
          gids={gids}
          onOpenPrompts={() => navigate('prompts')}
        />
      )}

      {view === 'staff' && <StaffPermissionsView />}

      {view === 'settings' && (
        <SettingsView
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          casesWarning={clinicData?.casesWarning}
          onOpenTerms={() => setTermsManualOpen(true)}
        />
      )}
        </>
      )}

      <ConsentTermsModal open={!termsAccepted || termsManualOpen} onAccept={handleAcceptTerms} />
    </AppShell>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <WorkspaceProvider>
        <ClinicProvider>
          <OrthoClinicInner />
        </ClinicProvider>
      </WorkspaceProvider>
    </LanguageProvider>
  );
}
