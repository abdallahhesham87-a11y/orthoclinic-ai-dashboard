import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  Eye,
  MessageCircle,
  Pill,
  Plus,
  Search,
  Sparkles,
  Stethoscope,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import type { LocalPatientRecord } from '../types/clinic';
import {
  canDocumentClinical,
  canPrescribe,
  canViewPatientName,
  canViewRevenue,
  maskPatientName,
} from '../utils/permissions';
import { escapeHtml } from '../utils/print';
import { generateLocalPatientId, validateLocalPatientId } from '../utils/localPatientSafety';
import { Panel } from './ClinicUI';
import { PrintActionButton } from './PrintButton';
import { VitalsLabsTab } from './VitalsLabsTab';
import { WhatsAppDraftModal } from './WhatsAppDraftModal';

interface LocalPatientsPanelProps {
  initialSelectedId?: string;
  onOpenPrescriptions?: () => void;
}

function emptyPatient(defaultFeeEgp: number, existingIds: string[] = []): LocalPatientRecord {
  const now = new Date().toISOString();
  return {
    id: generateLocalPatientId(existingIds),
    fullNameEn: '',
    fullNameAr: '',
    dob: '',
    age: '',
    sex: 'Male',
    phone: '',
    address: '',
    emergencyContact: '',
    allergies: '',
    chronicIllnesses: '',
    pastMedicalHistory: '',
    surgicalHistory: '',
    currentMedications: '',
    consultationFeeEgp: defaultFeeEgp || 500,
    notes: '',
    specialtyData: {
      rom: '',
      rehabPlan: '',
      imagingSummary: '',
      functionalScore: '',
      visualAcuityOD: '',
      visualAcuityOS: '',
      iopOD: '',
      iopOS: '',
      eyeDropSchedule: '',
      skinArea: '',
      topicalRegimen: '',
      consentForPhotos: false,
    },
    createdAt: now,
    updatedAt: now,
  };
}

function calcAgeFromDob(dob: string): string {
  if (!dob) return '';
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return '';
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age >= 0 && age < 130 ? String(age) : '';
}

function hasAllergyWarning(allergies: string): boolean {
  const clean = allergies.trim().toLowerCase();
  if (!clean) return false;
  return !['none', 'nkda', 'no known allergies', 'لا يوجد', 'لا توجد'].includes(clean);
}

export function LocalPatientsPanel({ initialSelectedId, onOpenPrescriptions }: LocalPatientsPanelProps) {
  const { isAr } = useLanguage();
  const {
    localPatients,
    saveLocalPatient,
    deleteLocalPatient,
    specialty,
    profile,
    prescriptions,
    queuePatientForRx,
    activeRole,
  } = useClinic();
  const showNames = canViewPatientName(activeRole);
  const canRx = canPrescribe(activeRole);
  const canClinical = canDocumentClinical(activeRole);
  const showRevenue = canViewRevenue(activeRole);

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'id'>('updated');
  const [sexFilter, setSexFilter] = useState<'all' | 'Male' | 'Female'>('all');
  const [selectedId, setSelectedId] = useState<string>(initialSelectedId || localPatients[0]?.id || '');
  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
    }
  }, [initialSelectedId]);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<LocalPatientRecord>(() =>
    emptyPatient(profile.defaultFeeEgp, localPatients.map((p) => p.id))
  );
  const [isNewDraft, setIsNewDraft] = useState(true);
  const [editingOriginalId, setEditingOriginalId] = useState<string>('');
  const [idError, setIdError] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'profile' | 'vitals'>('profile');
  const [waOpen, setWaOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return localPatients
      .filter((p) => {
        if (sexFilter !== 'all' && p.sex !== sexFilter) return false;
        if (!q) return true;
        return (
          p.id.toLowerCase().includes(q) ||
          (showNames && p.fullNameEn.toLowerCase().includes(q)) ||
          (showNames && p.fullNameAr.toLowerCase().includes(q)) ||
          p.phone.toLowerCase().includes(q) ||
          p.allergies.toLowerCase().includes(q) ||
          p.chronicIllnesses.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name' && showNames) {
          return (a.fullNameEn || a.fullNameAr).localeCompare(b.fullNameEn || b.fullNameAr);
        }
        if (sortBy === 'id' || (sortBy === 'name' && !showNames)) return a.id.localeCompare(b.id);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [localPatients, query, sexFilter, sortBy, showNames]);

  const selected =
    localPatients.find((p) => p.id === selectedId) || filtered[0] || localPatients[0] || null;

  const linkedRx = useMemo(
    () => (selected ? prescriptions.filter((rx) => rx.patientId === selected.id) : []),
    [prescriptions, selected]
  );

  const openCreate = () => {
    setDraft(emptyPatient(profile.defaultFeeEgp, localPatients.map((p) => p.id)));
    setIsNewDraft(true);
    setEditingOriginalId('');
    setIdError('');
    setModalOpen(true);
  };

  const openEdit = (p: LocalPatientRecord) => {
    setDraft({
      ...p,
      specialtyData: { ...(p.specialtyData ?? {}) },
    });
    setIsNewDraft(false);
    setEditingOriginalId(p.id);
    setIdError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const idCheck = validateLocalPatientId(
      localPatients,
      draft.id,
      isNewDraft,
      isNewDraft ? undefined : editingOriginalId
    );
    if (!idCheck.ok) {
      setIdError(
        idCheck.reason === 'empty'
          ? isAr
            ? 'رقم المريض مطلوب.'
            : 'Patient ID is required.'
          : isAr
            ? 'رقم المريض مستخدم بالفعل لمريض محلي آخر. اختر رقمًا فريدًا حتى لا يُستبدل السجل.'
            : 'This Patient ID already exists. Choose a unique ID so the existing record is not overwritten.'
      );
      return;
    }
    const idTrim = idCheck.id;
    if (showNames && !draft.fullNameEn.trim() && !draft.fullNameAr.trim()) return;
    const now = new Date().toISOString();
    const existing = !isNewDraft ? localPatients.find((p) => p.id === idTrim) : undefined;
    const record: LocalPatientRecord = {
      ...draft,
      id: idTrim,
      fullNameEn: showNames
        ? draft.fullNameEn.trim()
        : existing?.fullNameEn || draft.fullNameEn.trim() || idTrim,
      fullNameAr: showNames ? draft.fullNameAr.trim() : existing?.fullNameAr || '',
      age: draft.age.trim() || calcAgeFromDob(draft.dob),
      consultationFeeEgp: Math.max(0, Number(draft.consultationFeeEgp) || 0),
      updatedAt: now,
      createdAt: isNewDraft ? now : draft.createdAt,
    };
    const saved = saveLocalPatient(record, { isNew: isNewDraft });
    if (!saved) {
      setIdError(
        isAr
          ? 'رقم المريض مستخدم بالفعل. لم يتم حفظ التعديل لتفادي استبدال سجل موجود.'
          : 'This Patient ID already exists. Save was blocked to avoid overwriting an existing record.'
      );
      return;
    }
    setIdError('');
    setSelectedId(record.id);
    setModalOpen(false);
  };

  const handleWriteRx = (p: LocalPatientRecord) => {
    queuePatientForRx({
      patientId: p.id,
      patientNameEn: p.fullNameEn,
      patientNameAr: p.fullNameAr,
      patientAge: p.age || calcAgeFromDob(p.dob),
      patientSex: p.sex,
      allergies: p.allergies,
    });
    onOpenPrescriptions?.();
  };

  const buildPatientSummaryHtml = (p: LocalPatientRecord): string => {
    const row = (label: string, val?: string) =>
      `<tr><th style="width:32%;text-align:start;padding:6px 8px;border:1px solid #cbd5e1;background:#f8fafc;">${escapeHtml(label)}</th><td style="padding:6px 8px;border:1px solid #cbd5e1;">${escapeHtml(val || '—')}</td></tr>`;

    const spec = p.specialtyData ?? {};
    let specSection = '';
    if (specialty === 'orthopedics') {
      specSection = `
        <h3 style="margin:14px 0 6px;font-size:13px;color:#0f766e;">Orthopedics Notes</h3>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          ${row('Range of Motion (ROM)', spec.rom)}
          ${row('Rehab / PT Plan', spec.rehabPlan)}
          ${row('Imaging Summary', spec.imagingSummary)}
          ${row('Functional Score', spec.functionalScore)}
        </table>`;
    } else if (specialty === 'ophthalmology') {
      specSection = `
        <h3 style="margin:14px 0 6px;font-size:13px;color:#0f766e;">Ophthalmology Notes</h3>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          ${row('Visual Acuity OD / OS', `${spec.visualAcuityOD || '—'} / ${spec.visualAcuityOS || '—'}`)}
          ${row('IOP OD / OS', `${spec.iopOD || '—'} / ${spec.iopOS || '—'}`)}
          ${row('Eye Drop Schedule', spec.eyeDropSchedule)}
        </table>`;
    } else {
      specSection = `
        <h3 style="margin:14px 0 6px;font-size:13px;color:#0f766e;">Dermatology Notes</h3>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          ${row('Affected Skin Area', spec.skinArea)}
          ${row('Topical Regimen', spec.topicalRegimen)}
          ${row('Clinical Photo Consent', spec.consentForPhotos ? 'Recorded (demo)' : 'Not recorded')}
        </table>`;
    }

    return `
      <div style="margin-bottom:10px;padding:8px 10px;border:1px solid #f59e0b;background:#fffbeb;font-size:11px;">
        <strong>Synthetic Local Demo Record:</strong> Stored only in this browser. Do not enter real identifiable patient data.
      </div>
      <h3 style="margin:8px 0 6px;font-size:13px;color:#0f766e;">Patient Profile (${escapeHtml(p.id)})</h3>
      <table style="width:100%;border-collapse:collapse;font-size:11px;">
        ${row('Name (EN)', showNames ? p.fullNameEn : maskPatientName(p.fullNameEn, p.id, activeRole, false))}
        ${row('Name (AR)', showNames ? p.fullNameAr : maskPatientName(p.fullNameAr, p.id, activeRole, true))}
        ${row('DOB / Age / Sex', `${p.dob || '—'} · ${p.age || calcAgeFromDob(p.dob) || '—'} yrs · ${p.sex}`)}
        ${row('Phone', p.phone)}
        ${row('Address', p.address)}
        ${row('Emergency Contact', p.emergencyContact)}
        ${row('Allergies', p.allergies)}
        ${row('Chronic Illnesses', p.chronicIllnesses)}
        ${row('Past Medical History', p.pastMedicalHistory)}
        ${row('Surgical History', p.surgicalHistory)}
        ${row('Current Medications', p.currentMedications)}
        ${showRevenue ? row('Demo Consultation Fee', `${p.consultationFeeEgp} EGP`) : ''}
        ${row('Notes', p.notes)}
      </table>
      ${specSection}
    `;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs text-teal-950 dark:border-teal-900/70 dark:bg-teal-950/30 dark:text-teal-100">
        <span>
          {isAr
            ? 'سجل مرضى تجريبي ثنائي اللغة (محلي في المتصفح). لا تُدخل بيانات مرضى حقيقية.'
            : 'Browser-local bilingual demo registry (EN / AR). Synthetic data only — do not enter real identifiable patient records.'}
        </span>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-teal-700"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {isAr ? 'تسجيل مريض جديد' : 'Register Patient'}
        </button>
      </div>

      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Sidebar list */}
        <Panel
          title={isAr ? 'المرضى المسجلون محليًا' : 'Local Bilingual Patients'}
          sub={`${filtered.length} / ${localPatients.length}`}
        >
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  showNames
                    ? isAr ? 'بحث بالاسم، الهاتف، المعرّف…' : 'Search name, phone, ID, allergy…'
                    : isAr ? 'بحث بالمعرّف أو الهاتف…' : 'Search ID, phone, allergy…'
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-8 pe-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex gap-2">
              <select
                value={sexFilter}
                onChange={(e) => setSexFilter(e.target.value as 'all' | 'Male' | 'Female')}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all">{isAr ? 'الكل' : 'All sexes'}</option>
                <option value="Male">{isAr ? 'ذكر' : 'Male'}</option>
                <option value="Female">{isAr ? 'أنثى' : 'Female'}</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'updated' | 'name' | 'id')}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="updated">{isAr ? 'الأحدث تعديلاً' : 'Recently updated'}</option>
                <option value="name">{isAr ? 'الاسم' : 'Name'}</option>
                <option value="id">{isAr ? 'المعرّف' : 'ID'}</option>
              </select>
            </div>

            <div className="max-h-[520px] space-y-2 overflow-y-auto pe-1">
              {filtered.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  {isAr ? 'لا توجد سجلات مطابقة.' : 'No matching local patients.'}
                </p>
              ) : (
                filtered.map((p) => {
                  const active = selected?.id === p.id;
                  const allergyAlert = hasAllergyWarning(p.allergies);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      className={`w-full rounded-xl border p-3 text-start transition ${
                        active
                          ? 'border-teal-500 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/30'
                          : 'border-slate-200 hover:border-teal-300 dark:border-slate-800 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-teal-700 dark:text-teal-400">
                          {p.id}
                        </span>
                        {showRevenue && (
                          <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                            {p.consultationFeeEgp} EGP
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {maskPatientName(p.fullNameEn || p.fullNameAr, p.id, activeRole, isAr)}
                      </div>
                      {showNames && p.fullNameAr && p.fullNameEn && (
                        <div className="truncate text-[11px] text-slate-500" dir="rtl">
                          {p.fullNameAr}
                        </div>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                        <span>{p.age || calcAgeFromDob(p.dob) || '—'}y · {p.sex}</span>
                        {allergyAlert && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            {isAr ? 'حساسية' : 'Allergy'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </Panel>

        {/* Detail view */}
        {selected ? (
          <div className="min-w-0 space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1829]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400">
                    {selected.id} · {isAr ? 'سجل تجريبي محلي' : 'LOCAL DEMO RECORD'}
                  </div>
                  <h3 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                    {maskPatientName(selected.fullNameEn || selected.fullNameAr, selected.id, activeRole, isAr)}
                  </h3>
                  {showNames && selected.fullNameAr && (
                    <div className="text-sm font-medium text-slate-600 dark:text-slate-300" dir="rtl">
                      {selected.fullNameAr}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onOpenPrescriptions && canRx && (
                    <button
                      type="button"
                      onClick={() => handleWriteRx(selected)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
                    >
                      <Pill className="h-3.5 w-3.5" />
                      {isAr ? 'كتابة روشتة' : 'Write Prescription'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setWaOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-950/70"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    {isAr ? 'مسودة واتساب' : 'WhatsApp Draft'}
                  </button>
                  <PrintActionButton
                    label={isAr ? 'طباعة الملخص / PDF' : 'Print Summary / PDF'}
                    title={`${showNames ? selected.fullNameEn || selected.id : selected.id} — Patient Summary`}
                    subtitle={`ID: ${selected.id} · ${profile.clinicNameEn}`}
                    filename={`patient-${selected.id}`}
                    getBodyHtml={() => buildPatientSummaryHtml(selected)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => openEdit(selected)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {isAr ? 'تعديل' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selected.id)}
                    aria-label="Delete patient"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {confirmDeleteId === selected.id && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  <span>
                    {isAr
                      ? `هل أنت متأكد من حذف السجل التجريبي ${selected.id}؟`
                      : `Delete local demo record ${selected.id}?`}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        deleteLocalPatient(selected.id);
                        setConfirmDeleteId(null);
                      }}
                      className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-700"
                    >
                      {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}

              {hasAllergyWarning(selected.allergies) && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50/90 p-3 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/35 dark:text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {isAr ? 'تنبيه حساسية مسجّلة:' : 'Documented Allergy Alert:'}{' '}
                    {selected.allergies}
                  </span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDetailTab('profile')}
                  className={`border-b-2 px-3.5 py-2 text-xs font-semibold transition ${
                    detailTab === 'profile'
                      ? 'border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {isAr ? 'الملف الطبي' : 'Profile & History'}
                </button>
                {canClinical && (
                  <button
                    type="button"
                    onClick={() => setDetailTab('vitals')}
                    className={`border-b-2 px-3.5 py-2 text-xs font-semibold transition ${
                      detailTab === 'vitals'
                        ? 'border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {isAr ? 'العلامات الحيوية والتحاليل' : 'Vitals & Blood Work'}
                  </button>
                )}
              </div>

              {detailTab === 'vitals' && canClinical ? (
                <div className="mt-4">
                  <VitalsLabsTab
                    patientId={selected.id}
                    patientLabel={maskPatientName(selected.fullNameEn || selected.fullNameAr, selected.id, activeRole, isAr)}
                  />
                </div>
              ) : (
                <>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                  <div className="text-[11px] text-slate-500">{isAr ? 'العمر / الجنس' : 'Age / Sex'}</div>
                  <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {selected.age || calcAgeFromDob(selected.dob) || '—'} · {selected.sex}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                  <div className="text-[11px] text-slate-500">{isAr ? 'الهاتف' : 'Phone'}</div>
                  <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {selected.phone || '—'}
                  </div>
                </div>
                {showRevenue && (
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                    <div className="text-[11px] text-slate-500">{isAr ? 'رسوم الكشف (تجريبي)' : 'Demo Fee (EGP)'}</div>
                    <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                      {selected.consultationFeeEgp} EGP
                    </div>
                  </div>
                )}
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                  <div className="text-[11px] text-slate-500">{isAr ? 'الروشتات المرتبطة' : 'Linked Prescriptions'}</div>
                  <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {linkedRx.length}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="font-semibold text-slate-500">{isAr ? 'العنوان' : 'Address'}</div>
                  <div className="mt-1 text-slate-800 dark:text-slate-200">{selected.address || '—'}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="font-semibold text-slate-500">{isAr ? 'جهة اتصال الطوارئ' : 'Emergency Contact'}</div>
                  <div className="mt-1 text-slate-800 dark:text-slate-200">{selected.emergencyContact || '—'}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="font-semibold text-slate-500">{isAr ? 'الأمراض المزمنة' : 'Chronic Illnesses'}</div>
                  <div className="mt-1 text-slate-800 dark:text-slate-200">{selected.chronicIllnesses || '—'}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="font-semibold text-slate-500">{isAr ? 'الأدوية الحالية' : 'Current Medications'}</div>
                  <div className="mt-1 text-slate-800 dark:text-slate-200">{selected.currentMedications || '—'}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="font-semibold text-slate-500">{isAr ? 'التاريخ الطبي السابق' : 'Past Medical History'}</div>
                  <div className="mt-1 text-slate-800 dark:text-slate-200">{selected.pastMedicalHistory || '—'}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="font-semibold text-slate-500">{isAr ? 'التاريخ الجراحي' : 'Surgical History'}</div>
                  <div className="mt-1 text-slate-800 dark:text-slate-200">{selected.surgicalHistory || '—'}</div>
                </div>
              </div>

              {/* Specialty-specific structured block */}
              <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/40 p-4 dark:border-teal-900/70 dark:bg-teal-950/20">
                <div className="mb-2 flex items-center gap-2 text-xs font-bold capitalize text-teal-800 dark:text-teal-300">
                  {specialty === 'ophthalmology' ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : specialty === 'dermatology' ? (
                    <Sparkles className="h-3.5 w-3.5" />
                  ) : (
                    <Stethoscope className="h-3.5 w-3.5" />
                  )}
                  {isAr ? `حقول التخصص (${specialty})` : `Specialty Measurements (${specialty})`}
                </div>
                {specialty === 'orthopedics' && (
                  <div className="grid gap-2 text-xs sm:grid-cols-2">
                    <div><span className="text-slate-500">ROM:</span> {selected.specialtyData?.rom || '—'}</div>
                    <div><span className="text-slate-500">Functional Score:</span> {selected.specialtyData?.functionalScore || '—'}</div>
                    <div><span className="text-slate-500">Rehab Plan:</span> {selected.specialtyData?.rehabPlan || '—'}</div>
                    <div><span className="text-slate-500">Imaging Summary:</span> {selected.specialtyData?.imagingSummary || '—'}</div>
                  </div>
                )}
                {specialty === 'ophthalmology' && (
                  <div className="grid gap-2 text-xs sm:grid-cols-2">
                    <div><span className="text-slate-500">VA OD / OS:</span> {selected.specialtyData?.visualAcuityOD || '—'} / {selected.specialtyData?.visualAcuityOS || '—'}</div>
                    <div><span className="text-slate-500">IOP OD / OS:</span> {selected.specialtyData?.iopOD || '—'} / {selected.specialtyData?.iopOS || '—'}</div>
                    <div className="sm:col-span-2"><span className="text-slate-500">Eye Drop Schedule:</span> {selected.specialtyData?.eyeDropSchedule || '—'}</div>
                  </div>
                )}
                {specialty === 'dermatology' && (
                  <div className="grid gap-2 text-xs sm:grid-cols-2">
                    <div><span className="text-slate-500">Skin Area:</span> {selected.specialtyData?.skinArea || '—'}</div>
                    <div><span className="text-slate-500">Photo Consent:</span> {selected.specialtyData?.consentForPhotos ? 'Recorded (demo)' : 'Not recorded'}</div>
                    <div className="sm:col-span-2"><span className="text-slate-500">Topical Regimen:</span> {selected.specialtyData?.topicalRegimen || '—'}</div>
                  </div>
                )}
              </div>

              {selected.notes && (
                <div className="mt-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <div className="font-semibold text-slate-500">{isAr ? 'ملاحظات' : 'Notes'}</div>
                  <p className="mt-1 whitespace-pre-wrap text-slate-800 dark:text-slate-200">{selected.notes}</p>
                </div>
              )}

              {linkedRx.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                    {isAr ? 'سجل الروشتات المحلية' : 'Linked Local Prescriptions'}
                  </div>
                  <div className="space-y-1.5">
                    {linkedRx.map((rx) => (
                      <div
                        key={rx.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                      >
                        <span>
                          <b className="font-mono">{rx.id}</b> · {rx.date} · {rx.items.length} item(s)
                        </span>
                        <span className={rx.status === 'approved' ? 'font-semibold text-emerald-600' : 'text-amber-600'}>
                          {rx.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
                </>
              )}
            </section>
          </div>
        ) : (
          <Panel title={isAr ? 'لا يوجد مرضى محليون' : 'No local patients yet'}>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <Plus className="h-3.5 w-3.5" />
              {isAr ? 'تسجيل أول مريض تجريبي' : 'Register first demo patient'}
            </button>
          </Panel>
        )}
      </div>

      {selected && (
        <WhatsAppDraftModal
          open={waOpen}
          initialPhone={selected.phone}
          recipientLabel={
            showNames
              ? `${selected.fullNameEn || selected.fullNameAr} (${selected.id})`
              : maskPatientName(selected.fullNameEn, selected.id, activeRole, isAr)
          }
          draftEn={`Hello${showNames ? ` ${selected.fullNameEn || selected.fullNameAr}` : ''},\n\nThis is ${profile.physicianNameEn || 'your physician'} from ${profile.clinicNameEn}. I am following up regarding your clinic visit (Ref: ${selected.id}).\n\nPlease let us know how you are feeling and reply if you have any questions or would like to confirm your next appointment.\n\nWarm regards,\n${profile.clinicNameEn}`}
          draftAr={`مرحبًا${showNames ? ` ${selected.fullNameAr || selected.fullNameEn}` : ''}،\n\nمعكم ${profile.physicianNameAr || 'طبيبك'} من ${profile.clinicNameAr}. نتابع معكم حالتكم بخصوص الزيارة المرجعية (${selected.id}).\n\nنرجو طمأنتنا على حالتكم والرد في حال وجود أي استفسار أو لتأكيد موعد المتابعة القادم.\n\nمع خالص التحيات،\n${profile.clinicNameAr}`}
          onClose={() => setWaOpen(false)}
        />
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d1829]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isNewDraft
                  ? isAr ? 'تسجيل مريض تجريبي جديد' : 'Register Local Demo Patient'
                  : isAr ? 'تعديل بيانات المريض' : 'Edit Local Demo Patient'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'رقم المريض *' : 'Patient ID *'}</span>
                  <input
                    required
                    value={draft.id}
                    disabled={!isNewDraft}
                    onChange={(e) => {
                      setIdError('');
                      setDraft((d) => ({ ...d, id: e.target.value }));
                    }}
                    aria-invalid={Boolean(idError)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                  />
                  {idError && (
                    <span role="alert" className="mt-1 block text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      {idError}
                    </span>
                  )}
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'الاسم بالإنجليزية *' : 'Full Name (EN) *'}</span>
                  {showNames ? (
                    <input
                      required={!draft.fullNameAr.trim()}
                      value={draft.fullNameEn}
                      onChange={(e) => setDraft((d) => ({ ...d, fullNameEn: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                    />
                  ) : (
                    <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                      {isAr ? 'محمي (للطبيب فقط)' : 'Protected (Physician only)'}
                    </div>
                  )}
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'الاسم بالعربية' : 'Full Name (AR)'}</span>
                  {showNames ? (
                    <input
                      dir="rtl"
                      value={draft.fullNameAr}
                      onChange={(e) => setDraft((d) => ({ ...d, fullNameAr: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                    />
                  ) : (
                    <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                      {isAr ? 'محمي (للطبيب فقط)' : 'Protected (Physician only)'}
                    </div>
                  )}
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'تاريخ الميلاد' : 'Date of Birth'}</span>
                  <input
                    type="date"
                    value={draft.dob}
                    onChange={(e) => {
                      const dob = e.target.value;
                      setDraft((d) => ({ ...d, dob, age: calcAgeFromDob(dob) || d.age }));
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'العمر' : 'Age'}</span>
                  <input
                    value={draft.age}
                    onChange={(e) => setDraft((d) => ({ ...d, age: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'الجنس' : 'Sex'}</span>
                  <select
                    value={draft.sex}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, sex: e.target.value as LocalPatientRecord['sex'] }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="Male">{isAr ? 'ذكر' : 'Male'}</option>
                    <option value="Female">{isAr ? 'أنثى' : 'Female'}</option>
                    <option value="Unspecified">{isAr ? 'غير محدد' : 'Unspecified'}</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'رسوم الكشف (ج.م)' : 'Fee (EGP)'}</span>
                  <input
                    type="number"
                    min={0}
                    value={draft.consultationFeeEgp}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, consultationFeeEgp: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'الهاتف' : 'Phone'}</span>
                  <input
                    value={draft.phone}
                    onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'العنوان' : 'Address'}</span>
                  <input
                    value={draft.address}
                    onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'جهة الطوارئ' : 'Emergency Contact'}</span>
                  <input
                    value={draft.emergencyContact}
                    onChange={(e) => setDraft((d) => ({ ...d, emergencyContact: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block font-semibold text-rose-700 dark:text-rose-400">
                    {isAr ? 'الحساسيات الدوائية / الغذائية' : 'Allergies'}
                  </span>
                  <input
                    value={draft.allergies}
                    onChange={(e) => setDraft((d) => ({ ...d, allergies: e.target.value }))}
                    placeholder={isAr ? 'مثال: لا يوجد أو بنسلين' : 'e.g., NKDA or Penicillin'}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'الأمراض المزمنة' : 'Chronic Illnesses'}</span>
                  <input
                    value={draft.chronicIllnesses}
                    onChange={(e) => setDraft((d) => ({ ...d, chronicIllnesses: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'التاريخ الطبي السابق' : 'Past Medical History'}</span>
                  <textarea
                    rows={2}
                    value={draft.pastMedicalHistory}
                    onChange={(e) => setDraft((d) => ({ ...d, pastMedicalHistory: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block font-semibold">{isAr ? 'التاريخ الجراحي' : 'Surgical History'}</span>
                  <textarea
                    rows={2}
                    value={draft.surgicalHistory}
                    onChange={(e) => setDraft((d) => ({ ...d, surgicalHistory: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block font-semibold">{isAr ? 'الأدوية الحالية' : 'Current Medications'}</span>
                <input
                  value={draft.currentMedications}
                  onChange={(e) => setDraft((d) => ({ ...d, currentMedications: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              {/* Specialty Fields */}
              <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-3 dark:border-teal-900/70 dark:bg-teal-950/20">
                <div className="mb-2 font-bold capitalize text-teal-800 dark:text-teal-300">
                  {isAr ? `حقول التخصص (${specialty})` : `Specialty Fields (${specialty})`}
                </div>
                {specialty === 'orthopedics' && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      placeholder="Range of Motion (ROM)"
                      value={draft.specialtyData?.rom ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, rom: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      placeholder="Functional Score (e.g. KOOS, DASH)"
                      value={draft.specialtyData?.functionalScore ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, functionalScore: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      placeholder="Rehab / PT Plan"
                      value={draft.specialtyData?.rehabPlan ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, rehabPlan: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      placeholder="Imaging Summary"
                      value={draft.specialtyData?.imagingSummary ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, imagingSummary: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                )}
                {specialty === 'ophthalmology' && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      placeholder="Visual Acuity OD (Right)"
                      value={draft.specialtyData?.visualAcuityOD ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, visualAcuityOD: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      placeholder="Visual Acuity OS (Left)"
                      value={draft.specialtyData?.visualAcuityOS ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, visualAcuityOS: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      placeholder="IOP OD (mmHg)"
                      value={draft.specialtyData?.iopOD ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, iopOD: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      placeholder="IOP OS (mmHg)"
                      value={draft.specialtyData?.iopOS ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, iopOS: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      placeholder="Eye Drop Schedule"
                      value={draft.specialtyData?.eyeDropSchedule ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, eyeDropSchedule: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                )}
                {specialty === 'dermatology' && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      placeholder="Affected Skin Area"
                      value={draft.specialtyData?.skinArea ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, skinArea: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.specialtyData?.consentForPhotos)}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, consentForPhotos: e.target.checked } }))
                        }
                      />
                      <span>{isAr ? 'موافقة على التصوير الطبي (تجريبي)' : 'Photo consent recorded (demo)'}</span>
                    </label>
                    <input
                      placeholder="Topical Regimen"
                      value={draft.specialtyData?.topicalRegimen ?? ''}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, specialtyData: { ...d.specialtyData, topicalRegimen: e.target.value } }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                )}
              </div>

              <label className="block">
                <span className="mb-1 block font-semibold">{isAr ? 'ملاحظات سريرية' : 'Clinical Notes'}</span>
                <textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-5 py-2 font-bold text-white hover:bg-teal-700"
                >
                  {isAr ? 'حفظ السجل' : 'Save Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
