import { useMemo, useState } from 'react';
import { AlertTriangle, Edit3, History, RotateCcw, Save } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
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
import { normalizePatientId } from '../utils/localPatientSafety';
import { escapeHtml } from '../utils/print';
import { Note, Panel } from './ClinicUI';
import { ConfirmReviewModal } from './ConfirmReviewModal';
import { PrintActionButton } from './PrintButton';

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
  const { isAr, t } = useLanguage();
  const { soapVersions, saveSoapDraftVersion, referrals, attachments } = useWorkspace();

  const [reviewer, setReviewer] = useState('');
  const [attested, setAttested] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  // Browser-local editable SOAP draft sandbox with version history
  const [editMode, setEditMode] = useState(false);
  const [editorName, setEditorName] = useState('');
  const [editNote, setEditNote] = useState('');
  const [draftFields, setDraftFields] = useState({
    Subjective_S: '',
    Objective_O: '',
    Assessment_A: '',
    Plan_P: '',
  });
  const [showHistory, setShowHistory] = useState(false);

  const ordered = useMemo(() => [...reports].reverse(), [reports]);
  const byId = useMemo(() => new Map(reports.map((r) => [r.Report_ID, r])), [reports]);
  const selected =
    selectedReportId && byId.has(selectedReportId) ? byId.get(selectedReportId) : ordered[0];

  // Detect duplicate SOAP reports for the same Case_ID (e.g., SOAP-ORTHO-004-7)
  const caseIdCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reports) {
      const cid = clean(r.Case_ID, '');
      if (cid) counts.set(cid, (counts.get(cid) ?? 0) + 1);
    }
    return counts;
  }, [reports]);

  const demoEligible = !!selected && isDemoEligibleCase(selected.Case_ID);
  const alreadyReviewed = !!selected && isReviewedStatus(selected.Review_Status);
  const isDemoReviewed = !!selected && isDemoReviewedStatus(selected.Review_Status);
  const selectedVersions = selected ? soapVersions[clean(selected.Report_ID)] ?? [] : [];
  const selectedCaseNorm = selected ? normalizePatientId(clean(selected.Case_ID)) : '';
  const linkedLocalReferrals = useMemo(
    () => (selectedCaseNorm ? referrals.filter((r) => normalizePatientId(r.caseId) === selectedCaseNorm) : []),
    [referrals, selectedCaseNorm]
  );
  const linkedAttachments = useMemo(
    () => (selectedCaseNorm ? attachments.filter((a) => normalizePatientId(a.caseId) === selectedCaseNorm) : []),
    [attachments, selectedCaseNorm]
  );
  const latestLocalDraft = selectedVersions[0];

  function handleSelect(id: string) {
    onSelectReport(id);
    setReviewer('');
    setAttested(false);
    setConfirmOpen(false);
    setMessage('');
    setEditMode(false);
    setShowHistory(false);
  }

  function enterEditMode() {
    if (!selected) return;
    setDraftFields({
      Subjective_S: latestLocalDraft?.Subjective_S ?? readable(selected.Subjective_S, ''),
      Objective_O: latestLocalDraft?.Objective_O ?? readable(selected.Objective_O, ''),
      Assessment_A: latestLocalDraft?.Assessment_A ?? readable(selected.Assessment_A, ''),
      Plan_P: latestLocalDraft?.Plan_P ?? readable(selected.Plan_P, ''),
    });
    setEditorName(reviewer || '');
    setEditNote('');
    setEditMode(true);
  }

  function handleSaveDraftVersion() {
    if (!selected) return;
    saveSoapDraftVersion(clean(selected.Report_ID), {
      editorName: editorName.trim() || 'Academic Reviewer',
      note: editNote.trim() || 'Edited local SOAP draft',
      ...draftFields,
    });
    setEditMode(false);
    setShowHistory(true);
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
    <div className="grid min-w-0 gap-5 xl:grid-cols-[290px_minmax(0,1fr)]">
      <Panel
        title={isAr ? 'مكتبة التقارير' : 'Report library'}
        sub={`${reports.length} ${isAr ? 'سجل مباشر' : 'live records'}`}
        className="print:hidden"
      >
        {ordered.length === 0 ? (
          <p className="text-sm leading-6 text-slate-500">
            {isAr
              ? 'لا توجد تقارير بعد. أرسل تقييم الطبيب لإنشاء أول مسودة.'
              : 'No reports yet. Submit a doctor assessment to generate the first draft.'}
          </p>
        ) : (
          <div className="space-y-2">
            {ordered.map((r) => {
              const isDup = (caseIdCounts.get(clean(r.Case_ID)) ?? 0) > 1;
              const localCount = (soapVersions[clean(r.Report_ID)] ?? []).length;
              return (
                <button
                  key={r.Report_ID || r._row}
                  type="button"
                  data-sk-anchor={`report-${r.Report_ID}`}
                  onClick={() => handleSelect(r.Report_ID)}
                  className={`w-full min-w-0 rounded-xl border p-3.5 text-start transition ${
                    selected?.Report_ID === r.Report_ID
                      ? 'border-teal-500 bg-teal-50/80 dark:bg-teal-950/35'
                      : 'border-slate-200 hover:border-teal-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <b className="font-mono text-xs text-slate-900 dark:text-white">
                      {clean(r.Case_ID)}
                    </b>
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {getShortReviewBadge(r.Review_Status)}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {clean(r.Report_ID)} · {clean(r.Generated_At, 'Date unavailable')}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
                    {isDemoEligibleCase(r.Case_ID) && (
                      <span className="font-semibold text-teal-700 dark:text-teal-400">
                        {isAr ? 'مؤهل للمراجعة التجريبية' : 'Demo-review eligible'}
                      </span>
                    )}
                    {isDup && (
                      <span className="font-semibold text-amber-700 dark:text-amber-300">
                        {isAr ? 'حالة مكررة' : 'Duplicate Case_ID'}
                      </span>
                    )}
                    {localCount > 0 && (
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        {localCount} {isAr ? 'مسودة معدّلة' : 'local edit(s)'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      {selected ? (
        <div
          key={selected.Report_ID}
          data-sk-anchor={`doctor-report-${selected.Report_ID}`}
          className="min-w-0 space-y-5"
        >
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1829]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                  {isAr ? 'التوثيق السريري (SOAP)' : 'Clinical documentation (SOAP)'}
                </div>
                <h3 className="mt-1 break-words font-mono text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {clean(selected.Case_ID)}
                </h3>
                <p className="mt-1 break-words text-xs leading-5 text-slate-500 dark:text-slate-400">
                  Report {clean(selected.Report_ID)} · Row {selected._row} · Generated{' '}
                  {clean(selected.Generated_At)}
                </p>
              </div>

              <div className="print:hidden flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={enterEditMode}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {isAr ? 'تعديل المسودة' : 'Edit draft'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHistory((h) => !h)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200"
                >
                  <History className="h-3.5 w-3.5" />
                  {isAr ? 'الإصدارات' : 'History'} ({selectedVersions.length})
                </button>
                <PrintActionButton
                  label={t.common.print}
                  title={`SOAP Report — ${clean(selected.Case_ID)}`}
                  subtitle={`Report ${clean(selected.Report_ID)} · ${clean(selected.Review_Status, 'Pending doctor review')} · Generated ${clean(selected.Generated_At)}`}
                  filename={`soap-${clean(selected.Case_ID)}-${clean(selected.Report_ID)}`}
                  getBodyHtml={() => `
                    <div class="section section-warn">
                      <strong>Safety &amp; Red-Flag Status (${escapeHtml(clean(selected.Review_Status, 'Pending doctor review'))}):</strong><br/>
                      ${escapeHtml(readable(selected.Red_Flag_Status, 'Not documented'))}
                    </div>
                    <div class="section section-muted">
                      <h3>Patient Summary</h3>
                      <div class="pre-block">${escapeHtml(readable(selected.Patient_Summary, 'Not documented'))}</div>
                    </div>
                    <div class="grid-2">
                      <div class="section">
                        <h3>S — Subjective</h3>
                        <div class="pre-block">${escapeHtml(latestLocalDraft?.Subjective_S ?? readable(selected.Subjective_S, 'Not documented'))}</div>
                      </div>
                      <div class="section">
                        <h3>O — Objective</h3>
                        <div class="pre-block">${escapeHtml(latestLocalDraft?.Objective_O ?? readable(selected.Objective_O, 'Not documented'))}</div>
                      </div>
                      <div class="section">
                        <h3>A — Assessment</h3>
                        <div class="pre-block">${escapeHtml(latestLocalDraft?.Assessment_A ?? readable(selected.Assessment_A, 'Not documented'))}</div>
                      </div>
                      <div class="section">
                        <h3>P — Plan</h3>
                        <div class="pre-block">${escapeHtml(latestLocalDraft?.Plan_P ?? readable(selected.Plan_P, 'Not documented'))}</div>
                      </div>
                    </div>
                    <div class="grid-2">
                      <div class="section section-muted">
                        <h3>Missing Information</h3>
                        <div class="pre-block">${escapeHtml(readable(selected.Missing_Information, 'None listed'))}</div>
                      </div>
                      <div class="section section-muted">
                        <h3>Evidence Notes</h3>
                        <div class="pre-block">${escapeHtml(readable(selected.Evidence_Notes, 'None listed'))}</div>
                      </div>
                    </div>
                    <div class="section section-warn">
                      <h3>Referral Draft — Not Sent (AI-Generated — Clinician Review Required)</h3>
                      <p><strong>Status:</strong> ${escapeHtml(readable(selected.Referral_Status, 'Not requested'))}</p>
                      <div class="pre-block" style="margin-top:6px;">${escapeHtml(readable(selected.Referral_Draft, 'No referral draft recorded'))}</div>
                      <p style="margin-top:6px;font-size:11px;"><strong>Referral QA:</strong> ${escapeHtml(readable(selected.Referral_QA, 'Referral recipient and clinical content require clinician verification.'))}</p>
                      ${
                        linkedLocalReferrals.length > 0
                          ? `<div style="margin-top:8px;border-top:1px solid #fcd34d;padding-top:6px;">
                              <strong>Local Referral Drafts (HOLD — Not Sent):</strong>
                              ${linkedLocalReferrals
                                .map(
                                  (ref) => `<div style="margin-top:4px;font-size:11px;">
                                    <strong>${escapeHtml(ref.id)} · ${escapeHtml(ref.specialty)}</strong> (${escapeHtml(ref.urgency)} · ${escapeHtml(ref.status)})<br/>
                                    Reason: ${escapeHtml(ref.reason)}
                                  </div>`
                                )
                                .join('')}
                            </div>`
                          : ''
                      }
                    </div>
                    ${
                      linkedAttachments.length > 0
                        ? `<div class="section">
                            <h3>Attached AI Report Summaries (Bloodwork &amp; Radiology — HOLD)</h3>
                            ${linkedAttachments
                              .map(
                                (att) => `<div style="margin-top:6px;border-top:1px solid #e2e8f0;padding-top:6px;font-size:11px;">
                                  <strong>${escapeHtml(att.documentTitle)}</strong> [${escapeHtml(att.reportType)}] — ${escapeHtml(att.id)}<br/>
                                  <div class="pre-block">${escapeHtml(att.summary)}</div>
                                  ${att.abnormalFlags.length ? `<p><strong>Flags:</strong> ${escapeHtml(att.abnormalFlags.join(' · '))}</p>` : ''}
                                </div>`
                              )
                              .join('')}
                          </div>`
                        : ''
                    }
                    <div class="section section-warn">
                      <h3>Bilingual Patient Drafts — HOLD (Do Not Send Without Clinician Approval)</h3>
                      <p><strong>English (HOLD):</strong></p>
                      <div class="pre-block">${escapeHtml(clean(selected.Patient_Version_EN, 'Not generated'))}</div>
                      <p style="margin-top:8px;"><strong>Arabic (HOLD):</strong></p>
                      <div class="pre-block" dir="rtl" style="text-align:right;">${escapeHtml(clean(selected.Patient_Version_AR, 'لم يتم إنشاء النسخة العربية.'))}</div>
                    </div>
                    <div class="section">
                      <p><strong>Reviewer:</strong> ${escapeHtml(clean(selected.Doctor_Reviewer, 'Pending clinician sign-off'))} · <strong>Date:</strong> ${escapeHtml(clean(selected.Doctor_Signoff_Date, '—'))}</p>
                      <p><strong>Release status:</strong> ${escapeHtml(clean(selected.Patient_Release_Status || selected.Release_Status, 'HOLD — SYNTHETIC DEMONSTRATION ONLY; NO PATIENT RELEASE'))}</p>
                      <p style="font-size:10px;color:#64748b;">${escapeHtml(clean(selected.AI_Disclaimer, 'AI-generated draft. Synthetic demonstration only.'))}</p>
                    </div>
                  `}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 dark:bg-teal-700"
                />
              </div>
            </div>

            {(caseIdCounts.get(clean(selected.Case_ID)) ?? 0) > 1 && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {isAr
                    ? `يوجد أكثر من تقرير SOAP مرتبط بالحالة ${clean(selected.Case_ID)}. تأكد من مراجعة النسخة الصحيحة قبل الاعتماد.`
                    : `Multiple SOAP reports exist for ${clean(selected.Case_ID)}. Verify which draft is authoritative before completing review.`}
                </span>
              </div>
            )}

            <div className={`mt-4 rounded-xl border p-4 ${tone(clean(selected.Red_Flag_Status))}`}>
              <div className="text-[11px] font-bold">
                {isAr ? 'حالة السلامة والعلامات الحمراء' : 'Safety & red-flag status'} ·{' '}
                {clean(selected.Review_Status, 'Pending doctor review')}
              </div>
              <p className="mt-1.5 break-words text-sm font-semibold leading-6">
                {excerpt(selected.Red_Flag_Status, 320)}
              </p>
              {String(selected.Red_Flag_Status ?? '').length > 320 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold">
                    {isAr ? 'قراءة التوضيح الكامل' : 'Read full safety explanation'}
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                    {readable(selected.Red_Flag_Status)}
                  </p>
                </details>
              )}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
                {isAr ? 'ملخص الحالة' : 'Case summary'}
              </div>
              <p className="break-words text-sm leading-7 text-slate-700 dark:text-slate-200">
                {excerpt(selected.Patient_Summary, 360)}
              </p>
              {String(selected.Patient_Summary ?? '').length > 360 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-teal-700 dark:text-teal-300">
                    {isAr ? 'عرض الملخص الكامل' : 'Expand full summary'}
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200">
                    {readable(selected.Patient_Summary)}
                  </p>
                </details>
              )}
            </div>
          </section>

          {/* Local Version History Drawer */}
          {showHistory && (
            <Panel
              title={isAr ? 'سجل إصدارات المسودة المحلية' : 'Draft version history (browser-local)'}
              sub={t.common.localDemoLabel}
            >
              {selectedVersions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {isAr
                    ? 'لم يتم حفظ أي تعديلات محلية بعد. النص المعروض أدناه هو المسودة الأصلية من Google Sheets.'
                    : 'No local edits saved yet. The SOAP sections below display the original AI draft from Google Sheets.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedVersions.map((v) => (
                    <div
                      key={v.versionId}
                      className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                          {v.versionId} · {v.editorName}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {new Date(v.savedAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{v.note}</p>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          )}

          {/* Editable SOAP Sandbox */}
          {editMode ? (
            <Panel
              title={isAr ? 'تعديل مسودة SOAP محليًا' : 'Edit SOAP draft (local versioned sandbox)'}
              sub={
                isAr
                  ? 'لا يعدّل المسودة الأصلية في Google Sheets ولا يعتمد التقرير تلقائيًا'
                  : 'Saves a browser-local draft version without altering the original Google Sheet record'
              }
            >
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    value={editorName}
                    onChange={(e) => setEditorName(e.target.value)}
                    placeholder={isAr ? 'اسم المحرّر' : 'Editor / reviewer name'}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder={isAr ? 'سبب التعديل' : 'Change summary note'}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {(
                    [
                      ['Subjective_S', 'S · Subjective'],
                      ['Objective_O', 'O · Objective'],
                      ['Assessment_A', 'A · Assessment'],
                      ['Plan_P', 'P · Plan'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {label}
                      </span>
                      <textarea
                        rows={5}
                        value={draftFields[field]}
                        onChange={(e) =>
                          setDraftFields((prev) => ({ ...prev, [field]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs leading-6 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSaveDraftVersion}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {isAr ? 'حفظ إصدار جديد' : 'Save new local version'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditMode(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t.common.cancel}
                  </button>
                </div>
              </div>
            </Panel>
          ) : (
            <div className="grid min-w-0 gap-4 md:grid-cols-2">
              <Note
                title={`S · Subjective${latestLocalDraft ? ` (${latestLocalDraft.versionId} local)` : ''}`}
                body={latestLocalDraft?.Subjective_S ?? selected.Subjective_S}
              />
              <Note
                title={`O · Objective${latestLocalDraft ? ` (${latestLocalDraft.versionId} local)` : ''}`}
                body={latestLocalDraft?.Objective_O ?? selected.Objective_O}
              />
              <Note
                title={`A · Assessment${latestLocalDraft ? ` (${latestLocalDraft.versionId} local)` : ''}`}
                body={latestLocalDraft?.Assessment_A ?? selected.Assessment_A}
              />
              <Note
                title={`P · Plan${latestLocalDraft ? ` (${latestLocalDraft.versionId} local)` : ''}`}
                body={latestLocalDraft?.Plan_P ?? selected.Plan_P}
              />
            </div>
          )}

          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            <Note
              title={isAr ? 'المعلومات الناقصة وجودة البيانات' : 'Missing information & data quality'}
              body={selected.Missing_Information}
              limit={170}
            />
            <Note
              title={isAr ? 'الأدلة والضوابط السريرية' : 'Evidence & clinical guardrails'}
              body={selected.Evidence_Notes}
              limit={190}
            />
          </div>

          <Panel
            title={isAr ? 'نسخ المريض (ثنائية اللغة)' : 'Patient versions (EN / AR)'}
            sub={
              isAr
                ? 'عرض تجريبي اصطناعي · إصدار المريض موقوف دائمًا (HOLD)'
                : 'Synthetic demonstration only · patient release permanently on HOLD'
            }
          >
            <div className="grid min-w-0 gap-4 md:grid-cols-2">
              <section className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    English patient version
                  </h4>
                  <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    {isDemoReviewed ? 'Demo reviewed · HOLD' : 'HOLD'}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200">
                  {clean(selected.Patient_Version_EN, 'English patient draft not generated.')}
                </p>
              </section>

              <section
                dir="rtl"
                className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    النسخة العربية للمريض
                  </h4>
                  <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                    {isDemoReviewed ? 'مراجعة تجريبية · موقوفة' : 'موقوفة — عرض تجريبي'}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-right text-sm leading-8 text-slate-700 dark:text-slate-200">
                  {clean(selected.Patient_Version_AR, 'لم يتم إنشاء النسخة العربية.')}
                </p>
              </section>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <b>AI consistency check:</b>{' '}
              {clean(
                selected.Patient_Version_QA,
                'No AI consistency check recorded. Doctor must review both language versions independently.'
              )}
              <br />
              Release status: {clean(selected.Patient_Release_Status || selected.Release_Status, 'HOLD — SYNTHETIC DEMONSTRATION ONLY; NO PATIENT RELEASE')}
            </div>
          </Panel>

          <Panel
            title={isAr ? 'مسودة الإحالة' : 'Referral draft'}
            sub={clean(selected.Referral_Status, 'Not requested')}
          >
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/20 dark:text-amber-100">
              <p className="mb-2 font-semibold">
                {isAr
                  ? 'مسودة مولدة بالذكاء الاصطناعي — لا تُرسل قبل مراجعة الطبيب وتوقيعه'
                  : 'AI-generated draft — do not send before clinician review and signature'}
              </p>
              <p className="whitespace-pre-wrap break-words">
                {clean(selected.Referral_Draft, 'No referral draft recorded.')}
              </p>
              <p className="mt-3 text-xs">
                {clean(selected.Referral_QA, 'Referral recipient and clinical content require clinician verification.')}
              </p>
            </div>

            {linkedLocalReferrals.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {isAr ? 'مسودات الإحالة المحلية (HOLD)' : 'Local Referral Drafts (HOLD — Not Sent)'} ({linkedLocalReferrals.length})
                </div>
                {linkedLocalReferrals.map((ref) => (
                  <div
                    key={ref.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/40"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{ref.id}</span>
                      <span className="font-semibold text-teal-700 dark:text-teal-300">{ref.specialty}</span>
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                        {ref.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300">
                      <b>{isAr ? 'السبب:' : 'Reason:'}</b> {ref.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          {linkedAttachments.length > 0 && (
            <Panel
              title={isAr ? 'ملخصات التحاليل والأشعة المرفقة (AI)' : 'Attached Bloodwork & Radiology Summaries (AI)'}
              sub={isAr ? 'مربوطة محليًا برقم الحالة · تتطلب تحقق الطبيب' : 'Linked locally by Case ID · Clinician verification required'}
            >
              <div className="space-y-3">
                {linkedAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-900/40"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                        {att.reportType}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">{att.documentTitle}</span>
                      <span className="font-mono text-[10px] text-slate-400">{att.id}</span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap leading-5 text-slate-700 dark:text-slate-200">
                      {att.summary}
                    </p>
                    {att.abnormalFlags.length > 0 && (
                      <p className="mt-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        {isAr ? 'علامات للمراجعة:' : 'Flags for review:'} {att.abnormalFlags.join(' · ')}
                      </p>
                    )}
                    <p className="mt-1.5 text-[10px] text-slate-400">
                      {att.safetyNotice}
                    </p>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <Panel
            title={isAr ? 'مراجعة الطبيب التجريبية (Google Sheets)' : 'Demo clinician review'}
            sub={
              isAr
                ? 'محاكاة أكاديمية فقط · تُكتب في Google Sheets بعد التأكيد'
                : 'Synthetic academic simulation only · writes to Google Sheets after confirmation'
            }
            className="print:hidden"
          >
            <p className="mb-4 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
              Review the SOAP draft, safety status, missing information, evidence notes, and both
              patient-language versions. This records an academic demo review only; it is not a
              real-patient clinical signature or permission to release a report.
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
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-teal-600 dark:border-slate-700 dark:bg-slate-900"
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
                  className="mt-4 rounded-xl bg-slate-900 px-5 py-3 text-xs font-bold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-teal-700"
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

          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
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
