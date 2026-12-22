import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, MessageCircle, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { buildWhatsAppUrl, normalizeWhatsAppPhone } from '../utils/whatsapp';

interface WhatsAppDraftModalProps {
  open: boolean;
  initialPhone: string;
  recipientLabel?: string;
  draftEn: string;
  draftAr: string;
  onClose: () => void;
}

export function WhatsAppDraftModal({
  open,
  initialPhone,
  recipientLabel,
  draftEn,
  draftAr,
  onClose,
}: WhatsAppDraftModalProps) {
  const { isAr: appIsAr } = useLanguage();
  const [msgLang, setMsgLang] = useState<'en' | 'ar'>(appIsAr ? 'ar' : 'en');
  const [phone, setPhone] = useState(initialPhone);
  const [message, setMessage] = useState(appIsAr ? draftAr : draftEn);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const defaultLang = appIsAr ? 'ar' : 'en';
    setMsgLang(defaultLang);
    setPhone(initialPhone);
    setMessage(defaultLang === 'ar' ? draftAr : draftEn);
    setCopied(false);
  }, [open, initialPhone, draftEn, draftAr, appIsAr]);

  if (!open) return null;

  const switchMsgLang = (next: 'en' | 'ar') => {
    setMsgLang(next);
    setMessage(next === 'ar' ? draftAr : draftEn);
  };

  const normalized = normalizeWhatsAppPhone(phone);
  const waHref = buildWhatsAppUrl(phone, message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={appIsAr ? 'مسودة رسالة واتساب' : 'WhatsApp Message Draft'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d1829]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {appIsAr ? 'تجهيز رسالة واتساب للطبيب' : 'Draft WhatsApp Message'}
              </h3>
              {recipientLabel && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{recipientLabel}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-semibold text-slate-700 dark:text-slate-200">
              {appIsAr ? 'رقم هاتف المريض (مصر / دولي)' : 'Patient Phone (Egypt / International)'}
            </label>
            <button
              type="button"
              onClick={() => switchMsgLang(msgLang === 'en' ? 'ar' : 'en')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:border-teal-500 dark:border-slate-700 dark:text-teal-300"
            >
              <Globe className="h-3 w-3" />
              {msgLang === 'en' ? 'مسودة بالعربية' : 'Switch draft to EN'}
            </button>
          </div>

          <div>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g., 01001234567 or +201001234567"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <div className="mt-1 text-[10.5px] text-slate-500 dark:text-slate-400">
              {normalized
                ? `WhatsApp target: +${normalized}`
                : appIsAr
                  ? 'أدخل رقم الهاتف أو اتركه فارغًا لاختيار جهة الاتصال داخل واتساب.'
                  : 'Enter a phone number, or leave blank to pick a contact inside WhatsApp.'}
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
              {appIsAr ? 'نص المسودة (عدّل قبل الفتح)' : 'Draft message (tailor before opening)'}
            </span>
            <textarea
              dir={msgLang === 'ar' ? 'rtl' : 'ltr'}
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs leading-6 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>

          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
            {appIsAr
              ? 'لن يتم إرسال أي رسالة تلقائيًا. يفتح الزر تطبيق واتساب مع هذه المسودة لتراجعها وتضغط إرسال بنفسك.'
              : 'Nothing is sent automatically. Clicking Open in WhatsApp pre-fills this draft so you can review and edit it before pressing Send.'}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? (appIsAr ? 'تم النسخ' : 'Copied') : (appIsAr ? 'نسخ النص' : 'Copy')}
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {appIsAr ? 'فتح في واتساب (مسودة)' : 'Open in WhatsApp'}
          </a>
        </div>
      </div>
    </div>
  );
}
