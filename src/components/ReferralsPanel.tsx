import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Copy, FileOutput, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  useWorkspace,
  type ReferralRecord,
  type ReferralStatus,
  type ReferralUrgency,
} from '../context/WorkspaceContext';
import { normalizePatientId } from '../utils/localPatientSafety';
import { escapeHtml } from '../utils/print';
import { PrintActionButton } from './PrintButton';

interface ReferralsPanelProps {
  caseId: string;
  patientLabel?: string;
  defaultSummary?: string;
  clinicianName?: string;
}

const SPECIALTIES = [
  'Orthopedic Spine Surgery',
  'Sports Medicine / Arthroscopy',
  'Hand & Microsurgery',
  'Foot & Ankle Orthopedics',
  'Orthopedic Trauma',
  'Physiotherapy & Rehabilitation',
  'Rheumatology',
  'Musculoskeletal Radiology',
  'Pain Management',
] as const;

const URGENCY_OPTIONS: ReferralUrgency[] = [
  'Routine',
  'Priority',
  'Urgent (Clinician Review)',
];

const STATUS_OPTIONS: ReferralStatus[] = [
  'HOLD — Draft',
  'Pending Clinician Review',
  'Ready to Sign (HOLD)',
  'Cancelled',
];

function buildReferralText(ref: ReferralRecord, patientLabel?: string): string {
  return [
    'ORTHOCLINIC AI — REFERRAL DRAFT (HOLD — NOT SENT)',
    'Synthetic Academic Demonstration Only · Clinician Review & Signature Required',
    '----------------------------------------------------------------',
    `Referral ID: ${ref.id}`,
    `Case ID: ${ref.caseId}${patientLabel ? ` (${patientLabel})` : ''}`,
    `Status: ${ref.status}`,
    `Urgency: ${ref.urgency}`,
    `Target Specialty: ${ref.specialty}`,
    `Recipient Clinic / Physician: ${ref.recipientClinic || 'To be verified by clinician'}`,
    `Created By: ${ref.createdBy || 'Demo clinician'}`,
    `Created At: ${ref.createdAt}`,
    '',
    'Reason for Referral:',
    ref.reason,
    '',
    'Clinical Summary:',
    ref.clinicalSummary || 'Refer to full verified SOAP note and attachments.',
    '',
    'HOLD NOTICE: Do not transmit externally without clinician verification, identity confirmation, and signature.',
  ].join('\n');
}

export function ReferralsPanel({
  caseId,
  patientLabel,
  defaultSummary = '',
  clinicianName = '',
}: ReferralsPanelProps) {
  const { isAr } = useLanguage();
  const { referrals, addReferral, updateReferralStatus, deleteReferral } = useWorkspace();

  const [formOpen, setFormOpen] = useState(false);
  const [specialty, setSpecialty] = useState<string>(SPECIALTIES[0]);
  const [recipientClinic, setRecipientClinic] = useState('');
  const [urgency, setUrgency] = useState<ReferralUrgency>('Routine');
  const [reason, setReason] = useState('');
  const [clinicalSummary, setClinicalSummary] = useState(defaultSummary);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const normalizedCase = normalizePatientId(caseId);
  const patientReferrals = useMemo(
    () => referrals.filter((r) => normalizePatientId(r.caseId) === normalizedCase),
    [referrals, normalizedCase]
  );

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (reason.trim().length < 5) {
      setError(
        isAr
          ? 'يرجى كتابة سبب الإحالة (5 أحرف على الأقل).'
          : 'Please enter a referral reason (at least 5 characters).'
      );
      return;
    }
    addReferral({
      caseId,
      specialty,
      recipientClinic: recipientClinic.trim(),
      urgency,
      status: 'HOLD — Draft',
      reason: reason.trim(),
      clinicalSummary: clinicalSummary.trim(),
      createdBy: clinicianName || 'Demo Clinician',
    });
    setReason('');
    setRecipientClinic('');
    setClinicalSummary(defaultSummary);
    setUrgency('Routine');
    setFormOpen(false);
  };

  const handleCopy = async (ref: ReferralRecord) => {
    try {
      await navigator.clipboard.writeText(buildReferralText(ref, patientLabel));
      setCopiedId(ref.id);
      setTimeout(() => setCopiedId((prev) => (prev === ref.id ? null : prev)), 2000);
    } catch {
      // Clipboard may be restricted in some preview contexts
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/30">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
            <FileOutput className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            {isAr ? 'الإحالات الطبية (مسودات محلية)' : 'Referrals (Local Drafts)'} ({patientReferrals.length})
          </h4>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {isAr
              ? 'مربوطة بهذه الحالة محليًا في المتصفح. لا يتم إرسال أي إحالة خارجيًا دون مراجعة وتوقيع الطبيب.'
              : 'Linked to this case locally in your browser. No referral is sent externally without clinician verification and signature.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-teal-700"
        >
          <Plus className="h-3.5 w-3.5" />
          {formOpen
            ? isAr
              ? 'إغلاق النموذج'
              : 'Close Form'
            : isAr
              ? 'إنشاء مسودة إحالة'
              : 'New Referral Draft'}
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          {isAr
            ? 'HOLD — قيد الانتظار للمراجعة السريرية · عرض أكاديمي اصطناعي فقط · لا يتم الإرسال إلى أي عيادة خارجية.'
            : 'HOLD — NOT SENT — Clinician Review Required · Synthetic academic demo only · Never transmitted externally.'}
        </span>
      </div>

      {formOpen && (
        <form
          onSubmit={handleCreate}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-950/50"
        >
          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isAr ? 'التخصص المطلوب' : 'Target Specialty'}
            </span>
            <select
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {SPECIALTIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isAr ? 'درجة الأهمية' : 'Urgency'}
            </span>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as ReferralUrgency)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {URGENCY_OPTIONS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isAr ? 'العيادة أو الطبيب المستلم (اختياري)' : 'Recipient Clinic / Clinician (optional)'}
            </span>
            <input
              type="text"
              value={recipientClinic}
              onChange={(e) => setRecipientClinic(e.target.value)}
              placeholder={isAr ? 'مثال: وحدة جراحة العمود الفقري' : 'e.g., Spine Unit (verify before sending)'}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isAr ? 'سبب الإحالة' : 'Reason for Referral'} *
            </span>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: تقييم إشعاعي متقدم أو استشارة جراحية'
                  : 'e.g., Further specialist evaluation for persistent radicular pain'
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isAr ? 'الملخص السريري المرفق' : 'Clinical Summary'}
            </span>
            <textarea
              rows={3}
              value={clinicalSummary}
              onChange={(e) => setClinicalSummary(e.target.value)}
              placeholder={
                isAr
                  ? 'ملخص اصطناعي موجز للنتائج ذات الصلة (دون بيانات مريض حقيقية)'
                  : 'Concise synthetic clinical context for specialist review (no real PII)'
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>

          {error && (
            <p className="text-[11px] font-medium text-rose-600 sm:col-span-2 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 sm:col-span-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
            >
              <Plus className="h-3.5 w-3.5" />
              {isAr ? 'حفظ المسودة (HOLD)' : 'Save Draft (HOLD)'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </form>
      )}

      {patientReferrals.length === 0 ? (
        <p className="py-2 text-xs text-slate-500 dark:text-slate-400">
          {isAr
            ? 'لا توجد مسودات إحالة محلية لهذه الحالة بعد.'
            : 'No local referral drafts created for this case yet.'}
        </p>
      ) : (
        <div className="space-y-2.5">
          {patientReferrals.map((ref) => (
            <div
              key={ref.id}
              className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-950/40"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-slate-900 dark:text-white">
                      {ref.id}
                    </span>
                    <span className="font-semibold text-teal-700 dark:text-teal-300">
                      {ref.specialty}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        ref.urgency.startsWith('Urgent')
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                          : ref.urgency === 'Priority'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {ref.urgency}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <b>{isAr ? 'السبب:' : 'Reason:'}</b> {ref.reason}
                  </div>
                  {ref.recipientClinic && (
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <b>{isAr ? 'المستلم:' : 'Recipient:'}</b> {ref.recipientClinic}
                    </div>
                  )}
                  {ref.clinicalSummary && (
                    <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                      {ref.clinicalSummary}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label={isAr ? 'حالة الإحالة' : 'Referral status'}
                    value={ref.status}
                    onChange={(e) => updateReferralStatus(ref.id, e.target.value as ReferralStatus)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                <span className="text-[10px] text-slate-400">
                  {new Date(ref.createdAt).toLocaleString()} · {ref.createdBy}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy(ref)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
                  >
                    {copiedId === ref.id ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedId === ref.id ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}
                  </button>

                  <PrintActionButton
                    label={isAr ? 'طباعة' : 'Print'}
                    title={`Referral Draft (HOLD) — ${ref.caseId}`}
                    subtitle={`${ref.id} · ${ref.specialty} · ${ref.urgency} · ${ref.status}`}
                    filename={`referral-${ref.caseId}-${ref.id}`}
                    getBodyHtml={() => `
                      <div class="section section-warn">
                        <strong>HOLD — NOT SENT — Clinician Review &amp; Signature Required</strong><br/>
                        Synthetic academic demonstration only. Never transmit externally without verifying identity and content.
                      </div>
                      <div class="section">
                        <p><strong>Case ID:</strong> ${escapeHtml(ref.caseId)}</p>
                        <p><strong>Referral ID:</strong> ${escapeHtml(ref.id)}</p>
                        <p><strong>Target Specialty:</strong> ${escapeHtml(ref.specialty)}</p>
                        <p><strong>Recipient Clinic:</strong> ${escapeHtml(ref.recipientClinic || 'To be verified by clinician')}</p>
                        <p><strong>Urgency:</strong> ${escapeHtml(ref.urgency)}</p>
                        <p><strong>Status:</strong> ${escapeHtml(ref.status)}</p>
                        <p><strong>Created By:</strong> ${escapeHtml(ref.createdBy)} · ${escapeHtml(ref.createdAt)}</p>
                      </div>
                      <div class="section">
                        <h3>Reason for Referral</h3>
                        <div class="pre-block">${escapeHtml(ref.reason)}</div>
                      </div>
                      <div class="section">
                        <h3>Clinical Summary</h3>
                        <div class="pre-block">${escapeHtml(ref.clinicalSummary || 'Refer to verified SOAP note and attached records.')}</div>
                      </div>
                    `}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
                  />

                  <button
                    type="button"
                    onClick={() => deleteReferral(ref.id)}
                    aria-label={isAr ? 'حذف مسودة الإحالة' : 'Delete referral draft'}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:border-rose-400 dark:border-slate-700 dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
