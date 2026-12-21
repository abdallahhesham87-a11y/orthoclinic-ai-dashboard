import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { AppShell, type AppNotification, type SearchHit } from './components/AppShell';
import { ConsultationView } from './components/ConsultationView';
import { FollowupsView } from './components/FollowupsView';
import { GuidelinesView } from './components/GuidelinesView';
import { LibraryView } from './components/LibraryView';
import { OverviewView } from './components/OverviewView';
import { PatientsView } from './components/PatientsView';
import { Phase1LibraryView } from './components/Phase1LibraryView';
import { PromptsView } from './components/PromptsView';
import { ReportsView } from './components/ReportsView';
import { SchedulingView } from './components/SchedulingView';
import { SettingsView } from './components/SettingsView';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import {
  fetchDashboardData,
  fetchSheetMeta,
  postSignoff,
  type DashboardData,
  type SheetMeta,
  type SheetRow,
} from './lib/api';
import type { DashboardView } from './types/ortho';
import { clean } from './utils/formatters';

const THEME_STORAGE_KEY = 'orthoclinic_theme_v1';
const DEFAULT_CASES_TAB = 'orthopedic_clinic_43_redflags';

const VALID_VIEWS: DashboardView[] = [
  'overview',
  'patients',
  'reports',
  'consultation',
  'intake',
  'scheduling',
  'followups',
  'guidelines',
  'prompts',
  'analytics',
  'library',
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

  const [view, setViewState] = useState<DashboardView>(getInitialView);
  const [reportId, setReportIdState] = useState<string>(getInitialReportId);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(getInitialCaseId);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      // Default to dark navy/teal brand identity when unset
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [clinicData, setClinicData] = useState<DashboardData | null>(null);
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

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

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
    if (!clinicData) return items;

    if (notifPrefs.systemAlerts && clinicData.casesWarning) {
      items.push({
        id: 'sys-cases-warning',
        type: 'system',
        title: isAr ? 'تعذّر قراءة قاعدة الحالات' : 'Cases workbook unreachable',
        detail: clinicData.casesWarning,
        actionView: 'settings',
      });
    }

    if (notifPrefs.pendingReviews) {
      clinicData.reports.forEach((r) => {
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

    if (notifPrefs.redFlags) {
      clinicData.patients
        .filter((p) => {
          const st = String(p['Red Flag Status'] ?? p.Red_Flag_Status ?? '').toLowerCase();
          return st.includes('yes') || st.includes('flag') || st.includes('urgent');
        })
        .slice(0, 5)
        .forEach((p) => {
          const pid = clean(p['Patient ID'] || p.Case_ID, String(p._row));
          items.push({
            id: `rf-${pid}`,
            type: 'red-flag',
            title: isAr ? `علامة حمراء: ${pid}` : `Red flag flagged: ${pid}`,
            detail: clean(p.Diagnosis || p.Primary_Diagnosis, 'Review red-flag details'),
            actionView: 'patients',
          });
        });
    }

    if (notifPrefs.followUps) {
      const today = new Date().toISOString().slice(0, 10);
      followUps
        .filter((f) => (f.status === 'Pending' && f.dueDate < today) || f.status === 'Missed')
        .forEach((f) => {
          items.push({
            id: `fu-${f.id}`,
            type: 'followup',
            title: isAr ? `متابعة متأخرة: ${f.caseId}` : `Overdue follow-up: ${f.caseId}`,
            detail: `${f.patientName} · ${f.dueDate}`,
            actionView: 'followups',
          });
        });
    }

    return items;
  }, [clinicData, followUps, notifPrefs, isAr]);

  // Global cross-module search index
  const searchHits = useMemo<SearchHit[]>(() => {
    if (!clinicData) return [];
    const hits: SearchHit[] = [];

    clinicData.patients.forEach((p) => {
      const pid = clean(p['Patient ID'] || p.Case_ID, '');
      if (pid) {
        hits.push({
          id: `pat-${pid}-${p._row}`,
          group: 'patient',
          title: pid,
          subtitle: `${clean(p.Diagnosis || p.Primary_Diagnosis)} · ${clean(p.Anatomical_Region)}`,
          view: 'patients',
          patientId: pid,
        });
      }
    });

    clinicData.reports.forEach((r) => {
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

    (clinicData.projectTables.Clinical_Pathways ?? []).forEach((row) => {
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

    (clinicData.projectTables.Phase1_Prompt_Library ?? []).forEach((row) => {
      const pid = clean(row.Prompt_ID, `Prompt ${row._row}`);
      hits.push({
        id: `pr-${row._row}`,
        group: 'prompt',
        title: pid,
        subtitle: clean(row.Prompt_Text || row.Category, 'Phase 1 Prompt'),
        view: 'prompts',
      });
    });

    return hits;
  }, [clinicData]);

  const handleSelectSearchHit = (hit: SearchHit) => {
    if (hit.reportId) {
      openReport(hit.reportId);
      return;
    }
    if (hit.patientId) {
      setSelectedPatientId(hit.patientId);
      setViewState('patients');
      syncUrl('patients', '', hit.patientId, true);
      return;
    }
    navigate(hit.view);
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
      onRefresh={() => void loadData(true)}
      notifications={notifications}
      readNotificationIds={readNotificationIds}
      onMarkRead={markNotificationRead}
      onMarkAllRead={markAllNotificationsRead}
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

      {!error && clinicData && view === 'overview' && (
        <OverviewView
          patients={clinicData.patients}
          casesTab={casesTab}
          casesWarning={clinicData.casesWarning}
          doctorsCount={clinicData.doctors.length}
          reports={clinicData.reports}
          syncedAt={clinicData.syncedAt}
          onOpenReport={openReport}
          onNavigate={navigate}
        />
      )}

      {!error && clinicData && view === 'patients' && (
        <PatientsView
          patients={clinicData.patients}
          doctors={clinicData.doctors}
          reports={clinicData.reports}
          casesWarning={clinicData.casesWarning}
          initialPatientId={selectedPatientId}
          onOpenReport={openReport}
          onGoToScheduling={() => navigate('scheduling')}
          onGoToFollowups={() => navigate('followups')}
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

      {!error && view === 'consultation' && <ConsultationView />}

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

      {!error && clinicData && view === 'scheduling' && (
        <SchedulingView patients={clinicData.patients} />
      )}

      {!error && clinicData && view === 'followups' && (
        <FollowupsView
          patients={clinicData.patients}
          onGoToScheduling={() => navigate('scheduling')}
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

      {view === 'settings' && (
        <SettingsView
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          casesWarning={clinicData?.casesWarning}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <WorkspaceProvider>
        <OrthoClinicInner />
      </WorkspaceProvider>
    </LanguageProvider>
  );
}
