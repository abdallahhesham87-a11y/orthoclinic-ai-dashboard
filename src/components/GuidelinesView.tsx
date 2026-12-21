import { useMemo, useState } from 'react';
import { ExternalLink, Search, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { EVIDENCE_FINDINGS, GOOGLE_SHEET_BASE_URL } from '../data/registers';
import type { SheetRow } from '../lib/api';
import { clean } from '../utils/formatters';
import { Panel } from './ClinicUI';

interface GuidelinesViewProps {
  projectTables: Record<string, SheetRow[]>;
  gids: Record<string, number>;
}

export function GuidelinesView({ projectTables, gids }: GuidelinesViewProps) {
  const { isAr } = useLanguage();
  const [tab, setTab] = useState<'pathways' | 'evidence' | 'audit'>('pathways');
  const [search, setSearch] = useState('');

  const pathways = projectTables.Clinical_Pathways ?? [];
  const evidence = projectTables.Evidence_Register ?? [];
  const sourceAudit = projectTables.Source_Audit ?? [];

  const activeRows = tab === 'pathways' ? pathways : tab === 'evidence' ? evidence : sourceAudit;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeRows;
    return activeRows.filter((row) =>
      Object.entries(row)
        .filter(([k]) => k !== '_row')
        .some(([, v]) => String(v ?? '').toLowerCase().includes(q))
    );
  }, [activeRows, search]);

  const tabSheetName =
    tab === 'pathways' ? 'Clinical_Pathways' : tab === 'evidence' ? 'Evidence_Register' : 'Source_Audit';
  const gid = gids[tabSheetName];
  const sheetUrl = gid ? `${GOOGLE_SHEET_BASE_URL}#gid=${gid}` : GOOGLE_SHEET_BASE_URL;

  const columns = filtered.length
    ? Object.keys(filtered[0]).filter((k) => k !== '_row')
    : [];

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs leading-6 text-teal-950 dark:border-teal-900/70 dark:bg-teal-950/30 dark:text-teal-100">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-700 dark:text-teal-400" />
        <div>
          <div className="font-bold">
            {isAr
              ? 'الأدلة مستمدة مباشرة من سجلات المشروع الموثّقة'
              : 'Live Evidence Grounding — Zero Fabricated Citations'}
          </div>
          <p className="mt-0.5">
            {isAr
              ? 'تُعرض السجلات هنا كما وردت في Google Sheets دون اختراع معرفات PMID أو DOI أو عتبات رقمية غير موثّقة. مراقبة التحديثات الأسبوعية تعمل خارجيًا عبر Zapier.'
              : 'Records below load directly from the live Google Sheets registers without invented PMIDs, DOIs, or unverified thresholds (e.g., no numeric CTS-6 cutoff is attributed to AAOS 2024). Automated weekly guideline watching runs externally in Zapier.'}
          </p>
        </div>
      </div>

      {/* Horizontal tabs + search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#0d1829]">
          {(
            [
              ['pathways', `${isAr ? 'المسارات السريرية' : 'Clinical Pathways'} (${pathways.length})`],
              ['evidence', `${isAr ? 'سجل الأدلة' : 'Evidence Register'} (${evidence.length})`],
              ['audit', `${isAr ? 'تدقيق المصادر' : 'Source Audit'} (${sourceAudit.length})`],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setSearch('');
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                tab === id
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAr ? 'بحث في السجل…' : 'Filter guidelines & evidence…'}
              className="w-64 rounded-xl border border-slate-200 bg-white ps-8 pe-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <a
            href={sheetUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-teal-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-teal-300"
          >
            <span>{tabSheetName}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <Panel
        title={
          tab === 'pathways'
            ? isAr ? 'المسارات السريرية للعظام' : 'Orthopedic Clinical Pathways'
            : tab === 'evidence'
              ? isAr ? 'سجل الأدلة المرجعية (E01–E30)' : 'Evidence Register (E01–E30)'
              : isAr ? 'جدول تدقيق المصادر' : 'Source Audit Log'
        }
        sub={`${filtered.length} ${isAr ? 'سجل مطابق' : 'matching entries'}`}
      >
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            {isAr ? 'لا توجد سجلات مطابقة.' : 'No matching entries found.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                  {columns.map((c) => (
                    <th key={c} className="whitespace-nowrap px-3 py-2.5 text-start font-semibold">
                      {c.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 align-top dark:divide-slate-800">
                {filtered.map((row) => (
                  <tr key={row._row} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    {columns.map((c) => (
                      <td key={c} className="max-w-sm px-3 py-2.5 leading-5 text-slate-700 dark:text-slate-300">
                        {clean(row[c], '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title={isAr ? 'ملاحظات التحقق وفجوات التكيّف المحلي' : 'Verification Findings & Limitations'}
      >
        <ul className="list-disc space-y-2 ps-5 text-xs leading-6 text-slate-600 dark:text-slate-300">
          {EVIDENCE_FINDINGS.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
