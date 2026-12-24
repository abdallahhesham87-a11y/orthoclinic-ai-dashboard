import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Moon,
  Pill,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  Undo2,
  Redo2,
  UserCheck,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import {
  postClinicalConsult,
  postConsult,
  type ClinicalConsultInput,
  type ClinicalConsultOutput,
} from '../lib/api';
import type { ClinicSpecialty } from '../types/clinic';
import { Panel } from './ClinicUI';

type ConsultFormState = Omit<ClinicalConsultInput, 'language'>;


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

const SPECIALTY_TEMPLATES: Record<
  ClinicSpecialty,
  Array<{ label: string; labelAr: string; input: Omit<ClinicalConsultInput, 'language'> }>
> = {
  orthopedics: [
    {
      label: 'Knee Pain',
      labelAr: 'ألم الركبة',
      input: {
        presentingComplaint: 'Right knee mechanical pain aggravated by stairs and squatting',
        historyOfPresentIllness: 'Synthetic template: gradual onset anterior/medial knee pain over 6 weeks without acute twisting trauma.',
        duration: '6 weeks',
        painCharacteristics: 'Aching mechanical pain, mild morning stiffness <15 min',
        medicalHistory: 'Document comorbidities, prior injuries, and current medications.',
        physicalExam: 'Pending effusion, joint-line tenderness, ROM, McMurray, ligament stability.',
        investigations: 'Consider weight-bearing AP/lateral knee X-ray if persistent or trauma.',
        previousTreatments: 'Rest, ice, activity modification.',
        redFlagSymptoms: 'Assess locking, fever/hot swollen joint, acute inability to bear weight.',
      },
    },
    {
      label: 'Low Back Pain + Sciatica',
      labelAr: 'ألم أسفل الظهر وعرق النسا',
      input: {
        presentingComplaint: 'Lower back pain radiating to right posterior thigh and calf for 3 weeks',
        historyOfPresentIllness: '42-year-old synthetic demo office worker. Gradual onset after lifting a box. Worse with prolonged sitting and bending forward.',
        duration: '3 weeks',
        painCharacteristics: 'Aching lumbar pain with intermittent sharp shooting sensation down right leg (7/10)',
        medicalHistory: 'No prior spine surgery documented. Hypertension noted.',
        physicalExam: 'Pending lumbar ROM, straight leg raise, dermatomal sensation, myotomes, reflexes.',
        investigations: 'Imaging deferred unless red flags or persistent neurologic deficit.',
        previousTreatments: 'Rest and topical warmth with partial short-term relief.',
        redFlagSymptoms: 'Patient denies saddle anesthesia or bowel/bladder symptoms; formal neurological screen pending.',
      },
    },
    {
      label: 'Carpal Tunnel Syndrome',
      labelAr: 'متلازمة النفق الرسغي',
      input: {
        presentingComplaint: 'Bilateral hand numbness and nocturnal tingling, worse on dominant right side',
        historyOfPresentIllness: '48-year-old synthetic demo patient waking at night shaking right hand to relieve tingling in thumb, index, and middle fingers.',
        duration: '4 months',
        painCharacteristics: 'Intermittent paresthesia and aching wrist discomfort',
        medicalHistory: 'Hypothyroidism under routine care.',
        physicalExam: 'Pending Tinel/Phalen, sensory mapping, and thenar muscle assessment.',
        investigations: 'None yet; consider NCS/EMG if persistent or thenar weakness.',
        previousTreatments: 'Over-the-counter wrist wrap occasionally.',
        redFlagSymptoms: 'No acute trauma, fever, or sudden loss of grip reported.',
      },
    },
    {
      label: 'Rotator Cuff / Shoulder Pain',
      labelAr: 'ألم الكتف / الكفة المدورة',
      input: {
        presentingComplaint: 'Right shoulder anterolateral pain on overhead lifting and sleeping on right side',
        historyOfPresentIllness: '54-year-old synthetic demo teacher with progressive difficulty reaching top shelves over 6 weeks without acute fall.',
        duration: '6 weeks',
        painCharacteristics: 'Dull ache exacerbated by abduction (painful arc)',
        medicalHistory: 'Type 2 diabetes mellitus. Check prior shoulder dislocation or thyroid disease.',
        physicalExam: 'Pending active/passive ROM, Hawkins/Neer, cuff strength, scapular rhythm.',
        investigations: 'No X-ray or ultrasound yet.',
        previousTreatments: 'Mild activity modification.',
        redFlagSymptoms: 'No fever, weight loss, or acute neurovascular deficit reported.',
      },
    },
    {
      label: 'Osteoarthritis',
      labelAr: 'خشونة المفاصل',
      input: {
        presentingComplaint: 'Chronic bilateral knee stiffness and pain after prolonged walking',
        historyOfPresentIllness: 'Synthetic template: gradual degenerative symptoms over >1 year.',
        duration: '18 months',
        painCharacteristics: 'Deep ache worse with weight-bearing, brief morning stiffness',
        medicalHistory: 'Check renal/GI/CV history before systemic analgesics.',
        physicalExam: 'Pending crepitus, varus/valgus alignment, bony enlargement, ROM.',
        investigations: 'Weight-bearing X-rays if not previously obtained.',
        previousTreatments: 'Topical/exercise trials.',
        redFlagSymptoms: 'Rule out septic arthritis, acute flare with fever, DVT signs.',
      },
    },
    {
      label: 'Fracture Follow-up',
      labelAr: 'متابعة كسر',
      input: {
        presentingComplaint: 'Scheduled fracture follow-up for pain, swelling, and mobility check',
        historyOfPresentIllness: 'Synthetic template: interval review post-immobilization or fixation.',
        duration: '4 weeks post-injury',
        painCharacteristics: 'Improving soreness at fracture site',
        medicalHistory: 'Check smoking status, diabetes, bone health, anticoagulation.',
        physicalExam: 'Pending skin/cast check, neurovascular status, distal pulses, tendon glide.',
        investigations: 'Follow-up orthogonal X-rays to assess alignment and callus.',
        previousTreatments: 'Immobilization / sling / splint.',
        redFlagSymptoms: 'Assess compartment syndrome signs, fever, drainage, numbness, increasing pain.',
      },
    },
    {
      label: 'Tendinopathy',
      labelAr: 'التهاب الأوتار',
      input: {
        presentingComplaint: 'Localized tendon pain worsened by repetitive gripping or loading',
        historyOfPresentIllness: 'Synthetic template: overuse presentation without sudden pop or rupture.',
        duration: '8 weeks',
        painCharacteristics: 'Load-dependent localized ache',
        medicalHistory: 'Note recent fluoroquinolone exposure, diabetes, systemic inflammatory disease.',
        physicalExam: 'Pending focal tenderness, resisted loading test, comparison with contralateral side.',
        investigations: 'Clinical assessment first; US if tear suspected.',
        previousTreatments: 'Load reduction, stretching.',
        redFlagSymptoms: 'Screen sudden rupture, palpable gap, inability to generate force.',
      },
    },
    {
      label: 'Post-op Review',
      labelAr: 'متابعة بعد العملية',
      input: {
        presentingComplaint: 'Routine post-operative orthopedic wound, pain, and rehab review',
        historyOfPresentIllness: 'Synthetic template: interval check after orthopedic surgical procedure.',
        duration: '2 weeks post-op',
        painCharacteristics: 'Gradually improving incisional pain',
        medicalHistory: 'Record procedure type, DVT prophylaxis, allergies.',
        physicalExam: 'Pending incision inspection, erythema/drainage, calf tenderness, distal neurovascular status.',
        investigations: 'Follow-up radiographs per surgical protocol.',
        previousTreatments: 'Post-op dressings and PT protocol.',
        redFlagSymptoms: 'Screen fever, purulent discharge, worsening pain, SOB/chest pain, calf swelling.',
      },
    },
  ],
  ophthalmology: [
    {
      label: 'Red Eye Assessment',
      labelAr: 'تقييم احمرار العين',
      input: {
        presentingComplaint: 'Unilateral/bilateral red eye with irritation or tearing',
        historyOfPresentIllness: 'Synthetic ophthalmology template: document onset, discharge, contact lens use.',
        duration: '3 days',
        painCharacteristics: 'Gritty sensation vs deep aching pain',
        medicalHistory: 'Note autoimmune disease, contact lenses, eye surgeries, allergies.',
        physicalExam: 'Pending VA (OD/OS), pupils, IOP, slit-lamp, fluorescein staining.',
        investigations: 'Slit-lamp exam before empiric drops.',
        previousTreatments: 'Artificial tears.',
        redFlagSymptoms: 'Rule out vision loss, severe pain, photophobia, corneal opacity, elevated IOP.',
      },
    },
    {
      label: 'Blurred Vision Review',
      labelAr: 'مراجعة تشوش الرؤية',
      input: {
        presentingComplaint: 'Gradual or sudden decreased visual acuity in one or both eyes',
        historyOfPresentIllness: 'Synthetic ophthalmology template: painless vs painful vision change.',
        duration: '2 weeks',
        painCharacteristics: 'Painless blurred vision',
        medicalHistory: 'Check diabetes, hypertension, glaucoma, cataract history.',
        physicalExam: 'Pending Snellen VA, pinhole, RAPD, IOP, dilated fundus exam.',
        investigations: 'OCT / visual field as clinically indicated.',
        previousTreatments: 'None.',
        redFlagSymptoms: 'Screen flashes/floaters, curtain defect, sudden severe vision loss, headache.',
      },
    },
  ],
  dermatology: [
    {
      label: 'Rash / Dermatitis',
      labelAr: 'طفح / التهاب جلدي',
      input: {
        presentingComplaint: 'Pruritic erythematous skin eruption involving localized area',
        historyOfPresentIllness: 'Synthetic dermatology template: document onset, spread, exposures, new products.',
        duration: '10 days',
        painCharacteristics: 'Mild-moderate pruritus without mucosal pain',
        medicalHistory: 'Atopy, drug allergies, recent medications, systemic illness.',
        physicalExam: 'Pending lesion morphology, distribution, mucosal/scalp/nail inspection.',
        investigations: 'Clinical exam first; patch test / KOH / biopsy if atypical.',
        previousTreatments: 'Emollients.',
        redFlagSymptoms: 'Rule out mucosal involvement, blistering/Nikolsky, fever, facial edema, anaphylaxis.',
      },
    },
    {
      label: 'Acne Follow-up',
      labelAr: 'متابعة حب الشباب',
      input: {
        presentingComplaint: 'Follow-up evaluation for facial acne vulgaris treatment response',
        historyOfPresentIllness: 'Synthetic dermatology template: check adherence, irritation, dryness.',
        duration: '8 weeks on regimen',
        painCharacteristics: 'Minimal tenderness',
        medicalHistory: 'Pregnancy potential/contraception counseling where relevant, skin sensitivity.',
        physicalExam: 'Pending comedone/papule/nodule count, scarring, PIH.',
        investigations: 'Labs only if systemic therapy requires monitoring.',
        previousTreatments: 'Topical regimen.',
        redFlagSymptoms: 'Screen fulminant nodulocystic flare, systemic symptoms.',
      },
    },
  ],
};

interface ConsultationViewProps {
  onOpenPrescriptions?: () => void;
}

export function ConsultationView({ onOpenPrescriptions }: ConsultationViewProps) {
  const { lang, isAr } = useLanguage();
  const { specialty, localPatients, ramadanMode, queuePatientForRx } = useClinic();
  const [tab, setTab] = useState<'structured' | 'aggregate'>('structured');
  const [selectedLocalPatientId, setSelectedLocalPatientId] = useState<string>('');

  // Structured consultation state with Undo / Redo history
  const [form, setForm] = useState<ConsultFormState>(EMPTY_FORM);
  const [historyPast, setHistoryPast] = useState<ConsultFormState[]>([]);
  const [historyFuture, setHistoryFuture] = useState<ConsultFormState[]>([]);
  const [result, setResult] = useState<ClinicalConsultOutput | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selectedPatient = localPatients.find((p) => p.id === selectedLocalPatientId) || null;
  const specialtyTemplates = SPECIALTY_TEMPLATES[specialty] ?? SPECIALTY_TEMPLATES.orthopedics;
  const hasAnyInput = Object.values(form).some((v) => String(v ?? '').trim().length > 0);

  const commitForm = (next: ConsultFormState) => {
    setHistoryPast((prev) => [...prev.slice(-29), form]);
    setHistoryFuture([]);
    setForm(next);
  };

  const updateField = (key: keyof ConsultFormState, value: string) => {
    setHistoryPast((past) => {
      const last = past[past.length - 1];
      if (last && JSON.stringify(last) === JSON.stringify(form)) return past;
      return [...past.slice(-29), form];
    });
    setHistoryFuture([]);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((past) => past.slice(0, -1));
    setHistoryFuture((future) => [form, ...future.slice(0, 29)]);
    setForm(previous);
    setError('');
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((future) => future.slice(1));
    setHistoryPast((past) => [...past.slice(-29), form]);
    setForm(next);
    setError('');
  };

  const handleClearAll = () => {
    if (hasAnyInput) {
      setHistoryPast((past) => [...past.slice(-29), form]);
      setHistoryFuture([]);
    }
    setForm(EMPTY_FORM);
    setSelectedLocalPatientId('');
    setResult(null);
    setError('');
  };

  const handleSelectPatient = (id: string) => {
    setSelectedLocalPatientId(id);
    const p = localPatients.find((item) => item.id === id);
    if (!p) return;
    commitForm({
      ...form,
      medicalHistory: [
        p.chronicIllnesses && `Chronic: ${p.chronicIllnesses}`,
        p.pastMedicalHistory && `PMH: ${p.pastMedicalHistory}`,
        p.surgicalHistory && `Surgical: ${p.surgicalHistory}`,
        p.currentMedications && `Current meds: ${p.currentMedications}`,
        p.allergies && `Allergies: ${p.allergies}`,
      ]
        .filter(Boolean)
        .join(' | ') || form.medicalHistory,
    });
  };

  const handleSendToRx = () => {
    queuePatientForRx({
      patientId: selectedPatient?.id || '',
      patientNameEn: selectedPatient?.fullNameEn || '',
      patientNameAr: selectedPatient?.fullNameAr || '',
      patientAge: selectedPatient?.age || '',
      patientSex: selectedPatient?.sex || '',
      allergies: selectedPatient?.allergies || '',
      diagnosis: form.presentingComplaint.slice(0, 120),
    });
    onOpenPrescriptions?.();
  };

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
            {/* Optional local patient loader & allergy alert */}
            <div className="mb-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  <UserCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  {isAr ? 'تحميل مريض محلي (تجريبي):' : 'Load local demo patient:'}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedLocalPatientId}
                    onChange={(e) => handleSelectPatient(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    <option value="">{isAr ? '— بدون تحديد —' : '— None selected —'}</option>
                    {localPatients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id} — {isAr ? p.fullNameAr || p.fullNameEn : p.fullNameEn || p.fullNameAr}
                      </option>
                    ))}
                  </select>
                  {onOpenPrescriptions && (
                    <button
                      type="button"
                      onClick={handleSendToRx}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-teal-700"
                    >
                      <Pill className="h-3 w-3" />
                      {isAr ? 'إرسال للروشتة' : 'Send to Rx'}
                    </button>
                  )}
                </div>
              </div>

              {selectedPatient && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded-md bg-white px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                    {selectedPatient.age || '—'}y · {selectedPatient.sex}
                  </span>
                  {selectedPatient.allergies &&
                  selectedPatient.allergies.toLowerCase() !== 'none' &&
                  selectedPatient.allergies.toLowerCase() !== 'no known allergies' ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                      <AlertTriangle className="h-3 w-3" />
                      {isAr ? 'حساسية:' : 'Allergies:'} {selectedPatient.allergies}
                    </span>
                  ) : (
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      {isAr ? 'الحساسيات:' : 'Allergies:'} {selectedPatient.allergies || (isAr ? 'غير موثق' : 'Not documented')}
                    </span>
                  )}
                </div>
              )}

              {ramadanMode && (
                <div className="flex items-center gap-1.5 rounded-lg border border-amber-300/70 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
                  <Moon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? 'وضع رمضان نشط: توثيق أوقات تناول الدواء استشاري فقط ولا يُعدّل الجرعة تلقائيًا.'
                      : 'Ramadan Mode active: timing notes are advisory only — verify fasting suitability individually.'}
                  </span>
                </div>
              )}
            </div>

            {/* Unified Quick Templates & Demo Cases + Undo / Redo / Clear All */}
            <div className="mb-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {isAr
                    ? `القوالب والحالات التجريبية السريعة (${specialty}):`
                    : `Templates & demo cases (${specialty}):`}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={historyPast.length === 0}
                    title={isAr ? 'تراجع' : 'Undo'}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-teal-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    {isAr ? 'تراجع' : 'Undo'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={historyFuture.length === 0}
                    title={isAr ? 'إعادة' : 'Redo'}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-teal-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                    {isAr ? 'إعادة' : 'Redo'}
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    disabled={!hasAnyInput && !result && !selectedLocalPatientId}
                    title={isAr ? 'مسح الكل' : 'Clear all fields'}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {isAr ? 'مسح الكل' : 'Clear all'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {specialtyTemplates.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      commitForm(tpl.input);
                      setResult(null);
                      setError('');
                    }}
                    className="rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-[11px] font-semibold text-teal-800 transition hover:border-teal-500 hover:bg-teal-100 dark:border-teal-900/70 dark:bg-teal-950/40 dark:text-teal-300"
                  >
                    {isAr ? tpl.labelAr : tpl.label}
                  </button>
                ))}
              </div>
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
                  onChange={(e) => updateField('presentingComplaint', e.target.value)}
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
                  onChange={(e) => updateField('historyOfPresentIllness', e.target.value)}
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
                    onChange={(e) => updateField('duration', e.target.value)}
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
                    onChange={(e) => updateField('painCharacteristics', e.target.value)}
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
                    onChange={(e) => updateField(key, e.target.value)}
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
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {isAr ? 'مسح الكل' : 'Clear all'}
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
                  <Panel title={`3A. ${isAr ? 'المؤشرات المناقضة أو غير الموثقة' : 'Contradicting / Not-Documented Features'}`}>
                    <ul className="list-disc space-y-1.5 ps-4 text-xs leading-5 text-amber-900 dark:text-amber-200">
                      {(result.contradictingOrAbsentFeatures ?? []).map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </Panel>
                  <Panel title={`3B. ${isAr ? 'مراجعة الأدوية والحساسية' : 'Medication & Allergy Safety Checks'}`}>
                    <ul className="list-disc space-y-1.5 ps-4 text-xs leading-5 text-amber-900 dark:text-amber-200">
                      {(result.medicationSafetyChecks ?? []).map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                    <p className="mt-2 text-[11px] text-slate-500">
                      {isAr
                        ? 'لا تُعد هذه توصية دوائية؛ يلزم تحقق الطبيب.'
                        : 'Not a medication recommendation; clinician verification is required.'}
                    </p>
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
