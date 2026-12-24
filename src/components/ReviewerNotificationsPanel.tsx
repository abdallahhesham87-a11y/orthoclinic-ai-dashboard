import { useState, type FormEvent } from 'react';
import { BellRing, CheckCircle2, Mail, ShieldCheck, XCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { subscribeReviewer, unsubscribeReviewer } from '../lib/api';
import { Panel } from './ClinicUI';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function ReviewerNotificationsPanel() {
  const { isAr } = useLanguage();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [criticalRedFlagAlerts, setCriticalRedFlagAlerts] = useState(true);
  const [submitting, setSubmitting] = useState<'subscribe' | 'unsubscribe' | null>(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const trimmedEmail = email.trim().toLowerCase();
  const emailValid = EMAIL_PATTERN.test(trimmedEmail);

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');

    if (!emailValid) {
      setError(isAr ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Please enter a valid email address.');
      return;
    }
    if (!consent) {
      setError(
        isAr
          ? 'يلزم الموافقة الصريحة قبل الاشتراك في تنبيهات المراجعين.'
          : 'Explicit consent is required before subscribing to reviewer notifications.'
      );
      return;
    }

    setSubmitting('subscribe');
    try {
      const res = await subscribeReviewer(trimmedEmail, true, criticalRedFlagAlerts);
      setFeedback(
        res.alreadyExisted
          ? isAr
            ? `تم تحديث الاشتراك بنجاح في Email_Subscriptions (${res.status}).`
            : `Subscription updated in Email_Subscriptions (${res.status}).`
          : isAr
            ? `تم حفظ الاشتراك بنجاح في Email_Subscriptions (${res.status}).`
            : `Subscription saved to Email_Subscriptions (${res.status}).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر حفظ الاشتراك في Google Sheets.'
            : 'Could not save subscription to Google Sheets.'
      );
    } finally {
      setSubmitting(null);
    }
  };

  const handleUnsubscribe = async () => {
    setError('');
    setFeedback('');

    if (!emailValid) {
      setError(isAr ? 'يرجى إدخال بريد إلكتروني صحيح لإلغاء الاشتراك.' : 'Please enter a valid email address to unsubscribe.');
      return;
    }

    setSubmitting('unsubscribe');
    try {
      const res = await unsubscribeReviewer(trimmedEmail);
      setConsent(false);
      setFeedback(
        isAr
          ? `تم إلغاء الاشتراك وتحديث Email_Subscriptions (${res.status}).`
          : `Unsubscribed and updated Email_Subscriptions (${res.status}).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر إلغاء الاشتراك في Google Sheets.'
            : 'Could not update unsubscribe status in Google Sheets.'
      );
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <Panel
      title={isAr ? 'إعدادات إشعارات المراجعين' : 'Reviewer Notification Settings'}
      sub={
        isAr
          ? 'تُحفظ الاشتراكات في ورقة Email_Subscriptions (الأعمدة A:G) ولا تُعرض عناوين المشتركين في الواجهة.'
          : 'Persisted to Email_Subscriptions (columns A:G). Subscriber lists are never exposed in the dashboard.'
      }
      action={
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
          <BellRing className="h-3.5 w-3.5" />
          {isAr ? 'إدارة يدوية بموافقة صريحة' : 'Explicit Opt-In'}
        </span>
      }
    >
      <form onSubmit={handleSubscribe} className="space-y-3.5 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] leading-5 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
            <span>
              {isAr
                ? 'استخدم بريد المراجع فقط للمشروع التجريبي/البيانات الاصطناعية. لا تتضمن التنبيهات أي نصوص سريرية أو بيانات مرضى حقيقية.'
                : 'Academic/synthetic demonstration use only. Notifications reference minimal case status events with no clinical narratives or real patient data.'}
            </span>
          </div>
        </div>

        <label className="block space-y-1">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {isAr ? 'البريد الإلكتروني للمراجع' : 'Reviewer Email Address'}
          </span>
          <div className="relative">
            <Mail className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError('');
                setFeedback('');
              }}
              placeholder="reviewer@example.org"
              autoComplete="email"
              className="w-full rounded-xl border border-slate-300 bg-white ps-9 pe-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </label>

        <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 text-[11px] leading-5 text-slate-700 dark:border-slate-800 dark:text-slate-300">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 accent-teal-600"
          />
          <span>
            {isAr
              ? 'أوافق صراحةً على تخزين بريدي الإلكتروني في ورقة Email_Subscriptions لتلقي تنبيهات مراجعة المشروع الاصطناعية، ويمكنني إلغاء الاشتراك في أي وقت.'
              : 'I explicitly consent to storing my email address in Email_Subscriptions to receive synthetic academic review alerts. I can unsubscribe at any time.'}
          </span>
        </label>

        <label className="flex items-start gap-2.5 rounded-xl border border-rose-200/80 bg-rose-50/40 p-3 text-[11px] leading-5 text-slate-700 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-slate-300">
          <input
            type="checkbox"
            checked={criticalRedFlagAlerts}
            onChange={(e) => setCriticalRedFlagAlerts(e.target.checked)}
            className="mt-0.5 accent-rose-600"
          />
          <span>
            <span className="font-semibold text-rose-800 dark:text-rose-200">
              {isAr ? 'تنبيهات العلامات الحمراء الحرجة (Critical_Red_Flag_Alerts)' : 'Critical Red-Flag Alerts (Critical_Red_Flag_Alerts)'}
            </span>
            <span className="block text-[10px] text-slate-600 dark:text-slate-400">
              {isAr
                ? 'لن تُرسل رسائل المشتركين التلقائية إلا بعد التحقق من البريد وتعبئة عمود Verified_At في الورقة (لا يتم تفعيل التحقق تلقائيًا).'
                : 'Automated subscriber emails only send after your address is verified in Email_Subscriptions (Verified_At populated). Verification is never fabricated automatically.'}
            </span>
          </span>
        </label>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200"
          >
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={submitting !== null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <BellRing className="h-3.5 w-3.5" />
            {submitting === 'subscribe'
              ? isAr
                ? 'جارٍ الحفظ…'
                : 'Saving…'
              : isAr
                ? 'اشتراك في الإشعارات'
                : 'Subscribe'}
          </button>

          <button
            type="button"
            disabled={submitting !== null}
            onClick={handleUnsubscribe}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-400 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-rose-700 dark:hover:text-rose-300"
          >
            {submitting === 'unsubscribe'
              ? isAr
                ? 'جارٍ الإلغاء…'
                : 'Unsubscribing…'
              : isAr
                ? 'إلغاء الاشتراك'
                : 'Unsubscribe'}
          </button>
        </div>
      </form>
    </Panel>
  );
}
