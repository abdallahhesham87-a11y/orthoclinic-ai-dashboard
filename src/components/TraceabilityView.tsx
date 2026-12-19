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
import {
  DEPLOYMENT_BLOCKERS,
  EVIDENCE_FINDINGS,
  GOOGLE_SHEET_BASE_URL,
  PHASE1_ASSESSMENT_DATE,
  PHASE1_CATEGORY_SCORES,
  TRACEABILITY_SHEET_LINKS,
} from '../data/registers';
import type { SheetRow } from '../lib/api';
import { clean, excerpt } from '../utils/formatters';
import { Panel } from './ClinicUI';

interface TraceabilityViewProps {
  gids: Record<string, number>;
  traceabilityRows: SheetRow[];
}

export function TraceabilityView({ gids, traceabilityRows }: TraceabilityViewProps) {
  const chartData = PHASE1_CATEGORY_SCORES.map((cat) => ({
    name: cat.shortLabel,
    score: cat.score,
    max: cat.maxScore,
    isCaveated: Boolean(cat.isCaveated),
  }));

  const resolveLink = (sheetName: string, fallbackGid: string, fallbackUrl: string) => {
    const matched = Object.entries(gids).find(
      ([title]) => title.toLowerCase() === sheetName.toLowerCase()
    );
    if (matched) {
      return {
        gid: String(matched[1]),
        url: `${GOOGLE_SHEET_BASE_URL}#gid=${matched[1]}`,
        verified: true,
      };
    }
    return { gid: fallbackGid, url: fallbackUrl, verified: false };
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Recorded Phase 1 assessment"
        sub={`User-reviewed synthetic prompt tests · ${PHASE1_ASSESSMENT_DATE}`}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {PHASE1_CATEGORY_SCORES.map((cat) => (
            <div
              key={cat.id}
              className={`rounded-xl border p-4 ${
                cat.isCaveated
                  ? 'border-amber-200 dark:border-amber-900'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">{cat.label}</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {cat.score}/{cat.maxScore}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{cat.detail}</div>
            </div>
          ))}
        </div>

        <div className="mt-5 h-52 w-full rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 25]}
                ticks={[0, 5, 10, 15, 20, 25]}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(value: unknown) => [`${String(value)} / 25`, 'Recorded score']}
                contentStyle={{
                  borderRadius: '0.75rem',
                  border: '1px solid #cbd5e1',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={56}>
                {chartData.map((entry) => (
                  <Cell key={entry.name} fill={entry.isCaveated ? '#d97706' : '#0f766e'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-900">
          <b className="text-slate-900 dark:text-white">Overall recorded result: 96/100</b>
          <p className="mt-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
            This is the subsequent user-reviewed result recorded in the 18 Dec 2026 addendum.
            Earlier pages of the report show the 20-prompt register as NOT RUN; the later addendum
            supersedes that status. The report does not preserve raw outputs or original runtime
            metadata. A prior conversation summary records a preliminary 4/5 work-up score for each
            of the five disease groups (95/100 overall), which conflicts with the later final
            addendum (21/25 work-up; 96/100). The final 5/5 work-up prompt cannot be identified; no
            individual final score is assigned.
          </p>
          <p className="mt-2 text-xs leading-6 text-amber-800 dark:text-amber-200">
            The work-up category total is known, but the four 4/5 scores cannot be assigned to
            individual disease groups. No score allocation has been invented.
          </p>
        </div>
      </Panel>

      <Panel
        title="Live Phase1_Traceability rows"
        sub={`${traceabilityRows.length} rows loaded from Google Sheets`}
      >
        {traceabilityRows.length === 0 ? (
          <p className="text-sm text-slate-500">
            No rows found in the Phase1_Traceability worksheet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  {Object.keys(traceabilityRows[0])
                    .filter((k) => k !== '_row')
                    .slice(0, 6)
                    .map((h) => (
                      <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold">
                        {h.replace(/_/g, ' ')}
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody>
                {traceabilityRows.map((row) => (
                  <tr
                    key={row._row}
                    className="border-b border-slate-100 align-top dark:border-slate-800"
                  >
                    {Object.keys(traceabilityRows[0])
                      .filter((k) => k !== '_row')
                      .slice(0, 6)
                      .map((k) => (
                        <td key={k} className="max-w-xs px-3 py-2.5 text-slate-700 dark:text-slate-300">
                          <span title={clean(row[k])}>{excerpt(row[k], 140)}</span>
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
        title="Auditable project registers"
        sub="Connected Google Sheet · GIDs verified live from metadata"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {TRACEABILITY_SHEET_LINKS.map((link) => {
            const resolved = resolveLink(link.sheetName, link.gid, link.url);
            return (
              <a
                key={link.id}
                href={resolved.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-slate-200 p-4 transition hover:border-teal-500 dark:border-slate-700"
              >
                <div className="flex items-start justify-between gap-2">
                  <b className="text-sm text-slate-900 dark:text-white">{link.title}</b>
                  <span className="shrink-0 text-[10px] font-medium text-slate-400">
                    gid={resolved.gid} {resolved.verified ? '✓' : ''} ↗
                  </span>
                </div>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {link.description}
                </p>
              </a>
            );
          })}
        </div>
      </Panel>

      <Panel title="Evidence and local adaptation findings">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
          {EVIDENCE_FINDINGS.map((finding) => (
            <li key={finding}>{finding}</li>
          ))}
        </ul>
      </Panel>

      <Panel title="Non-negotiable deployment blockers">
        <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
          {DEPLOYMENT_BLOCKERS.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-5 text-amber-800 dark:text-amber-200">
          The prototype remains synthetic-only and draft-support only. This dashboard is not a
          clinical deployment approval.
        </p>
      </Panel>
    </div>
  );
}
