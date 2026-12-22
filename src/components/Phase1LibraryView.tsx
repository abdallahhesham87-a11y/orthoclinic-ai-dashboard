import { useMemo, useState } from 'react';
import { QrCode } from 'lucide-react';
import {
  COMMON_INTAKE_FIELDS,
  COMMON_TEMPLATE_HEADER,
  DOCTOR_FORM_URL,
  GOOGLE_SHEET_BASE_URL,
  INTAKE_TEMPLATES,
  OVERVIEW_SHEET_LINKS,
  PATIENT_FORM_URL,
  PHASE1_CATEGORY_SCORES,
} from '../data/registers';
import type { SheetRow } from '../lib/api';
import { escapeHtml } from '../utils/print';
import { Panel } from './ClinicUI';
import { PrintActionButton } from './PrintButton';
import { QrCodeModal } from './QrCodeModal';

interface Phase1LibraryViewProps {
  gids: Record<string, number>;
  patients: SheetRow[];
  patientsCount: number;
  casesTab: string;
  doctorsCount: number;
  onOpenTraceability: () => void;
}

function isRedFlagRow(r: SheetRow): boolean {
  const status = String(r['Red Flag Status'] ?? r.Red_Flag_Status ?? '').toLowerCase();
  if (status.includes('yes') || status.includes('flag') || status.includes('urgent') || status.includes('true')) {
    return true;
  }
  if (status.includes('no') || status.includes('clear') || status.includes('none')) {
    return false;
  }
  return /urgent|red flag|cauda equina|compartment|absent distal pulse|open fracture|necrotising|rupture|weight loss/i.test(
    String(r['Red Flag Details'] ?? r.Red_Flags ?? '')
  );
}

export function Phase1LibraryView({
  gids,
  patients,
  patientsCount,
  casesTab,
  doctorsCount,
  onOpenTraceability,
}: Phase1LibraryViewProps) {
  const [phase1Disease, setPhase1Disease] = useState<string>('back');
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [headerValues, setHeaderValues] = useState<Record<string, Record<string, string>>>({});
  const [showHeaderFields, setShowHeaderFields] = useState(true);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [formQr, setFormQr] = useState<'patient' | 'doctor' | null>(null);

  const activeTemplate =
    INTAKE_TEMPLATES.find((t) => t.id === phase1Disease) || INTAKE_TEMPLATES[0];

  const trackStats = useMemo(() => {
    if (patients.length === 0) return null;
    const stats = INTAKE_TEMPLATES.map((t) => {
      const matched = patients.filter((p) =>
        String(p.Diagnosis ?? p.Primary_Diagnosis ?? '')
          .toLowerCase()
          .includes(t.diagnosisMatch.toLowerCase())
      );
      return {
        id: t.id,
        count: matched.length,
        redFlags: matched.filter(isRedFlagRow).length,
        pct: ((matched.length / patients.length) * 100).toFixed(1),
      };
    });
    const maxCount = Math.max(...stats.map((s) => s.count));
    const minCount = Math.min(...stats.map((s) => s.count));
    const byId = new Map(
      stats.map((s) => [
        s.id,
        {
          ...s,
          isMost: maxCount > 0 && s.count === maxCount,
          isLeast: minCount !== maxCount && s.count === minCount,
        },
      ])
    );
    return byId;
  }, [patients]);

  const orderedTemplates = useMemo(() => {
    if (!trackStats) return [...INTAKE_TEMPLATES];
    return [...INTAKE_TEMPLATES].sort(
      (a, b) => (trackStats.get(b.id)?.count ?? 0) - (trackStats.get(a.id)?.count ?? 0)
    );
  }, [trackStats]);

  const itemKey = (templateId: string, secIdx: number, itemIdx: number) =>
    `${templateId}:${secIdx}:${itemIdx}`;

  const totalItems = activeTemplate.sections.reduce((sum, s) => sum + s.items.length, 0);
  const checkedCount = activeTemplate.sections.reduce(
    (sum, s, si) =>
      sum +
      s.items.reduce(
        (sSum, _, ii) => sSum + (checkedMap[itemKey(activeTemplate.id, si, ii)] ? 1 : 0),
        0
      ),
    0
  );
  const progressPct = totalItems > 0 ? Math.round((checkedCount / totalItems) * 100) : 0;
  const activeHeader = headerValues[activeTemplate.id] ?? {};

  const toggleItem = (secIdx: number, itemIdx: number) => {
    const key = itemKey(activeTemplate.id, secIdx, itemIdx);
    setCheckedMap((prev) => ({ ...prev, [key]: !prev[key] }));
    setCopyStatus('idle');
  };

  const updateHeaderField = (fieldKey: string, value: string) => {
    setHeaderValues((prev) => ({
      ...prev,
      [activeTemplate.id]: {
        ...(prev[activeTemplate.id] ?? {}),
        [fieldKey]: value,
      },
    }));
    setCopyStatus('idle');
  };

  const resetActiveTemplate = () => {
    setCheckedMap((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((k) => {
        if (k.startsWith(`${activeTemplate.id}:`)) delete next[k];
      });
      return next;
    });
    setHeaderValues((prev) => {
      const next = { ...prev };
      delete next[activeTemplate.id];
      return next;
    });
    setCopyStatus('idle');
  };

  const copyStructuredNote = async () => {
    const stat = trackStats?.get(activeTemplate.id);
    const rankLine = stat
      ? `Track rank (synthetic demo n=${patients.length}): ${stat.count}/${patients.length} (${stat.pct}%), ${stat.redFlags} red-flag case(s)${stat.isMost ? ' [MOST COMMON]' : stat.isLeast ? ' [LEAST COMMON]' : ''}`
      : 'Track rank: live patient database not currently loaded';

    const headerLines = COMMON_INTAKE_FIELDS.map(
      (f) => `- ${f.label}: ${activeHeader[f.key]?.trim() || '________________'}`
    );

    const sectionLines = activeTemplate.sections.flatMap((s, si) => [
      '',
      `## ${s.title}${s.isRedFlag ? ' [RED-FLAG SCREEN]' : ''}`,
      ...s.items.map(
        (item, ii) => `[${checkedMap[itemKey(activeTemplate.id, si, ii)] ? 'x' : ' '}] ${item}`
      ),
    ]);

    const note = [
      `ORTHOCLINIC AI — STRUCTURED DOCTOR INTAKE (${activeTemplate.name.toUpperCase()})`,
      rankLine,
      `Completion: ${checkedCount}/${totalItems} items checked (${progressPct}%)`,
      `Guardrail: ${activeTemplate.guardrailNote}`,
      '',
      '## Common Header',
      ...headerLines,
      ...sectionLines,
      '',
      'NOTE: Synthetic academic demonstration template only. Do not enter real identifiable patient data. Clinician verification and local approval required.',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(note);
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2500);
    } catch {
      setCopyStatus('error');
    }
  };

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
              <div className="inline-flex overflow-hidden rounded-lg">
                <a
                  href={PATIENT_FORM_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 dark:bg-teal-800"
                >
                  Open patient intake form ↗
                </a>
                <button
                  type="button"
                  onClick={() => setFormQr('patient')}
                  title="Patient Form QR Code"
                  aria-label="Patient Form QR Code"
                  className="border-s border-slate-700 bg-slate-800 px-2.5 py-2 text-white transition hover:bg-teal-700 dark:border-teal-700 dark:bg-teal-900"
                >
                  <QrCode className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 dark:border-slate-600">
                <a
                  href={DOCTOR_FORM_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 text-xs font-semibold text-slate-700 transition hover:text-teal-700 dark:text-slate-200"
                >
                  Open doctor assessment form ↗
                </a>
                <button
                  type="button"
                  onClick={() => setFormQr('doctor')}
                  title="Doctor Form QR Code"
                  aria-label="Doctor Form QR Code"
                  className="border-s border-slate-300 px-2.5 py-2 text-slate-700 transition hover:bg-teal-50 hover:text-teal-700 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-teal-950/40"
                >
                  <QrCode className="h-3.5 w-3.5" />
                </button>
              </div>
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
        sub="Interactive clinical history-taking templates ordered from most to least common in the synthetic track"
      >
        {/* Selector ordered by live track frequency when loaded */}
        <div className="print:hidden flex flex-wrap gap-2">
          {orderedTemplates.map((t) => {
            const stat = trackStats?.get(t.id);
            const active = phase1Disease === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setPhase1Disease(t.id);
                  setCopyStatus('idle');
                }}
                className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                  active
                    ? 'border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/40 dark:text-teal-100'
                    : 'border-slate-200 text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <span>{t.name}</span>
                {stat && (
                  <span className="text-[10px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                    {stat.count}/{patients.length} ({stat.pct}%)
                  </span>
                )}
                {stat?.isMost && (
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
                    Most common
                  </span>
                )}
                {stat?.isLeast && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                    Least common
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Printable active template wrapper */}
        <div
          id="printable-intake-template"
          key={activeTemplate.id}
          className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/60"
        >
          {/* Template heading + action controls */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  {activeTemplate.name}
                </h4>
                {trackStats?.get(activeTemplate.id)?.isMost && (
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
                    Most common in track
                  </span>
                )}
                {trackStats?.get(activeTemplate.id)?.isLeast && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                    Least common in track
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {trackStats?.get(activeTemplate.id)
                  ? `Synthetic demo cohort: ${trackStats.get(activeTemplate.id)!.count}/${patients.length} cases (${trackStats.get(activeTemplate.id)!.pct}%) · ${trackStats.get(activeTemplate.id)!.redFlags} flagged red-flag case(s). Not real clinic prevalence.`
                  : 'Structured history-taking checklist (live case frequency will appear when the patient database tab is reachable).'}
              </p>
            </div>

            <div className="print:hidden flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHeaderFields((v) => !v)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {showHeaderFields ? 'Hide header' : 'Show header'}
              </button>
              <button
                type="button"
                onClick={resetActiveTemplate}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => void copyStructuredNote()}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 dark:bg-teal-800"
              >
                {copyStatus === 'copied'
                  ? 'Copied!'
                  : copyStatus === 'error'
                    ? 'Copy failed'
                    : 'Copy structured note'}
              </button>
              <PrintActionButton
                label="Print form"
                title={`Structured Doctor Intake — ${activeTemplate.name}`}
                subtitle={`Checklist progress: ${checkedCount}/${totalItems} (${progressPct}%) · Synthetic template`}
                filename={`intake-${activeTemplate.id}`}
                getBodyHtml={() => `
                  <div class="section section-warn">
                    <strong>Evidence guardrail:</strong> ${escapeHtml(activeTemplate.guardrailNote)}
                  </div>
                  <div class="section section-muted">
                    <h3>Header / Case Fields</h3>
                    <div class="grid-2">
                      ${COMMON_INTAKE_FIELDS.map(
                        (f) => `<div><strong>${escapeHtml(f.label)}:</strong> ${escapeHtml(activeHeader[f.key] || '—')}</div>`
                      ).join('')}
                    </div>
                  </div>
                  ${activeTemplate.sections
                    .map(
                      (s, si) => `
                    <div class="section ${s.isRedFlag ? 'section-warn' : ''}">
                      <h3>${escapeHtml(s.title)}${s.isRedFlag ? ' (Red Flags)' : ''}</h3>
                      <ul style="list-style:none;padding-inline-start:0;">
                        ${s.items
                          .map((item, ii) => {
                            const checked = Boolean(checkedMap[itemKey(activeTemplate.id, si, ii)]);
                            return `<li>${checked ? '☑' : '☐'} ${escapeHtml(item)}</li>`;
                          })
                          .join('')}
                      </ul>
                    </div>`
                    )
                    .join('')}
                `}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 px-2.5 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-50 dark:border-teal-800 dark:text-teal-200 dark:hover:bg-teal-950/30"
              />
            </div>
          </div>

          {/* Checklist progress bar */}
          <div className="print:hidden">
            <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <span>History-taking checklist progress</span>
              <span className="tabular-nums">
                {checkedCount} / {totalItems} ({progressPct}%)
              </span>
            </div>
            <progress
              max={totalItems || 1}
              value={checkedCount}
              aria-label="History-taking checklist progress"
              className="h-2 w-full overflow-hidden rounded-full accent-teal-600 [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-teal-600 [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-slate-100 dark:[&::-webkit-progress-bar]:bg-slate-800 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-teal-600"
            />
          </div>

          {/* Clinical guardrail banner */}
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <b>Evidence guardrail:</b> {activeTemplate.guardrailNote}
          </div>

          {/* Common Header blank form fields */}
          {showHeaderFields && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Common header
                </h5>
                <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Synthetic / academic use only — do not enter identifiable patient info
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {COMMON_INTAKE_FIELDS.map((field) => (
                  <label key={field.key} className="block">
                    <span className="mb-1 block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {field.label}
                    </span>
                    <input
                      type="text"
                      value={activeHeader[field.key] ?? ''}
                      onChange={(e) => updateHeaderField(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-teal-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Structured interactive sections */}
          <div className="grid gap-3 md:grid-cols-2">
            {activeTemplate.sections.map((s, si) => (
              <article
                key={s.title}
                className={`rounded-xl border p-4 ${
                  s.isRedFlag
                    ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900/80 dark:bg-rose-950/20'
                    : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h4
                    className={`text-sm font-semibold ${
                      s.isRedFlag
                        ? 'text-rose-900 dark:text-rose-200'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {s.title}
                  </h4>
                  {s.isRedFlag && (
                    <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                      Red-flag screen
                    </span>
                  )}
                </div>

                <ul className="mt-2.5 space-y-2">
                  {s.items.map((item, ii) => {
                    const checked = Boolean(checkedMap[itemKey(activeTemplate.id, si, ii)]);
                    return (
                      <li key={item}>
                        <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-5 text-slate-700 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleItem(si, ii)}
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-teal-700"
                          />
                          <span className={checked ? 'line-through opacity-60' : ''}>{item}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))}
          </div>

          <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
            {COMMON_TEMPLATE_HEADER}
          </p>
        </div>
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

      <QrCodeModal
        open={formQr !== null}
        title={formQr === 'doctor' ? 'Doctor Assessment Google Form' : 'Patient Intake Google Form'}
        referenceId={formQr === 'doctor' ? 'DOCTOR-FORM' : 'PATIENT-FORM'}
        value={formQr === 'doctor' ? DOCTOR_FORM_URL : PATIENT_FORM_URL}
        subtitle={
          formQr === 'doctor'
            ? 'Scan to open the Doctor Assessment Form'
            : 'Scan to open the Patient Intake Form'
        }
        onClose={() => setFormQr(null)}
      />
    </div>
  );
}
