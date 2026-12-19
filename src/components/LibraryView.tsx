import { useMemo, useState } from 'react';
import { GOOGLE_SHEET_BASE_URL, SYNTHETIC_CASE_SHEET_URL } from '../data/registers';
import type { SheetRow } from '../lib/api';
import { clean, excerpt } from '../utils/formatters';
import { Panel } from './ClinicUI';

interface LibraryViewProps {
  patients: SheetRow[];
  casesTab: string;
  projectTables: Record<string, SheetRow[]>;
  gids: Record<string, number>;
}

export function LibraryView({
  patients,
  casesTab,
  projectTables,
  gids,
}: LibraryViewProps) {
  const [search, setSearch] = useState('');

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (r) =>
        String(r.Case_ID ?? r['Patient ID'] ?? '').toLowerCase().includes(q) ||
        String(r.Diagnosis ?? r.Primary_Diagnosis ?? '').toLowerCase().includes(q) ||
        String(r.Anatomical_Region ?? '').toLowerCase().includes(q) ||
        String(r.Red_Flags ?? r['Red Flag Details'] ?? '').toLowerCase().includes(q)
    );
  }, [patients, search]);

  const tabUrl = (name: string) => {
    const entry = Object.entries(gids).find(([title]) => title.toLowerCase() === name.toLowerCase());
    return entry ? `${GOOGLE_SHEET_BASE_URL}#gid=${entry[1]}` : GOOGLE_SHEET_BASE_URL;
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Project data library"
        sub="Live worksheets · refreshed with the dashboard"
      >
        <p className="mb-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
          Browse the live project records below. Each register shows up to 12 rows. Patient intake
          submissions and potentially identifiable clinical records are deliberately excluded from
          this general view.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(projectTables).map(([name, rows]) => (
            <div
              key={name}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {name.replace(/_/g, ' ')}
              </div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {rows.length}
              </div>
              <div className="text-[10px] text-slate-500">records loaded</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title="Synthetic orthopaedic cases"
        sub={`${casesTab} · showing up to 30 of ${filteredCases.length}`}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Patient ID, diagnosis, region, red flags…"
            className="w-72 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600 dark:border-slate-600 dark:bg-slate-900"
          />
          <a
            href={SYNTHETIC_CASE_SHEET_URL}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-teal-700 underline dark:text-teal-300"
          >
            Open patient database sheet ↗
          </a>
        </div>

        {filteredCases.length === 0 ? (
          <p className="text-sm text-slate-500">No matching case records found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  {[
                    'Case_ID',
                    'Diagnosis',
                    'Anatomical_Region',
                    'Sex',
                    'Age',
                    'Visit_Date',
                    'Red_Flags',
                  ].map((h) => (
                    <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold">
                      {h.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredCases.slice(0, 30).map((r) => (
                  <tr
                    key={`${r.Case_ID}-${r._row}`}
                    className="border-b border-slate-100 align-top dark:border-slate-800"
                  >
                    <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-900 dark:text-white">
                      {clean(r.Case_ID)}
                    </td>
                    <td className="max-w-xs px-3 py-2 text-slate-700 dark:text-slate-200">
                      <span title={clean(r.Primary_Diagnosis)}>
                        {excerpt(r.Primary_Diagnosis, 120)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
                      {clean(r.Anatomical_Region)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
                      {clean(r.Sex)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-600 dark:text-slate-300">
                      {clean(r.Age)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
                      {clean(r.Visit_Date)}
                    </td>
                    <td className="max-w-xs px-3 py-2 text-slate-600 dark:text-slate-300">
                      <span title={clean(r.Red_Flags)}>{excerpt(r.Red_Flags, 180)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">
          Showing {Math.min(30, filteredCases.length)} of {filteredCases.length} matching records (
          {patients.length} total loaded).
        </p>
      </Panel>

      {Object.entries(projectTables).map(([name, rows]) => (
        <Panel
          key={name}
          title={name.replace(/_/g, ' ')}
          sub={`${rows.length} records · live Google Sheets source`}
        >
          <div className="mb-3 flex justify-between gap-2">
            <p className="text-xs text-slate-500">
              Showing up to 12 records; long cells are shortened.
            </p>
            <a
              href={tabUrl(name)}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold text-teal-700 underline dark:text-teal-300"
            >
              Open tab in workbook ↗
            </a>
          </div>
          {rows.length === 0 ? (
            <p className="text-sm text-slate-500">No records in this worksheet yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead>
                  <tr>
                    {Object.keys(rows[0])
                      .filter((k) => k !== '_row')
                      .map((h) => (
                        <th
                          key={h}
                          className="max-w-xs border-b border-slate-200 px-3 py-2 font-semibold dark:border-slate-700"
                        >
                          {h.replace(/_/g, ' ')}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 12).map((r) => (
                    <tr key={r._row} className="align-top">
                      {Object.keys(rows[0])
                        .filter((k) => k !== '_row')
                        .map((k) => (
                          <td
                            key={k}
                            className="max-w-xs border-b border-slate-100 px-3 py-2 dark:border-slate-800"
                          >
                            <span title={clean(r[k])}>{excerpt(r[k], 220)}</span>
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ))}

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        Synthetic case and prompt-test material is for academic demonstration only. Evidence entries
        may be partially verified or incomplete; check each record&apos;s status and limitations.
      </div>
    </div>
  );
}
