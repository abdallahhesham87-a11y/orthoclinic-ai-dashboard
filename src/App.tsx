import { useCallback, useEffect, useState } from 'react';
import { LibraryView } from './components/LibraryView';
import { OperationsView } from './components/OperationsView';
import { OverviewView } from './components/OverviewView';
import { Phase1LibraryView } from './components/Phase1LibraryView';
import { ReportsView } from './components/ReportsView';
import { TraceabilityView } from './components/TraceabilityView';
import {
  fetchDashboardData,
  fetchSheetMeta,
  postSignoff,
  type DashboardData,
  type SheetMeta,
  type SheetRow,
} from './lib/api';
import type { DashboardView } from './types/ortho';

const THEME_STORAGE_KEY = 'orthoclinic_theme_v1';
const DEFAULT_CASES_TAB = 'orthopedic_clinic_43_redflags';

const VALID_VIEWS: DashboardView[] = [
  'overview',
  'phase1',
  'operations',
  'reports',
  'traceability',
  'library',
];

const VIEW_META: Record<DashboardView, { title: string; subtitle: string }> = {
  overview: {
    title: 'Clinic overview',
    subtitle:
      'Live orthopaedic patient analytics, red-flag queue, and aggregate clinical consultation.',
  },
  phase1: {
    title: 'Phase 1 · Clinical knowledge library',
    subtitle:
      'Doctor-facing evidence summaries, structured intake templates, and linked registers.',
  },
  operations: {
    title: 'KPIs & clinical workflows',
    subtitle:
      'Live KPI definitions, patient-to-clinician pathway steps, and automation references.',
  },
  reports: {
    title: 'Clinical report workspace',
    subtitle: 'A concise, readable view of AI-assisted documentation for clinician verification.',
  },
  traceability: {
    title: 'Phase 1 assessment traceability',
    subtitle: 'Recorded user-reviewed Phase 1 prompt outcomes, score limits, and evidence links.',
  },
  library: {
    title: 'Project data library',
    subtitle: 'Live Google Sheets worksheets refreshed directly with the dashboard.',
  },
};

const NAV_ITEMS: { id: DashboardView; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'phase1', label: 'Phase 1 library' },
  { id: 'operations', label: 'KPIs & workflows' },
  { id: 'reports', label: 'Doctor reports' },
  { id: 'traceability', label: 'Phase 1 assessment' },
  { id: 'library', label: 'Project data' },
];

function getInitialView(): DashboardView {
  if (typeof window === 'undefined') return 'overview';
  const param = new URLSearchParams(window.location.search).get('view');
  return param && VALID_VIEWS.includes(param as DashboardView)
    ? (param as DashboardView)
    : 'overview';
}

function getInitialReportId(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('report') ?? '';
}

function formatSyncTime(iso: string | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString();
}

export default function App() {
  const [view, setViewState] = useState<DashboardView>(getInitialView);
  const [reportId, setReportIdState] = useState<string>(getInitialReportId);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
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

  // Sync URL back/forward navigation with state
  useEffect(() => {
    const handlePopState = () => {
      setViewState(getInitialView());
      setReportIdState(getInitialReportId());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const syncUrl = useCallback((nextView: DashboardView, nextReportId: string, push: boolean) => {
    try {
      const params = new URLSearchParams(window.location.search);
      params.set('view', nextView);
      if (nextView === 'reports' && nextReportId) {
        params.set('report', nextReportId);
      } else {
        params.delete('report');
      }
      const nextUrl = `${window.location.pathname}?${params.toString()}`;
      if (push) {
        window.history.pushState({}, '', nextUrl);
      } else {
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // Ignore history API restrictions
    }
  }, []);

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
        const message =
          dataResult.reason instanceof Error
            ? dataResult.reason.message
            : 'Could not load live Google Sheets data.';
        setError(message);
        return;
      }

      setClinicData(dataResult.value);
      setConnected(true);

      if (metaResult.status === 'fulfilled') {
        setSheetMeta(metaResult.value);
      }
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

  const setView = (next: DashboardView, clearReport = true) => {
    const nextReport = clearReport ? '' : reportId;
    setViewState(next);
    if (clearReport) setReportIdState('');
    syncUrl(next, nextReport, true);
  };

  const selectReport = (id: string) => {
    setReportIdState(id);
    syncUrl('reports', id, false);
  };

  const openReport = (id: string) => {
    setReportIdState(id);
    setViewState('reports');
    syncUrl('reports', id, true);
  };

  const meta = VIEW_META[view];
  const gids = sheetMeta?.gids ?? {};
  const casesTab = sheetMeta?.casesTab || DEFAULT_CASES_TAB;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-sm font-bold tracking-wide text-white dark:bg-teal-800">
              OC
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                OrthoClinic <span className="text-teal-700 dark:text-teal-300">AI</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Orthopaedic clinical intelligence
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            >
              {theme === 'dark' ? '☀ Light mode' : '☾ Dark mode'}
            </button>

            <span
              className={
                connected
                  ? 'rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-bold tracking-wide text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-bold tracking-wide text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
              }
            >
              {connected ? 'CONNECTED' : 'OFFLINE'}
            </span>

            <div className="hidden min-w-0 sm:block">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Last updated
              </div>
              <div className="text-xs text-slate-600 tabular-nums dark:text-slate-300">
                {formatSyncTime(clinicData?.syncedAt)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={loading}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            >
              {loading ? 'Updating…' : 'Refresh data'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="text-[10px] font-bold uppercase tracking-[.18em] text-teal-700 dark:text-teal-300">
              ORTHOPAEDIC SERVICE
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {meta.title}
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
              {meta.subtitle}
            </p>
          </div>

          <nav
            aria-label="Primary dashboard navigation"
            className="flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-800"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id, item.id !== 'reports')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  view === item.id
                    ? 'bg-slate-900 text-white dark:bg-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        {loading && !clinicData && !error && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-32 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800"
              />
            ))}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
          >
            <b>Data connection unavailable.</b> {error}{' '}
            <button
              type="button"
              onClick={() => void loadData(true)}
              className="ml-2 font-semibold underline"
            >
              Try again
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
          />
        )}

        {!error && clinicData && view === 'phase1' && (
          <Phase1LibraryView
            gids={gids}
            patients={clinicData.patients}
            patientsCount={clinicData.patients.length}
            casesTab={casesTab}
            doctorsCount={clinicData.doctors.length}
            onOpenTraceability={() => setView('traceability')}
          />
        )}

        {!error && clinicData && view === 'operations' && (
          <OperationsView kpis={clinicData.kpis} gids={gids} />
        )}

        {!error && clinicData && view === 'reports' && (
          <ReportsView
            reports={clinicData.reports}
            selectedReportId={reportId}
            onSelectReport={selectReport}
            onSubmitDemoReview={handleSubmitDemoReview}
          />
        )}

        {!error && clinicData && view === 'traceability' && (
          <TraceabilityView
            gids={gids}
            traceabilityRows={clinicData.projectTables.Phase1_Traceability ?? []}
          />
        )}

        {!error && clinicData && view === 'library' && (
          <LibraryView
            patients={clinicData.patients}
            casesTab={casesTab}
            projectTables={clinicData.projectTables}
            gids={gids}
          />
        )}

        <footer className="flex flex-wrap justify-between gap-3 border-t border-slate-200 pt-5 text-[10px] text-slate-400 dark:border-slate-700">
          <span>ORTHOCLINIC AI · ACADEMIC PROTOTYPE</span>
          <span>Doctor verification required · No autonomous diagnosis or prescribing</span>
        </footer>
      </main>
    </div>
  );
}
