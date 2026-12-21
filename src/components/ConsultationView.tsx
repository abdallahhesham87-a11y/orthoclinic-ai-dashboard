import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Loader2,
  ShieldAlert,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  postClinicalConsult,
  postConsult,
  type ClinicalConsultInput,
  type ClinicalConsultOutput,
} from '../lib/api';
import { Panel } from './ClinicUI';

const DEMO_CASES: Array<{ label: string; input: Omit<ClinicalConsultInput, 'language'> }> = [
  {
    label: 'Synthetic: Low Back Pain + Sciatica',
    input: {
      presentingComplaint: 'Lower back pain radiating to right posterior thigh and calf for 3 weeks',
      historyOfPresentIllness:
        '42-year-old synthetic demo office worker. Gradual onset after lifting a box. Worse with prolonged sitting and bending forward.',
      duration: '3 weeks',
      painCharacteristics: 'Aching lumbar pain with intermittent sharp shooting sensation down right leg (7/10)',
      medicalHistory: 'No prior spine surgery documented. Hypertension noted.',
      physicalExam: 'Not yet recorded — pending physician exam.',
      investigations: 'None performed yet.',
      previousTreatments: 'Rest and topical warmth with partial short-term relief.',
      redFlagSymptoms: 'Patient denies saddle anesthesia or bowel/bladder symptoms; formal neurological screen not yet documented.',
    },
  },
  {
    label: 'Synthetic: Carpal Tunnel Presentation',
    input: {
      presentingComplaint: 'Bilateral hand numbness and nocturnal tingling, worse on dominant right side',
      historyOfPresentIllness:
        '48-year-old synthetic demo patient waking at night shaking right hand to relieve tingling in thumb, index, and middle fingers.',
      duration: '4 months',
      painCharacteristics: 'Intermittent paresthesia and aching wrist discomfort',
      medicalHistory: 'Hypothyroidism under routine care.',
      physicalExam: 'Pending Tinel/Phalen, sensory mapping, and thenar muscle assessment.',
      investigations: 'None yet.',
      previousTreatments: 'Over-the-counter wrist wrap occasionally.',
      redFlagSymptoms: 'No acute trauma, fever, or sudden loss of grip reported.',
    },
  },
  {
    label: 'Synthetic: Rotator Cuff / Shoulder Pain',
    input: {
      presentingComplaint: 'Right shoulder anterolateral pain on overhead lifting and sleeping on right side',
      historyOfPresentIllness:
        '54-year-old synthetic demo teacher with progressive difficulty reaching top shelves over 6 weeks without acute fall.',
      duration: '6 weeks',
      painCharacteristics: 'Dull ache exacerbated by abduction',
      medicalHistory: 'Type 2 diabetes mellitus.',
      physicalExam: 'Pending active/passive ROM and cuff strength testing.',
      investigations: 'No X-ray or ultrasound yet.',
      previousTreatments: 'Mild activity modification.',
      redFlagSymptoms: 'No fever, weight loss, or acute neurovascular deficit reported.',
    },
  },
];

const EMPTY_FORM: Omit<ClinicalConsultInput, 'language'> = {
  presentingComplaint: '',
  historyOfPresentIllness: '',
  duration: '',
  painCharacteristics: '',
  medicalHistory: '',
  physicalExam: '',
  investigations: '',
  previousTreatments: '',
  redFlagSymptoms: '',
};

export function ConsultationView() {
  const { lang, isAr } = useLanguage();
  const [tab, setTab] = useState<'structured' | 'aggregate'>('structured');

  // Structured consultation state
  const [form, setForm] = useState(EMPTY_FORM);
  const [result, setResult] = useState<ClinicalConsultOutput | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Aggregate Q&A state
  const [aggQ, setAggQ] = useState('');
  const [aggA, setAggA] = useState('');
  const [aggLim, setAggLim] = useState('');
  const [aggLoading, setAggLoading] = useState(false);
  const [aggError, setAggError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.presentingComplaint.trim().length < 3 || loading) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const output = await postClinicalConsult({
        ...form,
        language: lang,
      });
      setResult(output);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'The clinical consultation could not be completed.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAggregateAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aggQ.trim().length < 3 || aggLoading) return;
    setAggLoading(true);
    setAggError('');
    setAggA('');
    setAggLim('');
    try {
      const res = await postConsult(aggQ.trim());
      setAggA(res.answer);
      setAggLim(res.limitations);
    } catch (err) {
      setAggError(err instanceof Error ? err.message : 'Aggregate consultation failed.');
    } finally {
      setAggLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Prominent non-autonomous safety banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-xs leading-6 text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
        <div>
          <div className="font-bold">
            {isAr
              ? 'إشعار سلامة سريرية: أداة دعم تعليمي وليست نظام تشخيص أو وصف دواء تلقائي'
              : 'Clinical Safety Notice: Educational Decision-Support Tool Only'}
          </div>
          <p className="mt-0.5">
            {isAr
              ? 'لا تقوم هذه المنصة بالتشخيص النهائي أو فرز الحالات أو وصف الأدوية. يُمنع إدخال بيانات مرضى حقيقية. جميع المخرجات مُنشأة بالذكاء الاصطناعي ويجب مراجعتها والتحقق منها بواسطة طبيب مرخّص.'
              : 'This platform is NOT an autonomous diagnostic, triage, or prescribing system. Do NOT enter real identifiable patient data. All AI outputs are unconfirmed drafts requiring independent clinician review.'}
          </p>
        </div>
      </div>

      {/* Mode tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#0d1829]">
        <button
          type="button"
          onClick={() => setTab('structured')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            tab === 'structured'
              ? 'bg-teal-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Stethoscope className="h-3.5 w-3.5" />
          {isAr ? 'استشارة حالة منظّمة (9 أقسام)' : 'Structured Case Consultation'}
        </button>
        <button
          type="button"
          onClick={() => setTab('aggregate')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            tab === 'aggregate'
              ? 'bg-teal-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {isAr ? 'استعلام إحصائيات العيادة المجمّعة' : 'Aggregate Clinic Data Q&A'}
        </button>
      </div>

      {tab === 'structured' ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          {/* Input workspace */}
          <Panel
            title={isAr ? 'إدخال بيانات الحالة التجريبية' : 'Structured Orthopedic Case Input'}
            sub={isAr ? 'خادم Gemini (store: false) · لا يُحتفظ بالبيانات' : 'Server-side Gemini (store: false) · synthetic input only'}
          >
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-500">
                {isAr ? 'تحميل حالة تجريبية:' : 'Load demo case:'}
              </span>
              {DEMO_CASES.map((dc) => (
                <button
                  key={dc.label}
                  type="button"
                  onClick={() => {
                    setForm(dc.input);
                    setResult(null);
                    setError('');
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  {dc.label.replace('Synthetic: ', '')}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isAr ? 'الشكوى الرئيسية *' : 'Presenting complaint *'}
                </span>
                <textarea
                  required
                  rows={2}
                  value={form.presentingComplaint}
                  onChange={(e) => setForm((f) => ({ ...f, presentingComplaint: e.target.value }))}
                  placeholder={isAr ? 'مثال: ألم أسفل الظهر يمتد للساق اليمنى…' : 'e.g., Right knee stiffness and mechanical pain on stairs…'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isAr ? 'تاريخ المرض الحالي' : 'History of presenting illness'}
                </span>
                <textarea
                  rows={3}
                  value={form.historyOfPresentIllness}
                  onChange={(e) => setForm((f) => ({ ...f, historyOfPresentIllness: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isAr ? 'المدة' : 'Duration'}
                  </span>
                  <input
                    value={form.duration}
                    onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                    placeholder={isAr ? 'مثال: 3 أسابيع' : 'e.g., 3 weeks'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isAr ? 'خصائص الألم' : 'Pain characteristics'}
                  </span>
                  <input
                    value={form.painCharacteristics}
                    onChange={(e) => setForm((f) => ({ ...f, painCharacteristics: e.target.value }))}
                    placeholder={isAr ? 'موضع، شدة، محفزات…' : 'Quality, radiation, severity…'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              {(
                [
                  ['medicalHistory', isAr ? 'التاريخ الطبي والعمليات السابقة' : 'Relevant medical history'],
                  ['physicalExam', isAr ? 'نتائج الفحص البدني المتاحة' : 'Physical examination findings'],
                  ['investigations', isAr ? 'الأشعة والتحاليل المتاحة' : 'Relevant investigations'],
                  ['previousTreatments', isAr ? 'العلاجات السابقة' : 'Previous treatments'],
                  ['redFlagSymptoms', isAr ? 'أعراض العلامات الحمراء (موجودة / منفية / غير مفحوصة)' : 'Red-flag symptoms (present / absent / unchecked)'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {label}
                  </span>
                  <textarea
                    rows={2}
                    value={form[key]}
                    onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs leading-5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
              ))}

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="submit"
                  disabled={loading || form.presentingComplaint.trim().length < 3}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-teal-700 disabled:opacity-45"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {loading
                    ? isAr ? 'جارٍ التحليل السريري…' : 'Analyzing case…'
                    : isAr ? 'إنشاء تحليل سريري منظّم' : 'Run Structured Analysis'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForm(EMPTY_FORM);
                    setResult(null);
                    setError('');
                  }}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  {isAr ? 'مسح الحقول' : 'Clear'}
                </button>
              </div>
            </form>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200"
              >
                {error}
              </p>
            )}
          </Panel>

          {/* Structured Output Panel */}
          <div className="space-y-4">
            {!result && !loading && (
              <Panel
                title={isAr ? 'مخرجات التحليل المنظّم' : 'Structured Clinical Analysis'}
                sub={isAr ? '9 أقسام سريرية مع فصل الحقائق عن الاستدلال' : '9 clinical sections separating facts from inference'}
              >
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <ClipboardList className="h-10 w-10 text-teal-600/50" />
                  <p className="mt-3 max-w-sm text-xs leading-6 text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'أدخل تفاصيل الحالة التجريبية أو اختر أحد الأمثلة أعلاه ثم اضغط على «إنشاء تحليل سريري منظّم».'
                      : 'Enter synthetic case details or load one of the demo cases on the left to generate a structured orthopedic decision-support analysis.'}
                  </p>
                </div>
              </Panel>
            )}

            {loading && (
              <Panel title={isAr ? 'جارٍ المعالجة…' : 'Generating structured analysis…'}>
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
                  ))}
                </div>
              </Panel>
            )}

            {result && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs leading-6 text-teal-950 dark:border-teal-900/70 dark:bg-teal-950/30 dark:text-teal-100">
                  <div className="font-bold">
                    {isAr ? 'محتوى مُنشأ بالذكاء الاصطناعي · يتطلب مراجعة الطبيب' : 'AI-Generated Analysis · Clinician Review Required'}
                  </div>
                  <p className="mt-1">{result.safetyNotice}</p>
                </div>

                {result.inputInsufficient && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {isAr
                        ? 'المدخلات غير كافية أو غير واضحة لإنتاج تشخيصات تفريقية آمنة. يرجى استكمال المعلومات الناقصة أدناه.'
                        : 'Input flagged as insufficient for safe differential reasoning. Review the missing clinical information below before proceeding.'}
                    </span>
                  </div>
                )}

                <Panel title={`1. ${isAr ? 'ملخص المشكلة السريرية' : 'Clinical Problem Summary'}`}>
                  <p className="text-sm leading-7 text-slate-700 dark:text-slate-200">{result.clinicalSummary}</p>
                </Panel>

                <Panel title={`2. ${isAr ? 'التشخيصات التفريقية المحتملة (غير مؤكّدة)' : 'Relevant Differential Diagnoses (Unconfirmed)'}`}>
                  {result.differentials.length === 0 ? (
                    <p className="text-xs text-slate-500">—</p>
                  ) : (
                    <div className="space-y-2.5">
                      {result.differentials.map((d, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <b className="text-slate-900 dark:text-white">{d.condition}</b>
                            <span className="font-medium text-amber-700 dark:text-amber-300">{d.status}</span>
                          </div>
                          <p className="mt-1 leading-5 text-slate-600 dark:text-slate-300">{d.rationale}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>

                <div className="grid gap-4 md:grid-cols-2">
                  <Panel title={`3. ${isAr ? 'المؤشرات السريرية الداعمة' : 'Supporting Features'}`}>
                    <ul className="list-disc space-y-1.5 ps-4 text-xs leading-5 text-slate-700 dark:text-slate-300">
                      {result.supportingFeatures.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </Panel>
                  <Panel title={`4. ${isAr ? 'المعلومات السريرية الناقصة' : 'Missing Clinical Information'}`}>
                    <ul className="list-disc space-y-1.5 ps-4 text-xs leading-5 text-amber-900 dark:text-amber-200">
                      {result.missingInformation.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </Panel>
                  <Panel title={`5. ${isAr ? 'توصيات الفحص السريري' : 'Examination Recommendations'}`}>
                    <ul className="list-disc space-y-1.5 ps-4 text-xs leading-5 text-slate-700 dark:text-slate-300">
                      {result.examRecommendations.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </Panel>
                  <Panel title={`6. ${isAr ? 'الفحوصات المقترحة للنظر فيها' : 'Investigations to Consider'}`}>
                    <ul className="list-disc space-y-1.5 ps-4 text-xs leading-5 text-slate-700 dark:text-slate-300">
                      {result.investigationsToConsider.map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </Panel>
                </div>

                <Panel
                  title={`7. ${isAr ? 'العلامات الحمراء المحتملة' : 'Potential Red Flags'}`}
                  className="border-rose-200 dark:border-rose-900/70"
                >
                  <ul className="list-disc space-y-1.5 ps-4 text-xs leading-5 text-rose-800 dark:text-rose-200">
                    {result.redFlags.map((x, i) => <li key={i}>{x}</li>)}
                  </ul>
                </Panel>

                <div className="grid gap-4 md:grid-cols-2">
                  <Panel title={`8. ${isAr ? 'مراجع الأدلة الإرشادية' : 'Guideline References'}`}>
                    <ul className="space-y-1.5 text-xs leading-5 text-slate-700 dark:text-slate-300">
                      {result.guidelineReferences.map((x, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                          <span>{x}</span>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                  <Panel title={`9. ${isAr ? 'الخطوات المقترحة للطبيب' : 'Suggested Next Steps for Clinician'}`}>
                    <ul className="space-y-1.5 text-xs leading-5 text-slate-700 dark:text-slate-300">
                      {result.suggestedNextSteps.map((x, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                          <span>{x}</span>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                </div>

                {/* Epistemic separation block */}
                <Panel
                  title={isAr ? 'الفصل المعرفي (مقدّم مقابل استدلال مقابل دليل)' : 'Fact / Inference / Evidence Separation'}
                  sub={isAr ? 'ضابط أمان ضد الهلوسة' : 'Anti-hallucination guardrail'}
                >
                  <div className="grid gap-3 text-xs leading-5 md:grid-cols-3">
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                      <div className="font-bold text-slate-900 dark:text-white">{isAr ? 'ما تم تقديمه' : 'Supplied facts'}</div>
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{result.suppliedSummary}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                      <div className="font-bold text-slate-900 dark:text-white">{isAr ? 'الاستدلال السريري' : 'AI clinical inference'}</div>
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{result.inferenceNote}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                      <div className="font-bold text-slate-900 dark:text-white">{isAr ? 'حالة التحقق من الأدلة' : 'Evidence verification'}</div>
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{result.verifiedEvidenceNote}</p>
                    </div>
                  </div>
                </Panel>
              </div>
            )}
          </div>
        </div>
      ) : (
        <Panel
          title={isAr ? 'استشارة بيانات العيادة المجمّعة' : 'Aggregate Clinic Data Consultation'}
          sub={isAr ? 'ترسل الإحصائيات المجمّعة فقط دون بيانات فردية' : 'Server-built aggregate counts only — no individual records sent'}
        >
          <form onSubmit={handleAggregateAsk} className="max-w-2xl space-y-3">
            <textarea
              rows={3}
              value={aggQ}
              onChange={(e) => setAggQ(e.target.value)}
              placeholder={
                isAr
                  ? 'ما هو التشخيص الأكثر تكرارًا وما إجمالي حالات العلامات الحمراء؟'
                  : 'Which diagnosis has the most cases and how many red flags are recorded?'
              }
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs leading-6 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={aggLoading || aggQ.trim().length < 3}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-45"
            >
              {aggLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isAr ? 'إرسال الاستفسار المجمّع' : 'Ask AI about aggregate data'}
            </button>
          </form>
          {aggError && (
            <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
              {aggError}
            </p>
          )}
          {aggA && (
            <div className="mt-4 max-w-3xl rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-xs leading-6 dark:border-teal-900 dark:bg-teal-950/30">
              <div className="font-bold text-teal-900 dark:text-teal-200">
                {isAr ? 'إجابة مُنشأة بالذكاء الاصطناعي · تحقق قبل الاستخدام' : 'AI-generated aggregate answer · verify against Sheets'}
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-slate-800 dark:text-slate-100">{aggA}</p>
              <p className="mt-2 border-t border-teal-200 pt-2 text-[11px] text-slate-600 dark:border-teal-900 dark:text-slate-300">
                {aggLim}
              </p>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
