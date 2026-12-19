import { useState } from 'react';
import {
  COMMON_TEMPLATE_HEADER,
  DOCTOR_FORM_URL,
  GOOGLE_SHEET_BASE_URL,
  INTAKE_TEMPLATES,
  OVERVIEW_SHEET_LINKS,
  PATIENT_FORM_URL,
  PHASE1_CATEGORY_SCORES,
} from '../data/registers';
import { Panel } from './ClinicUI';

interface Phase1LibraryViewProps {
  gids: Record<string, number>;
  patientsCount: number;
  casesTab: string;
  doctorsCount: number;
  onOpenTraceability: () => void;
}

export function Phase1LibraryView({
  gids,
  patientsCount,
  casesTab,
  doctorsCount,
  onOpenTraceability,
}: Phase1LibraryViewProps) {
  const [phase1Disease, setPhase1Disease] = useState<string>('back');
  const activeTemplate =
    INTAKE_TEMPLATES.find((t) => t.id === phase1Disease) || INTAKE_TEMPLATES[0];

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
        title="Phase 1 · Clinical knowledge library"
        sub="Doctor-facing reference and structured intake workspace"
      >
        <div className="grid gap-3 md:grid-cols-2">
          <article className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              Validated report
            </div>
            <h4 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              OrthoClinic Phase 1 Evidence Review · 14 pages
            </h4>
            <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
              Contains five condition groups, clinical overviews, red flags, pathways,
              bibliography, five structured doctor-intake templates, 20 prompts and the validation
              addendum. Some evidence and local adaptation gaps remain explicitly open.
            </p>
            <p className="mt-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
              The source PDF is stored in the owner&apos;s ChatGPT Library. A dashboard download link
              is pending confirmation of who should have file access.
            </p>
          </article>

          <article className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              Clinical intake entry points (Google Forms → Google Sheets)
            </div>
            <h4 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              Start a supervised synthetic workflow
            </h4>
            <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
              Form submissions feed your connected Google Sheets via Zapier, updating{' '}
              <b>Doctor_Responses</b> ({doctorsCount} rows). Synthetic case analytics load from{' '}
              <b>{casesTab}</b> ({patientsCount} rows). Click Refresh data after submitting a form.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={PATIENT_FORM_URL}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 dark:bg-teal-800"
              >
                Open patient intake form ↗
              </a>
              <a
                href={DOCTOR_FORM_URL}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 dark:border-slate-600 dark:text-slate-200"
              >
                Open doctor assessment form ↗
              </a>
            </div>
          </article>
        </div>

        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <b>Use restriction:</b> these forms and templates are for synthetic demonstration and
          supervised review only. Do not enter identifiable patient information or use this
          prototype for clinical decisions until privacy, institutional governance, local pathways,
          security and independent clinician approval are complete.
        </div>
      </Panel>

      <Panel
        title="Disease-specific doctor intake"
        sub="Select a condition to display its structured clinical checklist"
      >
        <div className="flex flex-wrap gap-2">
          {INTAKE_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPhase1Disease(t.id)}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                phase1Disease === t.id
                  ? 'border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/40 dark:text-teal-100'
                  : 'border-slate-200 text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>

        <div key={activeTemplate.id} className="mt-4 grid gap-3 md:grid-cols-2">
          {activeTemplate.sections.map((s) => (
            <article
              key={s.title}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900"
            >
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{s.title}</h4>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-slate-600 dark:text-slate-300">
                {s.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <p className="mt-3 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
          {COMMON_TEMPLATE_HEADER}
        </p>
      </Panel>

      <Panel
        title="Prompt library and evidence registers"
        sub="Linked to the authoritative Phase 1 worksheets (GIDs verified live when connected)"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {OVERVIEW_SHEET_LINKS.map((link) => {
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

      <Panel
        title="Phase 1 assessment and boundaries"
        sub="Recorded user-reviewed prompt test outcomes"
      >
        <div className="grid gap-3 sm:grid-cols-4">
          {PHASE1_CATEGORY_SCORES.map((cat) => (
            <div
              key={cat.id}
              className={`rounded-xl border p-3 ${
                cat.isCaveated
                  ? 'border-amber-200 dark:border-amber-900'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">{cat.shortLabel}</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {cat.score}/{cat.maxScore}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
          Recorded total: 96/100 · 20 user-reviewed synthetic prompt tests.
        </p>
        <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
          Not independent validation or evidence of diagnostic accuracy. Four work-up prompts scored
          4/5, but the source record does not identify which disease-specific prompts received those
          scores. The original report retains unresolved full-text review, cervical red-flag detail,
          rotator-cuff surgical criteria and local Egyptian pathway gaps.
        </p>
        <button
          type="button"
          onClick={onOpenTraceability}
          className="mt-3 rounded-lg border border-teal-300 px-3 py-2 text-xs font-semibold text-teal-800 transition hover:bg-teal-50 dark:border-teal-800 dark:text-teal-200 dark:hover:bg-teal-950/30"
        >
          Open full assessment traceability
        </button>
      </Panel>
    </div>
  );
}
