import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Plus,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { createCase, type CreateCaseInput, type CreateCaseResponse } from '../lib/api';
import { Panel } from './ClinicUI';

interface AddCasePanelProps {
  onCaseCreated: (created: CreateCaseResponse, input: CreateCaseInput) => Promise<void> | void;
}

const MOCK_RED_FLAG_SCENARIOS = [
  {
    age: 58,
    sex: 'Male',
    diagnosis: '[SYNTHETIC] Suspected cauda equina syndrome',
    mainComplaint: 'Synthetic acute low back pain with saddle numbness and urinary retention.',
    severity: 'High',
    followUpStatus: 'Urgent escalation',
    redFlagDetails: 'Synthetic neurological red flag: bilateral sciatica with saddle anesthesia.',
    recommendedAction: 'Urgent clinician review required (synthetic demo case)',
  },
  {
    age: 34,
    sex: 'Female',
    diagnosis: '[SYNTHETIC] Suspected open tibial fracture',
    mainComplaint: 'Synthetic high-energy lower leg trauma with visible skin break.',
    severity: 'High',
    followUpStatus: 'Urgent escalation',
    redFlagDetails: 'Synthetic trauma red flag: suspected open fracture requiring urgent evaluation.',
    recommendedAction: 'Urgent orthopedic clinician evaluation required (synthetic demo case)',
  },
  {
    age: 67,
    sex: 'Male',
    diagnosis: '[SYNTHETIC] Suspected septic arthritis (knee)',
    mainComplaint: 'Synthetic acute hot swollen knee with fever and inability to bear weight.',
    severity: 'High',
    followUpStatus: 'Urgent escalation',
    redFlagDetails: 'Synthetic infection red flag: fever with acute monoarticular joint swelling.',
    recommendedAction: 'Urgent clinician assessment required (synthetic demo case)',
  },
  {
    age: 49,
    sex: 'Female',
    diagnosis: '[SYNTHETIC] Suspected compartment syndrome',
    mainComplaint: 'Synthetic severe escalating forearm pain out of proportion after injury.',
    severity: 'High',
    followUpStatus: 'Urgent escalation',
    redFlagDetails: 'Synthetic vascular red flag: severe pain on passive stretch (demo only).',
    recommendedAction: 'Immediate clinician review required (synthetic demo case)',
  },
] as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatChannelSummary(res: CreateCaseResponse, isAr: boolean): string {
  const ch = res.notification?.channels;
  if (!ch || res.redFlagStatus !== 'YES') return '';
  if (isAr) {
    return `التطبيق: ${ch.in_app.status} · المالك: ${ch.owner_email.status} · المشتركون: ${ch.subscriber_emails.status} (${ch.subscriber_emails.sentCount}/${ch.subscriber_emails.eligibleCount}) · Webhook: ${ch.zapier_webhook.status}`;
  }
  return `In-app: ${ch.in_app.status} · Owner email: ${ch.owner_email.status} · Subscribers: ${ch.subscriber_emails.status} (${ch.subscriber_emails.sentCount}/${ch.subscriber_emails.eligibleCount}) · Webhook: ${ch.zapier_webhook.status}`;
}

function formatWebhookStatus(res: CreateCaseResponse, isAr: boolean): string {
  if (res.redFlagStatus !== 'YES') {
    return isAr
      ? 'لم يُرسل تنبيه Webhook لأن الحالة ليست علامة حمراء صريحة (Red_Flag_Status = NO).'
      : 'Red-flag webhook not triggered (Red_Flag_Status is NO).';
  }
  if (res.webhook.sent) {
    return isAr
      ? `تم إرسال حدث تنبيه العلامة الحمراء بنجاح (HTTP ${res.webhook.status ?? 200}).`
      : `Red-flag webhook alert sent (HTTP ${res.webhook.status ?? 200}).`;
  }
  if (res.webhook.reason === 'webhook_not_configured') {
    return isAr
      ? 'تم حفظ الحالة بنجاح، لكن رابط Webhook الخاص بالتنبيهات غير مهيأ على الخادم بعد.'
      : 'Case saved. Red-flag webhook not sent because the server-side alert webhook is not configured yet.';
  }
  return isAr
    ? `تم حفظ الحالة بنجاح، لكن فشل إرسال تنبيه Webhook (${res.webhook.reason || 'error'}).`
    : `Case saved, but red-flag webhook delivery failed (${res.webhook.reason || 'error'}).`;
}

export function AddCasePanel({ onCaseCreated }: AddCasePanelProps) {
  const { isAr } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [age, setAge] = useState('42');
  const [sex, setSex] = useState('Male');
  const [diagnosis, setDiagnosis] = useState('');
  const [visitDate, setVisitDate] = useState(todayIso);
  const [mainComplaint, setMainComplaint] = useState('');
  const [redFlagStatus, setRedFlagStatus] = useState<'NO' | 'YES'>('NO');
  const [severity, setSeverity] = useState('Moderate');
  const [followUpStatus, setFollowUpStatus] = useState('Pending review');
  const [redFlagDetails, setRedFlagDetails] = useState('');
  const [recommendedAction, setRecommendedAction] = useState('');
  const [isSynthetic, setIsSynthetic] = useState(false);

  const [submitting, setSubmitting] = useState<'manual' | 'mock' | null>(null);
  const [error, setError] = useState('');
  const [lastCreated, setLastCreated] = useState<CreateCaseResponse | null>(null);
  const [mockCounter, setMockCounter] = useState(0);

  const submitCase = async (payload: CreateCaseInput, mode: 'manual' | 'mock') => {
    setError('');
    setLastCreated(null);
    setSubmitting(mode);
    try {
      const created = await createCase(payload);
      setLastCreated(created);
      await onCaseCreated(created, payload);
      if (mode === 'manual') {
        setDiagnosis('');
        setMainComplaint('');
        setRedFlagDetails('');
        setRecommendedAction('');
        setRedFlagStatus('NO');
        setIsSynthetic(false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر حفظ الحالة في ورقة Cases.'
            : 'Could not save case to the external Cases worksheet.'
      );
    } finally {
      setSubmitting(null);
    }
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSynthetic) {
      setError(
        isAr
          ? 'يجب تأكيد أن هذه الحالة اصطناعية وتعليمية فقط.'
          : 'You must confirm this entry is synthetic demonstration data only.'
      );
      return;
    }
    const ageNum = Number(age);
    if (!age.trim() || !Number.isInteger(ageNum) || ageNum < 0 || ageNum > 120) {
      setError(isAr ? 'يجب أن يكون العمر رقمًا صحيحًا بين 0 و 120.' : 'Age must be a whole number between 0 and 120.');
      return;
    }
    if (diagnosis.trim().length < 2) {
      setError(isAr ? 'يرجى إدخال التشخيص.' : 'Please enter a diagnosis (at least 2 characters).');
      return;
    }
    if (mainComplaint.trim().length < 3) {
      setError(isAr ? 'يرجى إدخال الشكوى الرئيسية.' : 'Please enter the main complaint (at least 3 characters).');
      return;
    }
    if (redFlagStatus === 'YES' && redFlagDetails.trim().length < 3) {
      setError(
        isAr
          ? 'يرجى توضيح تفاصيل العلامة الحمراء عند اختيار YES.'
          : 'Red flag details are required when Red_Flag_Status is YES.'
      );
      return;
    }

    await submitCase(
      {
        age: ageNum,
        sex,
        diagnosis: diagnosis.trim(),
        visitDate,
        mainComplaint: mainComplaint.trim(),
        redFlagStatus,
        severity: severity.trim(),
        followUpStatus: followUpStatus.trim(),
        redFlagDetails: redFlagDetails.trim(),
        recommendedAction: recommendedAction.trim(),
        isSynthetic: true,
      },
      'manual'
    );
  };

  const handleGenerateMockRedFlag = async () => {
    const scenario = MOCK_RED_FLAG_SCENARIOS[mockCounter % MOCK_RED_FLAG_SCENARIOS.length];
    setMockCounter((prev) => prev + 1);
    const jitter = (mockCounter % 7) - 3;
    await submitCase(
      {
        age: Math.max(18, Math.min(90, scenario.age + jitter)),
        sex: scenario.sex,
        diagnosis: scenario.diagnosis,
        visitDate: todayIso(),
        mainComplaint: scenario.mainComplaint,
        redFlagStatus: 'YES',
        severity: scenario.severity,
        followUpStatus: scenario.followUpStatus,
        redFlagDetails: scenario.redFlagDetails,
        recommendedAction: scenario.recommendedAction,
        isSynthetic: true,
      },
      'mock'
    );
  };

  return (
    <Panel
      title={isAr ? 'إضافة حالة اصطناعية جديدة' : 'Add Synthetic Case (Cases Worksheet)'}
      sub={
        isAr
          ? 'يتم توليد Case_ID فريد تلقائيًا على الخادم وحفظه في ورقة الحالات الخارجية فقط (دون لمس Patient_Responses).'
          : 'Server generates a unique Case_ID and appends strictly to the external Cases worksheet (never writes to Patient_Responses).'
      }
      action={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={submitting !== null}
            onClick={handleGenerateMockRedFlag}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/70"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            {submitting === 'mock'
              ? isAr
                ? 'جارٍ الإنشاء والحفظ…'
                : 'Creating…'
              : isAr
                ? 'إنشاء حالة علامة حمراء تجريبية'
                : 'Generate Mock Red-Flag Case'}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {expanded
              ? isAr
                ? 'إخفاء النموذج'
                : 'Hide form'
              : isAr
                ? 'إدخال حالة يدويًا'
                : 'New Case Form'}
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200"
          >
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {lastCreated && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[11px] leading-5 ${
              lastCreated.redFlagStatus === 'YES' && lastCreated.webhook.attempted && !lastCreated.webhook.sent
                ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200'
            }`}
          >
            {lastCreated.redFlagStatus === 'YES' && lastCreated.webhook.attempted && !lastCreated.webhook.sent ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <div className="font-semibold">
                {isAr ? 'تم حفظ الحالة الاصطناعية:' : 'Synthetic case saved:'}{' '}
                <span className="font-mono">{lastCreated.caseId}</span>{' '}
                <span>· Red_Flag_Status = {lastCreated.redFlagStatus}</span>
              </div>
              <div className="mt-0.5 opacity-90">{formatWebhookStatus(lastCreated, isAr)}</div>
              {formatChannelSummary(lastCreated, isAr) && (
                <div className="mt-1 opacity-85">{formatChannelSummary(lastCreated, isAr)}</div>
              )}
            </div>
          </div>
        )}

        {expanded && (
          <form onSubmit={handleManualSubmit} className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'العمر' : 'Age'}
              </span>
              <input
                type="number"
                min={0}
                max={120}
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'الجنس' : 'Sex'}
              </span>
              <select
                value={sex}
                onChange={(e) => setSex(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
                <option value="Not recorded">Not recorded</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'تاريخ الزيارة' : 'Visit Date'}
              </span>
              <input
                type="date"
                required
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'التشخيص / مجموعة المرض' : 'Diagnosis / Disease Group'}
              </span>
              <input
                type="text"
                required
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="e.g., Synthetic knee osteoarthritis"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'حالة العلامة الحمراء (صريحة)' : 'Red_Flag_Status (Explicit)'}
              </span>
              <select
                value={redFlagStatus}
                onChange={(e) => setRedFlagStatus(e.target.value === 'YES' ? 'YES' : 'NO')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="NO">NO</option>
                <option value="YES">YES</option>
              </select>
            </label>

            <label className="space-y-1 sm:col-span-2 lg:col-span-3">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'الشكوى الرئيسية' : 'Main Complaint'}
              </span>
              <input
                type="text"
                required
                value={mainComplaint}
                onChange={(e) => setMainComplaint(e.target.value)}
                placeholder="Synthetic presenting complaint summary"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'الشدة' : 'Severity'}
              </span>
              <input
                type="text"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                placeholder="Low / Moderate / High"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'حالة المتابعة' : 'Follow-up Status'}
              </span>
              <input
                type="text"
                value={followUpStatus}
                onChange={(e) => setFollowUpStatus(e.target.value)}
                placeholder="Pending review"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'الإجراء المقترح' : 'Recommended Action'}
              </span>
              <input
                type="text"
                value={recommendedAction}
                onChange={(e) => setRecommendedAction(e.target.value)}
                placeholder="Clinician review required"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="space-y-1 sm:col-span-2 lg:col-span-3">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'تفاصيل العلامة الحمراء' : 'Red Flag Details'}
                {redFlagStatus === 'YES' && <span className="text-rose-600"> *</span>}
              </span>
              <input
                type="text"
                required={redFlagStatus === 'YES'}
                value={redFlagDetails}
                onChange={(e) => setRedFlagDetails(e.target.value)}
                placeholder={
                  redFlagStatus === 'YES'
                    ? 'Required when Red_Flag_Status is YES'
                    : 'Optional (leave blank if none)'
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-[11px] leading-5 text-amber-900 sm:col-span-2 lg:col-span-3 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
              <input
                type="checkbox"
                checked={isSynthetic}
                onChange={(e) => setIsSynthetic(e.target.checked)}
                className="mt-0.5 accent-teal-600"
              />
              <span>
                {isAr
                  ? 'أؤكد أن هذه البيانات اصطناعية وتعليمية فقط ولا تحتوي على أي معلومات لمريض حقيقي.'
                  : 'I confirm this record contains synthetic academic demonstration data only and no real patient-identifiable information.'}
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-3">
              <button
                type="submit"
                disabled={submitting !== null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                {submitting === 'manual'
                  ? isAr
                    ? 'جارٍ الحفظ…'
                    : 'Saving…'
                  : isAr
                    ? 'حفظ الحالة الاصطناعية'
                    : 'Save Synthetic Case'}
              </button>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}
