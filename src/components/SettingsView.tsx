import { useEffect, useState } from 'react';
import { CheckCircle2, Globe, Moon, ShieldAlert, Stethoscope, Sun, Trash2, XCircle } from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { ClinicSpecialty } from '../types/clinic';
import { fetchHealth, type HealthStatus } from '../lib/api';
import { DEPLOYMENT_BLOCKERS } from '../data/registers';
import { escapeHtml } from '../utils/print';
import { Panel } from './ClinicUI';
import { PrintActionButton } from './PrintButton';
import { ReviewerNotificationsPanel } from './ReviewerNotificationsPanel';

interface SettingsViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  casesWarning?: string;
  onOpenTerms?: () => void;
}

const TOOL_JUSTIFICATION_ROWS = [
  {
    tool: 'Google Forms',
    role: 'Structured patient intake and doctor assessment entry points',
    why: 'Zero-cost, mobile-friendly forms with direct sheet capture for rapid academic prototyping.',
    limits: 'No clinical EHR identity verification; synthetic/demo inputs only.',
  },
  {
    tool: 'Google Sheets',
    role: 'Central database (OrthoClinic_AI_Database) and synthetic cases workbook',
    why: 'Auditable, human-readable registers inspectable by reviewers without SQL tooling.',
    limits: 'Not a validated EHR, no row-level RBAC, hosted outside Egypt. Patient_Responses excluded.',
  },
  {
    tool: 'Zapier (external)',
    role: 'Event-triggered SOAP drafter, daily digest, weekly guideline watch',
    why: 'Connects Forms/Sheets without rebuilding webhook infrastructure.',
    limits: 'Requires form validation + prompt guardrails to prevent LLM hallucination on junk input.',
  },
  {
    tool: 'Service Account (server-side)',
    role: 'Backend auth for /api/data, /api/meta, and ORTHO-003/004 demo sign-offs',
    why: 'Enables a directly shareable TA link with zero end-user login while keeping keys private.',
    limits: 'Spreadsheet-scoped access; cannot substitute for individual authenticated clinician accounts.',
  },
  {
    tool: 'React + Vite + Tailwind + Recharts',
    role: '11-module Clinical Intelligence SaaS frontend',
    why: 'Responsive dark/light EN/AR RTL interface with live charts and interactive clinical workflows.',
    limits: 'Client-side demo state (appointments/follow-ups/edits) persists in localStorage only.',
  },
  {
    tool: 'Express / Vercel Serverless (/api/*)',
    role: 'API proxy for Sheets, sign-off locking, and Gemini endpoints',
    why: 'Zero-cost Vercel Hobby hosting compatible with local Node 22 Express server.',
    limits: 'Not HIPAA/PDPC-certified healthcare hosting; in-memory rate limits reset on cold starts.',
  },
  {
    tool: 'Gemini (gemini-helium via @google/genai)',
    role: 'Aggregate data Q&A + structured 9-section orthopedic decision support (store: false)',
    why: 'Fast structured JSON reasoning with strict anti-hallucination and epistemic-separation instructions.',
    limits: 'Must never diagnose, triage, prescribe, or invent citations autonomously.',
  },
] as const;

export function SettingsView({ theme, onToggleTheme, casesWarning, onOpenTerms }: SettingsViewProps) {
  const { lang, isAr, setLang } = useLanguage();
  const { notifPrefs, updateNotifPrefs, clearLocalWorkspace } = useWorkspace();
  const {
    profile,
    updateProfile,
    ramadanMode,
    setRamadanMode,
    specialty,
    setSpecialty,
    resetClinicDemoData,
  } = useClinic();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthErr, setHealthErr] = useState('');
  const [clearedMsg, setClearedMsg] = useState(false);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch((err) => setHealthErr(err instanceof Error ? err.message : 'Health check failed'));
  }, []);

  const statusRow = (label: string, ok: boolean | undefined, detail: string) => (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
      <div>
        <div className="font-semibold text-slate-900 dark:text-white">{label}</div>
        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{detail}</div>
      </div>
      {ok === true ? (
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4" />
          {isAr ? 'متصل' : 'Active'}
        </span>
      ) : (
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
          <XCircle className="h-4 w-4" />
          {isAr ? 'غير مهيأ / خارجي' : 'Pending / External'}
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Ramadan Mode & Specialty Modes */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title={isAr ? 'وضع رمضان وساعات العمل' : 'Ramadan Mode'}
          sub={isAr ? 'جدول مواعيد رمضان وإرشادات التوقيت الاستشارية' : 'Adjusts clinic hours & shows advisory fasting notes'}
          action={
            <button
              type="button"
              onClick={() => setRamadanMode(!ramadanMode)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                ramadanMode
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'border border-slate-300 text-slate-700 hover:border-indigo-500 dark:border-slate-600 dark:text-slate-200'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              {ramadanMode ? (isAr ? 'نشط' : 'ON') : (isAr ? 'تفعيل' : 'Enable')}
            </button>
          }
        >
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {isAr ? 'مواعيد العيادة العادية' : 'Regular Clinic Hours'}
              </span>
              <input
                value={profile.regularHours}
                onChange={(e) => updateProfile({ regularHours: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-indigo-800 dark:text-indigo-300">
                {isAr ? 'مواعيد العيادة في رمضان' : 'Ramadan Clinic Hours'}
              </span>
              <input
                value={profile.ramadanHours}
                onChange={(e) => updateProfile({ ramadanHours: e.target.value })}
                className="w-full rounded-xl border border-indigo-200 bg-indigo-50/40 px-3 py-2 outline-none focus:border-indigo-500 dark:border-indigo-900 dark:bg-indigo-950/30"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {isAr ? 'ملاحظة سير عمل رمضان' : 'Ramadan Workflow Note'}
              </span>
              <textarea
                rows={2}
                value={profile.ramadanWorkflowNote}
                onChange={(e) => updateProfile({ ramadanWorkflowNote: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <p className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] leading-5 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
              {isAr
                ? 'لا يقوم النظام بتغيير أي جرعة أو تكرار أو مسار تلقائيًا. تختلف التوجيهات الطبية والدينية للصيام من مريض لآخر ويجب مناقشتها مع الطبيب والمختصين.'
                : 'Never auto-changes dose, frequency, route, or duration. Medical and religious fasting guidance varies by individual and must be discussed with qualified professionals.'}
            </p>
          </div>
        </Panel>

        <Panel
          title={isAr ? 'وضع التخصص السريري' : 'Specialty-Specific Mode'}
          sub={isAr ? 'يفعّل قوالب وحقول التخصص في الاستشارة والمرضى' : 'Activates modular workflows across Consultation & Patients'}
        >
          <div className="grid gap-2.5 text-xs">
            {(
              [
                {
                  id: 'orthopedics',
                  name: isAr ? 'جراحة العظام' : 'Orthopedics',
                  desc: isAr
                    ? 'متابعة الكسور، ما بعد العمليات، التأهيل، مدى الحركة (ROM)، والتصوير الطبي.'
                    : 'Fracture & post-op follow-up, rehab tracking, ROM measurements, imaging timeline.',
                },
                {
                  id: 'ophthalmology',
                  name: isAr ? 'طب وجراحة العيون' : 'Ophthalmology',
                  desc: isAr
                    ? 'جداول قطرات العين، حدة الإبصار (VA)، ضغط العين (IOP)، وملاحظات الصيام.'
                    : 'Eye-drop schedules, visual acuity (OD/OS), intraocular pressure (IOP), Ramadan timing.',
                },
                {
                  id: 'dermatology',
                  name: isAr ? 'الأمراض الجلدية' : 'Dermatology',
                  desc: isAr
                    ? 'خطط العلاج الموضعي، توثيق الموافقة على الصور، وتذكير المتابعة.'
                    : 'Topical regimens, before/after photo consent tracking, follow-up reminders.',
                },
              ] as Array<{ id: ClinicSpecialty; name: string; desc: string }>
            ).map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSpecialty(sp.id)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-start transition ${
                  specialty === sp.id
                    ? 'border-teal-600 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/35'
                    : 'border-slate-200 bg-white hover:border-teal-400 dark:border-slate-800 dark:bg-slate-900/50'
                }`}
              >
                <Stethoscope
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    specialty === sp.id ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{sp.name}</div>
                  <div className="mt-0.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                    {sp.desc}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      {/* Clinic & Physician Header Profile (for A4 Prescription) */}
      <Panel
        title={isAr ? 'بيانات العيادة والطبيب (لترويسة الروشتة)' : 'Clinic & Physician Profile (Prescription Header)'}
        sub={isAr ? 'لا يتم اختلاق رقم قيد أو توقيع أو ختم — اتركها فارغة أو أدخل بياناتك الحقيقية' : 'No registration number, stamp, or signature is ever fabricated'}
        action={
          <button
            type="button"
            onClick={() => resetClinicDemoData()}
            className="rounded-xl border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-rose-400 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300"
          >
            {isAr ? 'إعادة ضبط بيانات العيادة' : 'Reset clinic demo'}
          </button>
        }
      >
        <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1">
            <span className="font-semibold">Clinic Name (EN)</span>
            <input
              value={profile.clinicNameEn}
              onChange={(e) => updateProfile({ clinicNameEn: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">اسم العيادة (عربي)</span>
            <input
              dir="rtl"
              value={profile.clinicNameAr}
              onChange={(e) => updateProfile({ clinicNameAr: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Physician Name (EN)</span>
            <input
              value={profile.physicianNameEn}
              onChange={(e) => updateProfile({ physicianNameEn: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">اسم الطبيب (عربي)</span>
            <input
              dir="rtl"
              value={profile.physicianNameAr}
              onChange={(e) => updateProfile({ physicianNameAr: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Specialty (EN)</span>
            <input
              value={profile.specialtyEn}
              onChange={(e) => updateProfile({ specialtyEn: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Registration / Syndicate No. (optional)</span>
            <input
              value={profile.registrationNumber}
              onChange={(e) => updateProfile({ registrationNumber: e.target.value })}
              placeholder="Leave blank if demo"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Qualifications (optional)</span>
            <input
              value={profile.qualifications}
              onChange={(e) => updateProfile({ qualifications: e.target.value })}
              placeholder="e.g., MSc, MD"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Phone</span>
            <input
              value={profile.phone}
              onChange={(e) => updateProfile({ phone: e.target.value })}
              placeholder="Clinic phone"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Default Consultation Fee (EGP)</span>
            <input
              type="number"
              min={0}
              value={profile.defaultFeeEgp}
              onChange={(e) => updateProfile({ defaultFeeEgp: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="space-y-1 sm:col-span-2 lg:col-span-3">
            <span className="font-semibold">Address (EN / AR)</span>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={profile.addressEn}
                onChange={(e) => updateProfile({ addressEn: e.target.value })}
                placeholder="Address (EN)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              />
              <input
                dir="rtl"
                value={profile.addressAr}
                onChange={(e) => updateProfile({ addressAr: e.target.value })}
                placeholder="العنوان (عربي)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </label>
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Preferences */}
        <Panel title={isAr ? 'تفضيلات الواجهة' : 'Workspace Preferences'}>
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Globe className="h-4 w-4 text-teal-600" />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {isAr ? 'اللغة واتجاه العرض' : 'Language & Direction'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {lang === 'ar' ? 'العربية (RTL)' : 'English (LTR)'}
                  </div>
                </div>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`rounded-md px-3 py-1 font-semibold ${lang === 'en' ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('ar')}
                  className={`rounded-md px-3 py-1 font-semibold ${lang === 'ar' ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                >
                  العربية
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                {theme === 'dark' ? <Moon className="h-4 w-4 text-teal-400" /> : <Sun className="h-4 w-4 text-amber-500" />}
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {isAr ? 'المظهر' : 'Color Theme'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {theme === 'dark' ? (isAr ? 'داكن (أزرق داكن + فيروزي)' : 'Dark Navy / Teal') : (isAr ? 'فاتح سريري' : 'Clinical Light')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleTheme}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-600 dark:text-slate-200"
              >
                {theme === 'dark' ? (isAr ? 'تبديل للفاتح' : 'Switch to Light') : (isAr ? 'تبديل للداكن' : 'Switch to Dark')}
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <div className="mb-2 font-semibold text-slate-900 dark:text-white">
                {isAr ? 'تصفية تنبيهات مركز الإشعارات' : 'Notification Preferences'}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ['redFlags', isAr ? 'علامات حمراء' : 'Red-flag alerts'],
                    ['pendingReviews', isAr ? 'مراجعات معلّقة' : 'Pending SOAP reviews'],
                    ['followUps', isAr ? 'متابعات متأخرة' : 'Overdue follow-ups'],
                    ['systemAlerts', isAr ? 'تنبيهات التكامل' : 'System warnings'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={notifPrefs[k]}
                      onChange={(e) => updateNotifPrefs({ [k]: e.target.checked })}
                      className="accent-teal-600"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 dark:border-rose-900/60 dark:bg-rose-950/20">
              <div>
                <div className="font-semibold text-rose-900 dark:text-rose-200">
                  {isAr ? 'مسح البيانات التجريبية المحلية' : 'Reset Local Demo Workspace'}
                </div>
                <div className="text-[11px] text-rose-800/80 dark:text-rose-300/80">
                  {isAr
                    ? 'يحذف المواعيد والمتابعات والتعديلات المحلية من هذا المتصفح فقط (لا يمس Google Sheets).'
                    : 'Clears local appointments, follow-ups, medications, and draft edits. Does not touch Google Sheets.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  clearLocalWorkspace();
                  setClearedMsg(true);
                  window.setTimeout(() => setClearedMsg(false), 2500);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {clearedMsg ? (isAr ? 'تم المسح' : 'Cleared') : (isAr ? 'مسح' : 'Clear')}
              </button>
            </div>
          </div>
        </Panel>

        {/* Live Integrations & External Dependencies */}
        <Panel
          title={isAr ? 'حالة التكاملات والاعتماديات الخارجية' : 'Integrations & External Dependencies'}
          sub={healthErr || (isAr ? 'فحص مباشر من /api/health' : 'Live diagnostics from /api/health')}
        >
          <div className="space-y-2.5">
            {statusRow(
              'Google Sheets API (Service Account)',
              health?.sheetsReachable,
              casesWarning || 'Reads OrthoClinic_AI_Database (excluding private Patient_Responses).'
            )}
            {statusRow(
              'Gemini AI Backend (gemini-helium)',
              health?.geminiConfigured,
              'Powers /api/consult (aggregate Q&A) and /api/clinical-consult (store: false).'
            )}
            {statusRow(
              'Zapier Red-Flag Alert Webhook (Server-side)',
              health?.redFlagWebhookConfigured,
              'Minimal event POST on new explicit Red_Flag_Status = YES cases. URL stays server-side only.'
            )}
            {statusRow(
              'Zapier Automations (External)',
              false,
              'SOAP drafter, daily digest, weekly guideline watch live outside this app.'
            )}
            {statusRow(
              'WhatsApp Business API',
              false,
              'Not connected — Scheduling provides manual wa.me handoff links only.'
            )}
            {statusRow(
              'Clinician Auth & RBAC / Shared DB',
              false,
              'Shareable no-login demo mode active. Real roles, audit logs, and shared scheduling require a backend auth + database.'
            )}
            {statusRow(
              'Egyptian PDPC Cross-Border Approval',
              false,
              'Mandatory before entering any real identifiable patient data (Law No. 151/2020).'
            )}
          </div>
        </Panel>
      </div>

      {/* Reviewer Notification Subscriptions (Email_Subscriptions A:G) */}
      <ReviewerNotificationsPanel />

      {/* Tool Justification Table */}
      <Panel
        title={isAr ? 'جدول تبرير الأدوات والحدود' : 'Tool Justification Table'}
        sub="Architecture rationale, clinical role, and governance limitations"
      >
        <div className="overflow-x-auto">
          <table className="min-w-full text-start text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                <th className="whitespace-nowrap px-3 py-2.5 text-start font-semibold">Tool / Layer</th>
                <th className="px-3 py-2.5 text-start font-semibold">Role</th>
                <th className="px-3 py-2.5 text-start font-semibold">Rationale</th>
                <th className="px-3 py-2.5 text-start font-semibold">Limits &amp; Governance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top dark:divide-slate-800">
              {TOOL_JUSTIFICATION_ROWS.map((row) => (
                <tr key={row.tool}>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-900 dark:text-white">
                    {row.tool}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700 dark:text-slate-200">{row.role}</td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{row.why}</td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{row.limits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* One-Page Safety Statement & Egyptian Law 151/2020 */}
      <Panel
        title={isAr ? 'بيان السلامة والحوكمة (القانون المصري 151/2020)' : 'One-Page Safety & Governance Statement (Egyptian Law 151/2020)'}
        action={
          <PrintActionButton
            label={isAr ? 'طباعة البيان' : 'Print statement'}
            title={isAr ? 'بيان السلامة والحوكمة (القانون المصري 151/2020)' : 'One-Page Safety & Governance Statement'}
            subtitle="Egyptian Law No. 151/2020 (PDPL) · Tool Justification Table"
            filename="orthoclinic-safety-statement"
            getBodyHtml={() => `
              <div class="grid-2" style="margin-bottom:12px;">
                <div class="section section-muted">
                  <h3>1. Synthetic Data Scope</h3>
                  <p>All patient cases, SOAP drafts (ORTHO-003/004), and prompt tests are synthetic academic records. Raw <code>Patient_Responses</code> are excluded from the dashboard, and AI consultation uses <code>store: false</code>.</p>
                </div>
                <div class="section" style="background:#f0fdfa;border-color:#5eead4;">
                  <h3>2. Human Checkpoints</h3>
                  <p>All AI SOAP notes and consultations are unconfirmed drafts. Bilingual EN/AR patient versions remain permanently on <strong>HOLD</strong>. Demo sign-off writes are server-restricted to ORTHO-003 and ORTHO-004.</p>
                </div>
                <div class="section" style="background:#fff1f2;border-color:#fda4af;">
                  <h3>3. What AI May Not Do</h3>
                  <p>No autonomous diagnosis, final triage, prescribing, dosing, test authorization, unsigned patient messaging, fabricated PMIDs/DOIs, or unverified thresholds.</p>
                </div>
                <div class="section section-warn">
                  <h3>4. Egyptian Law No. 151/2020 (PDPL)</h3>
                  <p>Medical data is sensitive personal data requiring legal basis, security controls, and PDPC cross-border transfer permits. No real identifiable patient data may be entered into external cloud tools until compliance approval is completed.</p>
                </div>
              </div>
              <div class="section">
                <h3>Non-Negotiable Deployment Blockers</h3>
                <ul>${DEPLOYMENT_BLOCKERS.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
              </div>
              <h2 style="margin-top:14px;">Tool Justification Table</h2>
              <table>
                <thead><tr><th>Tool / Layer</th><th>Role</th><th>Rationale</th><th>Limits &amp; Governance</th></tr></thead>
                <tbody>
                  ${TOOL_JUSTIFICATION_ROWS.map(
                    (row) => `<tr><td><strong>${escapeHtml(row.tool)}</strong></td><td>${escapeHtml(row.role)}</td><td>${escapeHtml(row.why)}</td><td>${escapeHtml(row.limits)}</td></tr>`
                  ).join('')}
                </tbody>
              </table>
            `}
            className="print:hidden inline-flex items-center gap-1.5 rounded-xl border border-teal-300 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-200"
          />
        }
      >
        <div className="grid gap-4 text-xs leading-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
            <h4 className="font-bold text-slate-900 dark:text-white">1. Synthetic Data Scope</h4>
            <p className="mt-1 text-slate-600 dark:text-slate-300">
              All patient cases, SOAP drafts (ORTHO-003/004), and prompt tests are synthetic academic
              records. Raw <code>Patient_Responses</code> are excluded from the dashboard, and AI
              consultation uses <code>store: false</code>.
            </p>
          </div>
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 dark:border-teal-900/70 dark:bg-teal-950/25">
            <h4 className="font-bold text-teal-900 dark:text-teal-200">2. Human Checkpoints</h4>
            <p className="mt-1 text-slate-700 dark:text-slate-300">
              All AI SOAP notes and consultations are unconfirmed drafts. Bilingual EN/AR patient
              versions remain permanently on <b>HOLD</b>. Demo sign-off writes are server-restricted
              to ORTHO-003 and ORTHO-004.
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 dark:border-rose-900/70 dark:bg-rose-950/25">
            <h4 className="flex items-center gap-1.5 font-bold text-rose-900 dark:text-rose-200">
              <ShieldAlert className="h-4 w-4" />
              3. What AI May Not Do
            </h4>
            <p className="mt-1 text-slate-700 dark:text-slate-300">
              No autonomous diagnosis, final triage, prescribing, dosing, test authorization,
              unsigned patient messaging, fabricated PMIDs/DOIs, or unverified thresholds.
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/70 dark:bg-amber-950/25">
            <h4 className="font-bold text-amber-900 dark:text-amber-200">
              4. Egyptian Law No. 151/2020 (PDPL)
            </h4>
            <p className="mt-1 text-slate-700 dark:text-slate-300">
              Medical data is sensitive personal data requiring legal basis, security controls, and
              PDPC cross-border transfer permits. No real identifiable patient data may be entered
              into external cloud tools until compliance approval is completed.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <div className="mb-2 text-xs font-bold text-slate-900 dark:text-white">
              {isAr ? 'عوائق الإطلاق السريري غير القابلة للتفاوض' : 'Non-negotiable deployment blockers'}
            </div>
            <ul className="list-disc space-y-1.5 ps-5 text-xs leading-5 text-slate-600 dark:text-slate-300">
              {DEPLOYMENT_BLOCKERS.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
          {onOpenTerms && (
            <button
              type="button"
              onClick={onOpenTerms}
              className="shrink-0 rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-950/70"
            >
              {isAr ? 'مراجعة سياسة الخصوصية والشروط' : 'Review Privacy & Terms'}
            </button>
          )}
        </div>
      </Panel>
    </div>
  );
}
