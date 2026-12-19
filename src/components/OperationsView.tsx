import {
  AUTOMATION_RUN_LOG_URL,
  CLINICAL_WORKFLOW_STEPS,
  GOOGLE_SHEET_BASE_URL,
  KPI_DEFINITIONS_URL,
} from '../data/registers';
import type { SheetRow } from '../lib/api';
import { clean } from '../utils/formatters';
import { Panel } from './ClinicUI';

interface OperationsViewProps {
  kpis: SheetRow[];
  gids: Record<string, number>;
}

function resolveTabUrl(gids: Record<string, number>, tabName: string, fallback: string): string {
  const entry = Object.entries(gids).find(([title]) => title.toLowerCase() === tabName.toLowerCase());
  return entry ? `${GOOGLE_SHEET_BASE_URL}#gid=${entry[1]}` : fallback;
}

export function OperationsView({ kpis, gids }: OperationsViewProps) {
  const kpiUrl = resolveTabUrl(gids, 'KPI_Definitions', KPI_DEFINITIONS_URL);
  const runLogUrl = resolveTabUrl(gids, 'Automation_Run_Log', AUTOMATION_RUN_LOG_URL);

  return (
    <div className="space-y-5">
      <Panel
        title="KPI definitions & traceability"
        sub="Live definitions loaded from the connected KPI_Definitions worksheet"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
            Each card displays the measure, plain-language definition and recorded calculation. Use
            the source worksheet to inspect or edit the authoritative definitions.
          </p>
          <a
            href={kpiUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-teal-300 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-200 dark:hover:bg-teal-950/30"
          >
            Open KPI_Definitions worksheet ↗
          </a>
        </div>

        {kpis.length === 0 ? (
          <p className="text-sm text-slate-500">
            KPI definitions are not available. Refresh the dashboard or inspect the source
            worksheet.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {kpis.map((k, i) => (
              <article
                key={k.KPI_Name || i}
                data-sk-anchor={`kpi-${String(k.KPI_Name || i)
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')}`}
                className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900"
              >
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {clean(k.KPI_Name)}
                </h4>
                <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-200">
                  {clean(k.Definition)}
                </p>
                <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    How it is counted
                  </div>
                  <p className="mt-1 break-words text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {clean(k.Calculation)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}

        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          Interpretation note: these are prototype process/documentation measures. They are not
          independently validated diagnostic-accuracy, safety or patient-outcome measures.
        </p>
      </Panel>

      <Panel title="Clinical workflow" sub="Patient-to-clinician documentation pathway">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {CLINICAL_WORKFLOW_STEPS.map(([n, t, d]) => (
            <article
              key={n}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="text-[10px] font-bold tracking-widest text-teal-700 dark:text-teal-300">
                STEP {n}
              </div>
              <h4 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{t}</h4>
              <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">{d}</p>
            </article>
          ))}
        </div>
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          Safety gate: generated notes are drafts. The prototype does not authorise autonomous
          diagnosis, prescribing, triage decisions or unsigned patient communication.
        </div>
      </Panel>

      <Panel
        title="Automation workflow"
        sub="Triggered SOAP drafting and scheduled operational summaries (remains in Zapier)"
      >
        <div className="grid gap-3 md:grid-cols-2">
          <article
            className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
            data-sk-anchor="workflow-soap-drafter"
          >
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              SOAP drafter · event-triggered
            </h4>
            <ol className="mt-3 space-y-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
              <li>
                <b>1.</b> New doctor-response row arrives.
              </li>
              <li>
                <b>2.</b> Automation matches the exact Case ID.
              </li>
              <li>
                <b>3.</b> SOAP draft and missing-data/red-flag notes are generated.
              </li>
              <li>
                <b>4.</b> Draft is saved for clinician review; it is not released to the patient.
              </li>
            </ol>
            <p className="mt-3 border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Demo runs for ORTHO-003 and ORTHO-004 were recorded as successful synthetic tests.
            </p>
          </article>

          <article
            className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
            data-sk-anchor="workflow-scheduled"
          >
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Scheduled summaries
            </h4>
            <ol className="mt-3 space-y-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
              <li>
                <b>Daily · 8:00 AM:</b> clinic digest of synthetic/admin activity.
              </li>
              <li>
                <b>Weekly · Sunday 9:00 AM:</b> bounded guideline-source watch.
              </li>
              <li>
                <b>Delivery:</b> scheduled email receipt must be verified separately; draft tests do
                not prove delivery.
              </li>
            </ol>
          </article>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href={runLogUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-teal-300 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-200 dark:hover:bg-teal-950/30"
          >
            Open automation run log ↗
          </a>
          <a
            href={GOOGLE_SHEET_BASE_URL}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Open project workbook ↗
          </a>
        </div>
      </Panel>
    </div>
  );
}
