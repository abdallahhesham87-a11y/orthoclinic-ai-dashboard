import { useMemo, useState } from 'react';
import type { SheetRow } from '../lib/api';
import {
  clean,
  excerpt,
  getShortReviewBadge,
  isDemoEligibleCase,
  isDemoReviewedStatus,
  isReviewedStatus,
  readable,
  tone,
} from '../utils/formatters';
import { Note, Panel } from './ClinicUI';
import { ConfirmReviewModal } from './ConfirmReviewModal';

interface ReportsViewProps {
  reports: SheetRow[];
  selectedReportId: string;
  onSelectReport: (reportId: string) => void;
  onSubmitDemoReview: (report: SheetRow, reviewerName: string) => Promise<void>;
}

export function ReportsView({
  reports,
  selectedReportId,
  onSelectReport,
  onSubmitDemoReview,
}: ReportsViewProps) {
  const [reviewer, setReviewer] = useState('');
  const [attested, setAttested] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const ordered = useMemo(() => [...reports].reverse(), [reports]);
  const byId = useMemo(() => new Map(reports.map((r) => [r.Report_ID, r])), [reports]);
  const selected =
    selectedReportId && byId.has(selectedReportId) ? byId.get(selectedReportId) : ordered[0];

  const demoEligible = !!selected && isDemoEligibleCase(selected.Case_ID);
  const alreadyReviewed = !!selected && isReviewedStatus(selected.Review_Status);
  const isDemoReviewed = !!selected && isDemoReviewedStatus(selected.Review_Status);

  function handleSelect(id: string) {
    onSelectReport(id);
    setReviewer('');
    setAttested(false);
    setConfirmOpen(false);
    setMessage('');
  }

  function requestSignoffConfirmation() {
    if (!selected || !demoEligible || !reviewer.trim() || !attested) return;
    if (!selected.Patient_Version_EN || !selected.Patient_Version_AR) {
      setMessage('Both English and Arabic patient drafts must exist before demo review.');
      return;
    }
    if (isReviewedStatus(selected.Review_Status)) {
      setMessage('This report already has a review record.');
      return;
    }
    setMessage('');
    setConfirmOpen(true);
  }

  async function confirmSignoff() {
    if (!selected || !demoEligible || !reviewer.trim()) return;
    setSaving(true);
    setMessage('');
    try {
      await onSubmitDemoReview(selected, reviewer.trim());
      setMessage('Synthetic demo review saved to Google Sheets. Patient release remains on HOLD.');
      setReviewer('');
      setAttested(false);
      setConfirmOpen(false);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Sign-off could not be saved.');
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid min-w-0 gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
      <Panel title="Report library" sub={`${reports.length} live records`}>
        {ordered.length === 0 ? (
          <p className="text-sm leading-6 text-slate-500">
            No reports yet. Submit a doctor assessment to generate the first draft.
          </p>
        ) : (
          <div className="space-y-2">
            {ordered.map((r) => (
              <button
                key={r.Report_ID || r._row}
                type="button"
                data-sk-anchor={`report-${r.Report_ID}`}
                onClick={() => handleSelect(r.Report_ID)}
                className={`w-full min-w-0 rounded-xl border p-4 text-left transition ${
                  selected?.Report_ID === r.Report_ID
                    ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/30'
                    : 'border-slate-200 hover:border-teal-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <b className="text-sm text-slate-900 dark:text-white">{clean(r.Case_ID)}</b>
                  <span
                    className={`rounded-full border px-2 py-1 text-[9px] font-bold ${tone(
                      clean(r.Red_Flag_Status, r.Review_Status)
                    )}`}
                  >
                    {getShortReviewBadge(r.Review_Status)}
                  </span>
                </div>
                <div className="mt-2 break-words text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                  {clean(r.Generated_At, 'Date unavailable')}
                </div>
                {isDemoEligibleCase(r.Case_ID) && (
                  <div className="mt-1.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                    Demo-review eligible
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </Panel>

      {selected ? (
        <div
          key={selected.Report_ID}
          data-sk-anchor={`doctor-report-${selected.Report_ID}`}
          className="min-w-0 space-y-5"
        >
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-[.17em] text-teal-700 dark:text-teal-300">
                  CLINICAL DOCUMENTATION
                </div>
                <h3 className="mt-2 break-words text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {clean(selected.Case_ID)}
                </h3>
                <p className="mt-1 break-words text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Report {clean(selected.Report_ID)} · Row {selected._row} · Generated{' '}
                  {clean(selected.Generated_At)}
                </p>
              </div>
              <span
                className={`rounded-full border px-3 py-2 text-[10px] font-bold ${tone(
                  clean(selected.Review_Status)
                )}`}
              >
                {clean(selected.Review_Status, 'Pending doctor review')}
              </span>
            </div>

            <div className={`mt-5 rounded-xl border p-4 ${tone(clean(selected.Red_Flag_Status))}`}>
              <div className="text-[10px] font-bold uppercase tracking-wider">Safety status</div>
              <p className="mt-2 break-words text-sm font-semibold leading-6">
                {excerpt(selected.Red_Flag_Status, 320)}
              </p>
              {String(selected.Red_Flag_Status ?? '').length > 320 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold">
                    Read full safety explanation
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                    {readable(selected.Red_Flag_Status)}
                  </p>
                </details>
              )}
            </div>

            <div className="mt-5">
              <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Case summary
              </div>
              <p className="break-words text-sm leading-7 text-slate-700 dark:text-slate-200">
                {excerpt(selected.Patient_Summary, 360)}
              </p>
              {String(selected.Patient_Summary ?? '').length > 360 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-teal-700 dark:text-teal-300">
                    Expand full summary
                  </summary>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200">
                    {readable(selected.Patient_Summary)}
                  </p>
                </details>
              )}
            </div>
          </section>

          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            <Note title="S · Subjective" body={selected.Subjective_S} />
            <Note title="O · Objective" body={selected.Objective_O} />
            <Note title="A · Assessment" body={selected.Assessment_A} />
            <Note title="P · Plan" body={selected.Plan_P} />
          </div>

          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            <Note
              title="Missing information & data quality"
              body={selected.Missing_Information}
              limit={170}
            />
            <Note
              title="Evidence & clinical guardrails"
              body={selected.Evidence_Notes}
              limit={190}
            />
          </div>

          <Panel
            title="Patient versions"
            sub="Synthetic demonstration only · patient release permanently held"
          >
            <div className="grid min-w-0 gap-4 md:grid-cols-2">
              <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    English patient version
                  </h4>
                  <span
                    className={
                      isDemoReviewed
                        ? 'rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : 'rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                    }
                  >
                    {isDemoReviewed ? 'Demo reviewed' : 'HOLD'}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200">
                  {clean(selected.Patient_Version_EN, 'English patient draft not generated.')}
                </p>
              </section>

              <section
                dir="rtl"
                className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    النسخة العربية للمريض
                  </h4>
                  <span
                    className={
                      isDemoReviewed
                        ? 'rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                        : 'rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                    }
                  >
                    {isDemoReviewed ? 'مراجعة تجريبية' : 'موقوفة — عرض تجريبي فقط'}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-right text-sm leading-8 text-slate-700 dark:text-slate-200">
                  {clean(selected.Patient_Version_AR, 'لم يتم إنشاء النسخة العربية.')}
                </p>
              </section>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <b>AI consistency check:</b>{' '}
              {clean(
                selected.Patient_Version_QA,
                'No AI consistency check recorded. Doctor must review both language versions independently.'
              )}
              <br />
              Release status: HOLD — SYNTHETIC DEMONSTRATION ONLY; NO PATIENT RELEASE
            </div>
          </Panel>

          <Panel
            title="Demo clinician review"
            sub="Synthetic academic simulation only · writes to Google Sheets after confirmation"
          >
            <p className="mb-4 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
              Review the SOAP draft, safety status, missing information, evidence notes, and both
              patient-language versions. Compare them with the synthetic source case in the patient
              database and Doctor_Responses worksheets. This records an academic demo review only;
              it is not a real-patient clinical signature or permission to release a report.
            </p>

            {selected.Doctor_Reviewer && (
              <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                Demo review recorded by <b>{selected.Doctor_Reviewer}</b> ·{' '}
                {clean(selected.Doctor_Signoff_Date)} · synthetic case only
              </div>
            )}

            {demoEligible ? (
              <div className="max-w-xl">
                <label className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Demo reviewer name
                </label>
                <input
                  value={reviewer}
                  onChange={(e) => setReviewer(e.target.value)}
                  placeholder="Enter your name for the academic demonstration"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-teal-600 dark:border-slate-600 dark:bg-slate-900"
                />
                <label className="mt-4 flex items-start gap-3 text-xs leading-6 text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={attested}
                    onChange={(e) => setAttested(e.target.checked)}
                    className="mt-1"
                  />
                  I confirm that I reviewed this synthetic demonstration report for academic
                  evaluation. This is not a real-patient approval or release authorization.
                </label>
                <button
                  type="button"
                  onClick={requestSignoffConfirmation}
                  disabled={saving || !reviewer.trim() || !attested || alreadyReviewed}
                  className="mt-4 rounded-xl bg-slate-900 px-5 py-3 text-xs font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-teal-800"
                >
                  {saving ? 'Saving demo review…' : 'Record demo review'}
                </button>
                {message && (
                  <p role="status" className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {message}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                Demo review recording is restricted to synthetic cases ORTHO-003 and ORTHO-004.
                Other reports cannot be signed from this prototype.
              </div>
            )}
          </Panel>

          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
            {readable(
              selected.AI_Disclaimer,
              'AI documentation support only. Not a diagnosis or treatment order. Doctor verification and sign-off required.'
            )}
          </p>

          <ConfirmReviewModal
            open={confirmOpen}
            caseId={clean(selected.Case_ID)}
            reportId={clean(selected.Report_ID)}
            rowNumber={selected._row}
            reviewerName={reviewer.trim()}
            saving={saving}
            onCancel={() => setConfirmOpen(false)}
            onConfirm={confirmSignoff}
          />
        </div>
      ) : (
        <Panel title="No report selected" sub="Doctor output">
          <p className="text-sm leading-6 text-slate-500">
            Choose a report from the library to review it.
          </p>
        </Panel>
      )}
    </div>
  );
}
