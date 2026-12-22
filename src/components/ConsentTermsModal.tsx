import { useState } from 'react';
import { CheckCircle2, Globe, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface ConsentTermsModalProps {
  open: boolean;
  onAccept: () => void;
}

export function ConsentTermsModal({ open, onAccept }: ConsentTermsModalProps) {
  const { lang, setLang } = useLanguage();
  const [agreed, setAgreed] = useState(false);

  if (!open) return null;
  const isAr = lang === 'ar';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-terms-title"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-teal-500/30 bg-[#0b1526] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#08101f] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-teal-400">
                {isAr ? 'الاتفاقية وسياسة الخصوصية' : 'Privacy, Terms & Clinical Safety'}
              </div>
              <h2 id="consent-terms-title" className="text-base font-bold text-white sm:text-lg">
                {isAr
                  ? 'مرحبًا بك في OrthoClinic AI'
                  : 'Welcome to OrthoClinic AI'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLang(isAr ? 'en' : 'ar')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-teal-300 transition hover:border-teal-500"
          >
            <Globe className="h-3.5 w-3.5" />
            {isAr ? 'English' : 'العربية'}
          </button>
        </div>

        {/* Scrollable Terms Content */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 text-xs leading-6 text-slate-300">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-950/30 p-3.5 text-amber-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p>
              {isAr
                ? 'إشعار هام: هذه المنصة نموذج تعليمي وتجريبي لدعم القرار السريري فقط وليست نظام تشخيص أو وصف دواء تلقائي. جميع المخرجات والتنبيهات تتطلب مراجعة مستقلة واعتمادًا من طبيب مرخّص.'
                : 'Important Notice: OrthoClinic AI is an educational, synthetic clinical intelligence prototype—NOT an autonomous diagnostic, triage, or prescribing device. All outputs require independent review and approval by a licensed physician.'}
            </p>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="font-bold text-teal-300">
              {isAr ? '1. خصوصية البيانات والقانون المصري رقم 151 لسنة 2020' : '1. Data Privacy & Egyptian Law No. 151/2020'}
            </h3>
            <p>
              {isAr
                ? 'يتوافق تصميم النموذج مع مبادئ تقليل البيانات وحماية الخصوصية المنصوص عليها في قانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020. يُمنع منعًا باتًا إدخال بيانات مرضى حقيقية أو معرّفات شخصية (مثل الرقم القومي أو الاسم الكامل الحقيقي) في بيئة العرض التجريبي.'
                : 'This workspace is designed around data-minimization principles aligned with Egypt’s Personal Data Protection Law No. 151/2020. You must NOT enter real identifiable patient data, national IDs, or protected health information into this demonstration environment.'}
            </p>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="font-bold text-teal-300">
              {isAr ? '2. التخزين المحلي والروابط الخارجية' : '2. Local Storage & External Services'}
            </h3>
            <p>
              {isAr
                ? 'تُحفظ السجلات المحلية التجريبية (المرضى المحليون، الروشتات، العلامات الحيوية، التحاليل، وتفضيلات السمة واللغة) داخل متصفحك فقط (localStorage). عند الضغط على زر واتساب أو نماذج Google Forms يتم فتح مسودة فقط دون إرسال تلقائي، وتقع مسؤولية المحتوى المرسَل على عاتق المستخدم.'
                : 'Demo clinic records (local patients, prescriptions, vital signs, blood work, theme, and language preferences) are stored locally in your browser via localStorage. WhatsApp and Google Form buttons only open drafts or external links—nothing is sent automatically without your explicit action.'}
            </p>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <h3 className="font-bold text-teal-300">
              {isAr ? '3. الأدوية والأسماء التجارية في السوق المصري' : '3. Medications & Egyptian Trade Names'}
            </h3>
            <p>
              {isAr
                ? 'الأسماء التجارية المصرية المعروضة مستندة إلى بحث مرجعي لأغراض التثقيف الطبي فقط. يجب التحقق من التركيز الفعلي والشكل الصيدلي والتسجيل الحالي لدى هيئة الدواء المصرية (EDA) وملاءمة الجرعة لكل مريض (بما في ذلك الحساسية ووظائف الكلى والكبد ووضع رمضان) قبل الاعتماد أو الصرف.'
                : 'Displayed Egyptian trade names and manufacturers are reference aids for educational convenience only. Always verify exact strength, formulation, Egyptian Drug Authority (EDA) pack registration, allergies, renal/hepatic status, and fasting suitability before prescribing or dispensing.'}
            </p>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-slate-400">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-500" />
            <span>
              {isAr
                ? 'يُحفظ قبولك لهذه الشروط محليًا على هذا المتصفح، ويمكنك إعادة قراءتها في أي وقت من صفحة الإعدادات.'
                : 'Your acceptance is saved locally in this browser. You can review these terms anytime from Clinic Settings.'}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="space-y-3 border-t border-slate-800 bg-[#08101f] px-5 py-4">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-600 accent-teal-500"
            />
            <span>
              {isAr
                ? 'قرأتُ وأوافق على سياسة الخصوصية والشروط والأحكام، وأُقرّ بأن هذا النظام للاستخدام التعليمي والتجريبي ببيانات اصطناعية فقط مع مراجعة الطبيب.'
                : 'I have read and agree to the Privacy Policy, Terms & Conditions, and acknowledge this platform is for supervised synthetic/educational use with mandatory physician verification.'}
            </span>
          </label>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!agreed}
              onClick={onAccept}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isAr ? 'موافق والدخول إلى المنصة' : 'Accept & Enter OrthoClinic AI'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
