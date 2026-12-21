import { useState } from 'react';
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
import { snapshotElementForPrint } from '../utils/print';
import { Panel } from './ClinicUI';
import { PrintActionButton } from './PrintButton';

interface TraceabilityViewProps {
  gids: Record<string, number>;
  traceabilityRows: SheetRow[];
}

const TOOL_JUSTIFICATION_ROWS = [
  {
    tool: 'Google Forms',
    role: 'Structured patient intake and doctor assessment entry points',
    why: 'Zero-cost, mobile-friendly forms with built-in response validation and direct sheet capture for rapid academic prototyping.',
    limits: 'No clinical EHR identity verification or encryption-at-rest governance for real PHI; strictly synthetic/demo inputs only.',
  },
  {
    tool: 'Google Sheets',
    role: 'Central database (OrthoClinic_AI_Database) and 43-row synthetic case table (orthopedic_clinic_43_redflags)',
    why: 'Auditable, human-readable registers (Pathways, Evidence E01–E30, Source Audit, Traceability, SOAP drafts) inspectable by reviewers without SQL tooling.',
    limits: 'Not a validated clinical EHR, lacks row-level RBAC/tamper-evident audit logs, and stores data outside Egypt. Private Patient_Responses tab is excluded from the dashboard.',
  },
  {
    tool: 'Zapier (external, untouched)',
    role: 'Event-triggered SOAP drafter, Daily 8:00 AM digest, and Weekly Sunday 9:00 AM guideline watch',
    why: 'Connects Google Forms/Sheets quickly without rebuilding custom webhook infrastructure or exposing automation credentials in the UI.',
    limits: 'Free-text/gibberish inputs can cause LLM hallucination unless form validation and prompt guardrails are enforced; delivery receipts require separate verification.',
  },
  {
    tool: 'Google Cloud Service Account (server-side)',
    role: 'Backend authentication for /api/data, /api/meta, and ORTHO-003/004 demo sign-offs',
    why: 'Allows a directly shareable TA/reviewer link with zero end-user Google Sign-In while keeping credentials private in server environment variables.',
    limits: 'Broad spreadsheet-level sharing scope; requires rotation/least-privilege access and cannot substitute for individual authenticated clinician identities.',
  },
  {
    tool: 'React + Vite + Tailwind CSS + Recharts',
    role: '6-tab Clinical Command Center dashboard preserving the Looker Studio analytics layout',
    why: 'Responsive, dark/light-capable SPA rendering live charts, red-flag tables, RTL Arabic drafts, interactive intake checklists, and traceability registers.',
    limits: 'Client-side rendering only; all safety gates (review eligibility, duplicate checks, private-tab filtering) are enforced server-side.',
  },
  {
    tool: 'Node.js / Express + Vercel Serverless (/api/*)',
    role: 'API proxy layer for Sheets access, demo sign-off locking, and Gemini consultation',
    why: 'Zero-cost public hosting on Vercel Hobby (and compatible with Node 22 Express locally) with server-side validation, caching, and rate limiting.',
    limits: 'Not HIPAA/PDPC-certified healthcare hosting; in-memory rate limits reset across serverless cold starts.',
  },
  {
    tool: 'Gemini (gemini-helium via @google/genai)',
    role: 'Aggregate-only clinic data consultation panel (store: false)',
    why: 'Fast, low-cost structured JSON Q&A grounded solely in a server-built aggregate count snapshot rather than individual patient rows.',
    limits: 'May misinterpret missing context; outputs carry an explicit limitations note and are barred from diagnosis, triage, prescribing, or individual patient advice.',
  },
] as const;

const SAFETY_STATEMENT_TEXT = `ORTHOCLINIC AI — ONE-PAGE SAFETY & GOVERNANCE STATEMENT
Status: Academic Demonstration Prototype · Not Approved for Real Patient Care

1. SYNTHETIC DATA SCOPE
All patient cases (orthopedic_clinic_43_redflags, SOAP_Reports ORTHO-003/004, and prompt tests) are synthetic demonstration records. They do not represent real patients, clinic prevalence, epidemiology, clinical outcomes, or a validated basis for care. The dashboard deliberately excludes the raw Patient_Responses worksheet and sends only server-computed aggregate counts to the AI consultation panel (with store: false).

2. HUMAN CHECKPOINTS & APPROVAL GATES
• All AI-generated SOAP notes are drafts requiring named clinician review before any action.
• Bilingual English and Arabic patient-facing drafts remain permanently on HOLD (no autonomous release).
• Demo review sign-off is enforced on the server strictly for synthetic cases ORTHO-003 and ORTHO-004, requiring a reviewer name, explicit attestation checkbox, existing EN/AR drafts, and no prior review record.
• Clinicians verify red-flag findings, differential diagnoses, missing information, and local facility pathways independently.

3. WHAT AI MAY NOT DO
• Diagnose patients, assign final triage/acuity dispositions, or rule out serious pathology autonomously.
• Prescribe medications, adjust doses, authorize imaging/interventions, or override clinician judgment.
• Send unsigned or unverified communications directly to patients in English or Arabic.
• Invent missing clinical findings, fabricate evidence citations, or attribute unverified cutoffs (e.g., numeric CTS-6 thresholds are NOT attributed to AAOS 2024).
• Claim diagnostic accuracy, clinical effectiveness, or safety without ethics-approved prospective validation.

4. EGYPTIAN LAW NO. 151 OF 2020 (PERSONAL DATA PROTECTION LAW — PDPL) & COMPLIANCE
Under Egypt's Personal Data Protection Law (Law No. 151/2020), health/medical records constitute sensitive personal data requiring heightened protections, explicit legal basis/consent, purpose limitation, data minimization, technical/organizational security safeguards, breach-notification procedures, and strict controls/permits before cross-border data transfers. Because Google Forms, Google Sheets, Zapier, Vercel, and Gemini process data outside Egypt, NO real identifiable patient data may be entered into this prototype until ALL of the following are completed:
• Formal Egyptian legal/DPO review, data-flow mapping, and required Personal Data Protection Center (PDPC) licenses/permits for processing and cross-border transfer.
• Independent security testing, authenticated clinician RBAC, and tamper-evident audit logging.
• Facility-specific referral directories, approved imaging/lab/antimicrobial formularies, and signed orthopaedic approval of every adopted pathway.
• Ethics-approved prospective clinical validation.

References: Phase 1 Evidence Review (18 December 2026); GAHAR governance standards; EDA Essential Medicine List 2025; Egyptian Law No. 151/2020 (PDPL).`;

export function TraceabilityView({ gids, traceabilityRows }: TraceabilityViewProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  const copySafetyStatement = async () => {
    try {
      await navigator.clipboard.writeText(SAFETY_STATEMENT_TEXT);
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2500);
    } catch {
      setCopyStatus('error');
    }
  };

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

      <Panel
        title="Tool justification table"
        sub="Architecture rationale, clinical role, and privacy/governance limits of each component"
      >
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <th className="whitespace-nowrap px-3 py-2.5 font-semibold">Tool / Layer</th>
                <th className="px-3 py-2.5 font-semibold">Role in OrthoClinic AI</th>
                <th className="px-3 py-2.5 font-semibold">Why chosen</th>
                <th className="px-3 py-2.5 font-semibold">Limitations &amp; governance note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top dark:divide-slate-800">
              {TOOL_JUSTIFICATION_ROWS.map((row) => (
                <tr key={row.tool} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-900 dark:text-white">
                    {row.tool}
                  </td>
                  <td className="px-3 py-3 leading-5 text-slate-700 dark:text-slate-200">
                    {row.role}
                  </td>
                  <td className="px-3 py-3 leading-5 text-slate-600 dark:text-slate-300">
                    {row.why}
                  </td>
                  <td className="px-3 py-3 leading-5 text-slate-600 dark:text-slate-300">
                    {row.limits}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        title="One-page safety & governance statement"
        sub="Synthetic data · human checkpoints · AI prohibitions · Egyptian Law No. 151/2020"
      >
        <div className="print:hidden mb-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void copySafetyStatement()}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800 dark:bg-teal-800"
          >
            {copyStatus === 'copied'
              ? 'Copied!'
              : copyStatus === 'error'
                ? 'Copy failed'
                : 'Copy safety statement'}
          </button>
          <PrintActionButton
            label="Print page"
            title="OrthoClinic AI — Safety & Data Governance Statement"
            subtitle="Synthetic Data · Human Checkpoints · Egyptian Law 151/2020"
            filename="orthoclinic-safety-governance"
            getBodyHtml={() =>
              snapshotElementForPrint(document.querySelector('[data-print="trace-safety"]'))
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 px-2.5 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-50 dark:border-teal-800 dark:text-teal-200 dark:hover:bg-teal-950/30"
          />
        </div>

        <article
          data-print="trace-safety"
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-xs leading-6 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <div className="border-b border-slate-200 pb-3 dark:border-slate-700">
            <div className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">
              ACADEMIC DEMONSTRATION PROTOTYPE · NOT FOR REAL PATIENT CARE
            </div>
            <h4 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
              OrthoClinic AI — Safety &amp; Data Governance Statement
            </h4>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                1. Synthetic data scope
              </h5>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>
                  All case-log rows (<code>orthopedic_clinic_43_redflags</code>), SOAP drafts (
                  <code>ORTHO-003</code> / <code>ORTHO-004</code>), and prompt tests are synthetic
                  demonstration data.
                </li>
                <li>
                  They do not represent real patients, clinic prevalence, clinical outcomes, or a
                  basis for patient-care decisions.
                </li>
                <li>
                  Raw <code>Patient_Responses</code> submissions are excluded from the dashboard,
                  and AI consultation receives server-built aggregate counts only (
                  <code>store: false</code>).
                </li>
              </ul>
            </section>

            <section className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 dark:border-teal-900 dark:bg-teal-950/20">
              <h5 className="text-xs font-bold uppercase tracking-wider text-teal-900 dark:text-teal-200">
                2. Human checkpoints &amp; approval gates
              </h5>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>Every AI-generated SOAP note is a draft requiring clinician review.</li>
                <li>English and Arabic patient versions remain permanently on <b>HOLD</b>.</li>
                <li>
                  Demo review sign-off is restricted server-side strictly to{' '}
                  <code>ORTHO-003</code> and <code>ORTHO-004</code>, requiring reviewer name,
                  attestation checkbox, existing EN/AR drafts, and no prior review record.
                </li>
                <li>
                  Clinicians independently verify red flags, differentials, missing data, and local
                  pathways.
                </li>
              </ul>
            </section>

            <section className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 dark:border-rose-900 dark:bg-rose-950/20">
              <h5 className="text-xs font-bold uppercase tracking-wider text-rose-900 dark:text-rose-200">
                3. What AI may not do
              </h5>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>
                  Diagnose patients, perform autonomous triage, or rule out serious pathology.
                </li>
                <li>Prescribe, adjust doses, order tests/procedures, or override clinicians.</li>
                <li>Send unsigned or unverified English/Arabic communication to patients.</li>
                <li>
                  Invent missing facts or misattribute unverified cutoffs (no numeric CTS-6 cutoffs
                  attributed to AAOS 2024).
                </li>
                <li>
                  Claim diagnostic accuracy or clinical safety prior to ethics-approved prospective
                  validation.
                </li>
              </ul>
            </section>

            <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900 dark:bg-amber-950/20">
              <h5 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                4. Egyptian Law No. 151/2020 (PDPL)
              </h5>
              <p className="mt-2">
                Health/medical records are <b>sensitive personal data</b> under Egypt&apos;s
                Personal Data Protection Law (<b>Law No. 151/2020</b>), requiring heightened
                safeguards, explicit legal basis/consent, purpose limitation, data minimization,
                security controls, breach notification, and permits for cross-border transfers.
              </p>
              <p className="mt-2">
                Because Google Forms/Sheets, Zapier, Vercel, and Gemini operate outside Egypt,{' '}
                <b>no identifiable patient data</b> may be entered until legal/DPO review, PDPC
                licensing/permits, RBAC/audit logging, security testing, local pathway sign-off,
                and prospective validation are complete.
              </p>
            </section>
          </div>
        </article>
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
