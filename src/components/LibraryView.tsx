import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown, Download, ExternalLink, Search, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  GOOGLE_SHEET_BASE_URL,
  PHASE1_ASSESSMENT_DATE,
  PHASE1_CATEGORY_SCORES,
  SYNTHETIC_CASE_SHEET_URL,
} from '../data/registers';
import type { SheetRow } from '../lib/api';
import { downloadCsv, downloadJson } from '../utils/export';
import { clean, excerpt } from '../utils/formatters';
import { Panel } from './ClinicUI';

interface LibraryViewProps {
  patients: SheetRow[];
  doctors: SheetRow[];
  reports: SheetRow[];
  casesTab: string;
  projectTables: Record<string, SheetRow[]>;
  gids: Record<string, number>;
  onOpenPrompts?: () => void;
}

const PAGE_SIZE = 15;

export function LibraryView({
  patients,
  doctors,
  reports,
  casesTab,
  projectTables,
  gids,
  onOpenPrompts,
}: LibraryViewProps) {
  const { isAr, t } = useLanguage();
  const tableNames = Object.keys(projectTables);
  const [activeTab, setActiveTab] = useState<'cases' | 'trace' | 'assessment' | string>('cases');
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState('');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(0);
  const [detailRow, setDetailRow] = useState<SheetRow | null>(null);

  const tabUrl = (name: string) => {
    const entry = Object.entries(gids).find(([title]) => title.toLowerCase() === name.toLowerCase());
    return entry ? `${GOOGLE_SHEET_BASE_URL}#gid=${entry[1]}` : GOOGLE_SHEET_BASE_URL;
  };

  const activeRows: SheetRow[] = useMemo(() => {
    if (activeTab === 'cases') return patients;
    if (activeTab === 'trace' || activeTab === 'assessment') return [];
    return projectTables[activeTab] ?? [];
  }, [activeTab, patients, projectTables]);

  const columns = useMemo(
    () => (activeRows.length ? Object.keys(activeRows[0]).filter((k) => k !== '_row') : []),
    [activeRows]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = q
      ? activeRows.filter((row) =>
          Object.entries(row)
            .filter(([k]) => k !== '_row')
            .some(([, v]) => String(v ?? '').toLowerCase().includes(q))
        )
      : [...activeRows];

    if (sortCol) {
      base.sort((a, b) => {
        const av = String(a[sortCol] ?? '');
        const bv = String(b[sortCol] ?? '');
        return sortAsc ? av.localeCompare(bv, undefined, { numeric: true }) : bv.localeCompare(av, undefined, { numeric: true });
      });
    }
    return base;
  }, [activeRows, search, sortCol, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = filteredRows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  // Build Case -> Doctor_Responses -> SOAP_Reports traceability chain
  const traceChain = useMemo(() => {
    const ids = new Set<string>();
    doctors.forEach((d) => {
      const id = clean(d.Case_ID || d['Case ID'], '');
      if (id) ids.add(id);
    });
    reports.forEach((r) => {
      const id = clean(r.Case_ID, '');
      if (id) ids.add(id);
    });
    return Array.from(ids).map((caseId) => {
      const docHits = doctors.filter((d) => clean(d.Case_ID || d['Case ID'], '') === caseId);
      const repHits = reports.filter((r) => clean(r.Case_ID, '') === caseId);
      return {
        caseId,
        doctorRows: docHits.length,
        soapReports: repHits.map((r) => clean(r.Report_ID)),
        latestStatus: repHits.length
          ? clean(repHits[repHits.length - 1].Review_Status, 'Pending review')
          : 'No SOAP report yet',
      };
    });
  }, [doctors, reports]);

  const scoreChartData = PHASE1_CATEGORY_SCORES.map((cat) => ({
    name: cat.shortLabel,
    score: cat.score,
    isCaveated: Boolean(cat.isCaveated),
  }));

  return (
    <div className="space-y-5">
      {/* Register Selector Pills */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#0d1829]">
        {[
          { id: 'cases', label: `${isAr ? 'قاعدة الحالات' : 'Cases DB'} (${patients.length})` },
          { id: 'trace', label: `${isAr ? 'سلسلة التتبع' : 'Case Traceability'} (${traceChain.length})` },
          { id: 'assessment', label: isAr ? 'تقييم المرحلة 1 (96/100)' : 'Phase 1 Assessment (96/100)' },
          ...tableNames.map((n) => ({
            id: n,
            label: `${n.replace(/_/g, ' ')} (${(projectTables[n] ?? []).length})`,
          })),
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              setSearch('');
              setSortCol('');
              setPage(0);
            }}
            className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold transition ${
              activeTab === item.id
                ? 'bg-teal-600 text-white'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {activeTab === 'trace' && (
        <Panel
          title={isAr ? 'سلسلة تتبع الحالات' : 'End-to-End Case Traceability'}
          sub="Case_ID → Doctor_Responses → SOAP_Reports → Review Status"
        >
          {traceChain.length === 0 ? (
            <p className="text-xs text-slate-500">{t.common.noRecords}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                    <th className="px-3 py-2.5 text-start font-semibold">Case ID</th>
                    <th className="px-3 py-2.5 text-start font-semibold">Doctor Form Rows</th>
                    <th className="px-3 py-2.5 text-start font-semibold">SOAP Report IDs</th>
                    <th className="px-3 py-2.5 text-start font-semibold">Latest Review Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {traceChain.map((row) => (
                    <tr key={row.caseId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-900 dark:text-white">
                        {row.caseId}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-slate-700 dark:text-slate-300">
                        {row.doctorRows}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-teal-700 dark:text-teal-400">
                        {row.soapReports.length ? row.soapReports.join(', ') : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                        {row.latestStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {activeTab === 'assessment' && (
        <Panel
          title={isAr ? 'تقييم المرحلة الأولى المسجّل' : 'Recorded Phase 1 Prompt Assessment'}
          sub={`${PHASE1_ASSESSMENT_DATE} · 20 synthetic prompt tests`}
          action={
            onOpenPrompts && (
              <button
                type="button"
                onClick={onOpenPrompts}
                className="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
              >
                {isAr ? 'فتح الأوامر والتبرير' : 'Open Prompts & Justification'}
              </button>
            )
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PHASE1_CATEGORY_SCORES.map((cat) => (
              <div
                key={cat.id}
                className={`rounded-xl border p-4 ${
                  cat.isCaveated
                    ? 'border-amber-200 dark:border-amber-900/70'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{cat.label}</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {cat.score}/{cat.maxScore}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">{cat.detail}</div>
              </div>
            ))}
          </div>

          <div className="mt-5 h-56 w-full rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis domain={[0, 25]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={52}>
                  {scoreChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.isCaveated ? '#d97706' : '#0d9488'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-6 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
            <b>Overall recorded result: 96/100 (user-reviewed addendum, 18 Dec 2026).</b> Intake
            25/25 + Differential 25/25 + Work-up 21/25 + Education 25/25. Supersedes the earlier
            95/100 preliminary summary. Four work-up prompts scored 4/5 and one 5/5, but individual
            prompt attribution was not retained. Open <b>Prompts &amp; Justification</b> for the
            full 20 prompts, 5-point rubric, safety assertions, and the shifted-attribution audit
            note on Patient education rows.
          </p>
        </Panel>
      )}

      {activeTab !== 'trace' && activeTab !== 'assessment' && (
        <Panel
          title={activeTab === 'cases' ? casesTab : activeTab.replace(/_/g, ' ')}
          sub={`${filteredRows.length} / ${activeRows.length} ${isAr ? 'سجل' : 'rows'}`}
          action={
            <a
              href={activeTab === 'cases' ? SYNTHETIC_CASE_SHEET_URL : tabUrl(activeTab)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              <span>{isAr ? 'فتح الورقة' : 'Open sheet'}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          }
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder={isAr ? 'بحث عبر كل الأعمدة…' : 'Search across all columns…'}
                className="w-72 max-w-full rounded-xl border border-slate-200 bg-slate-50 ps-8 pe-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadCsv(`${activeTab}.csv`, filteredRows)}
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => downloadJson(`${activeTab}.json`, filteredRows)}
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                JSON
              </button>
            </div>
          </div>

          {pageRows.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{t.common.noRecords}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                    {columns.map((c) => (
                      <th key={c} className="whitespace-nowrap px-3 py-2.5 text-start font-semibold">
                        <button
                          type="button"
                          onClick={() => {
                            if (sortCol === c) setSortAsc((a) => !a);
                            else {
                              setSortCol(c);
                              setSortAsc(true);
                            }
                          }}
                          className="inline-flex items-center gap-1 hover:text-teal-700 dark:hover:text-teal-300"
                        >
                          <span>{c.replace(/_/g, ' ')}</span>
                          <ArrowUpDown className="h-3 w-3 opacity-50" />
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 align-top dark:divide-slate-800">
                  {pageRows.map((row) => (
                    <tr
                      key={row._row}
                      onClick={() => setDetailRow(row)}
                      className="cursor-pointer hover:bg-teal-50/40 dark:hover:bg-teal-950/20"
                    >
                      {columns.map((c) => (
                        <td
                          key={c}
                          className="max-w-xs px-3 py-2.5 leading-5 text-slate-700 dark:text-slate-300"
                        >
                          {excerpt(row[c], 120)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {filteredRows.length > PAGE_SIZE && (
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
              <span className="tabular-nums">
                {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filteredRows.length)} /{' '}
                {filteredRows.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-35 dark:border-slate-700"
                >
                  {isAr ? 'السابق' : 'Prev'}
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="rounded-lg border border-slate-200 px-3 py-1 disabled:opacity-35 dark:border-slate-700"
                >
                  {isAr ? 'التالي' : 'Next'}
                </button>
              </div>
            </div>
          )}
        </Panel>
      )}

      {/* Expandable row detail modal */}
      {detailRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setDetailRow(null)}
        >
          <div
            className="max-h-[82vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d1829]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isAr ? 'تفاصيل السجل الكاملة' : 'Full Record Details'} (Row {detailRow._row})
              </h3>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="space-y-3 text-xs">
              {Object.entries(detailRow)
                .filter(([k]) => k !== '_row')
                .map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                    <dt className="font-semibold text-teal-700 dark:text-teal-400">
                      {k.replace(/_/g, ' ')}
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words leading-5 text-slate-700 dark:text-slate-200">
                      {clean(v, '—')}
                    </dd>
                  </div>
                ))}
            </dl>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
        {isAr
          ? 'ورقة Patient_Responses الخاصة مستبعدة عمدًا من واجهة المكتبة حفاظًا على خصوصية البيانات.'
          : 'The private Patient_Responses worksheet is intentionally excluded from this library view.'}
      </div>
    </div>
  );
}
