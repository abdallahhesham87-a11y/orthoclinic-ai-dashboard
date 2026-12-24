import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CalendarClock,
  FileText,
  MessageCircle,
  Pill,
  Plus,
  QrCode,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { CreateCaseInput, CreateCaseResponse, SheetRow } from '../lib/api';
import { clean } from '../utils/formatters';
import { canDocumentClinical, canPrescribe } from '../utils/permissions';
import { isExplicitRedFlagRow, isExplicitSoapRedFlagStatus } from '../utils/privacy';
import { normalizePatientId } from '../utils/localPatientSafety';
import { buildUnifiedPatientRegistry, type UnifiedPatientEntry } from '../utils/patientRegistry';
import { AddCasePanel } from './AddCasePanel';
import { Panel } from './ClinicUI';
import { LocalPatientsPanel } from './LocalPatientsPanel';
import { QrCodeModal } from './QrCodeModal';
import { ReferralsPanel } from './ReferralsPanel';
import { ReportCameraPanel } from './ReportCameraPanel';
import { VitalsLabsTab } from './VitalsLabsTab';
import { WhatsAppDraftModal } from './WhatsAppDraftModal';

interface PatientsViewProps {
  patients: SheetRow[];
  doctors: SheetRow[];
  reports: SheetRow[];
  casesWarning?: string;
  initialPatientId?: string;
  initialLocalPatientId?: string;
  initialRegistryTab?: 'local' | 'sheets';
  apiUnavailable?: boolean;
  onOpenReport: (reportId: string) => void;
  onGoToScheduling: () => void;
  onGoToFollowups: () => void;
  onOpenPrescriptions?: () => void;
  onCaseCreated?: (created: CreateCaseResponse, input?: CreateCaseInput) => Promise<void> | void;
}

type UnifiedPatient = UnifiedPatientEntry;

const isRedFlagRow = isExplicitRedFlagRow;

function isSoapRedFlag(statusRaw: unknown): boolean {
  const s = String(statusRaw ?? '').trim().toLowerCase();
  if (s.startsWith('no red flag')) return false;
  return isExplicitSoapRedFlagStatus(statusRaw);
}

export function PatientsView({
  patients,
  doctors,
  reports,
  casesWarning,
  initialPatientId,
  initialLocalPatientId,
  initialRegistryTab,
  apiUnavailable = false,
  onOpenReport,
  onGoToScheduling,
  onGoToFollowups,
  onOpenPrescriptions,
  onCaseCreated,
}: PatientsViewProps) {
  const { isAr, t } = useLanguage();
  const { localPatients, queuePatientForRx, profile, activeRole } = useClinic();
  const canRx = canPrescribe(activeRole);
  const canClinical = canDocumentClinical(activeRole);
  const [registryTab, setRegistryTab] = useState<'local' | 'sheets'>(() => {
    if (initialRegistryTab) return initialRegistryTab;
    if (initialLocalPatientId) return 'local';
    if (apiUnavailable && patients.length === 0) return 'local';
    return initialPatientId || patients.length > 0 ? 'sheets' : 'local';
  });
  const {
    appointments,
    followUps,
    medications,
    patientOverrides,
    savePatientOverride,
    addMedication,
    deleteMedication,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<'all' | 'red' | 'standard'>('all');
  const [sortBy, setSortBy] = useState<'id' | 'date' | 'diagnosis'>('id');
  const [selectedId, setSelectedId] = useState<string>(initialPatientId || '');
  useEffect(() => {
    if (initialRegistryTab) setRegistryTab(initialRegistryTab);
  }, [initialRegistryTab]);
  useEffect(() => {
    if (initialLocalPatientId) {
      setRegistryTab('local');
    }
  }, [initialLocalPatientId]);
  useEffect(() => {
    if (initialPatientId) {
      setSelectedId(initialPatientId);
      setRegistryTab('sheets');
      setEditing(false);
    }
  }, [initialPatientId]);
  const [detailTab, setDetailTab] = useState<'profile' | 'vitals' | 'timeline' | 'medications' | 'records'>('profile');
  const [qrOpen, setQrOpen] = useState(false);
  const [waOpen, setWaOpen] = useState(false);

  // Medication schedule documentation form (no autonomous dosing!)
  const [medName, setMedName] = useState('');
  const [medSchedule, setMedSchedule] = useState('');
  const [medPurpose, setMedPurpose] = useState('');
  const [medDuration, setMedDuration] = useState('');

  // Editable browser-local patient profile fields
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState({
    contactPhone: '',
    allergies: '',
    medicalHistory: '',
    previousComplaints: '',
    investigationsNote: '',
    clinicalNotes: '',
  });

  const registry = useMemo(
    () => buildUnifiedPatientRegistry(patients, doctors, reports),
    [patients, doctors, reports]
  );
  const { unified, counts: registryCounts, duplicates: duplicateSummary } = registry;
  const duplicates = duplicateSummary.all;
  // Keeps explicit compatibility note: Doctor Form rows map "Primary working diagnosis" via patientRegistry.ts

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return unified
      .filter((p) => {
        if (riskFilter === 'red' && !p.redFlag) return false;
        if (riskFilter === 'standard' && p.redFlag) return false;
        if (!q) return true;
        return (
          p.id.toLowerCase().includes(q) ||
          p.diagnosis.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q) ||
          p.redFlagDetails.toLowerCase().includes(q) ||
          p.sources.some((s) => s.toLowerCase().includes(q)) ||
          p.duplicateReasons.some((d) => d.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'diagnosis') return a.diagnosis.localeCompare(b.diagnosis);
        if (sortBy === 'date') return b.visitDate.localeCompare(a.visitDate);
        return a.id.localeCompare(b.id);
      });
  }, [unified, query, riskFilter, sortBy]);

  const selectedNorm = normalizePatientId(selectedId);
  const selected =
    (selectedNorm ? unified.find((p) => p.normalizedId === selectedNorm) : undefined) ||
    filtered[0] ||
    unified[0] ||
    null;

  const selectedOverride = selected ? patientOverrides[selected.id] ?? {} : {};
  const selectedAppts = selected ? appointments.filter((a) => a.caseId === selected.id) : [];
  const selectedFollowUps = selected ? followUps.filter((f) => f.caseId === selected.id) : [];
  const selectedMeds = selected ? medications.filter((m) => m.caseId === selected.id) : [];

  const startEditing = () => {
    if (!selected) return;
    setEditDraft({
      contactPhone: selectedOverride.contactPhone || '',
      allergies: selectedOverride.allergies || '',
      medicalHistory: selectedOverride.medicalHistory || '',
      previousComplaints: selectedOverride.previousComplaints || '',
      investigationsNote: selectedOverride.investigationsNote || '',
      clinicalNotes: selectedOverride.clinicalNotes || '',
    });
    setEditing(true);
  };

  const handleSaveEdit = () => {
    if (!selected) return;
    savePatientOverride(selected.id, editDraft);
    setEditing(false);
  };

  const handleAddMed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !medName.trim() || !medSchedule.trim()) return;
    addMedication({
      caseId: selected.id,
      name: medName.trim(),
      clinicianEnteredSchedule: medSchedule.trim(),
      purposeNote: medPurpose.trim(),
      durationNote: medDuration.trim(),
      doctorVerified: false,
    });
    setMedName('');
    setMedSchedule('');
    setMedPurpose('');
    setMedDuration('');
  };

  const qrUrl = selected
    ? `${window.location.origin}${window.location.pathname}?view=patients&case=${encodeURIComponent(selected.id)}`
    : '';

  return (
    <div className="space-y-5">
      {/* Switcher between Local Bilingual Clinic Patients & Google Sheets Registry */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#0d1829]">
        <button
          type="button"
          onClick={() => setRegistryTab('local')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            registryTab === 'local'
              ? 'bg-teal-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          {isAr
            ? `سجل المرضى المحلي (${localPatients.length})`
            : `Local Bilingual Patients (${localPatients.length})`}
        </button>
        <button
          type="button"
          onClick={() => setRegistryTab('sheets')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            registryTab === 'sheets'
              ? 'bg-teal-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          {isAr
            ? `سجل Google Sheets (${unified.length})`
            : `Google Sheets Registry (${unified.length})`}
        </button>
      </div>

      {registryTab === 'local' ? (
        <LocalPatientsPanel initialSelectedId={initialLocalPatientId} onOpenPrescriptions={onOpenPrescriptions} />
      ) : (
        <>
      {apiUnavailable && (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {isAr
              ? 'تعذّر الاتصال بخادم Google Sheets حاليًا. سجل المرضى المحلي يبقى متاحًا بالكامل للعمل دون اتصال.'
              : 'Google Sheets API is currently unavailable. Local Bilingual Patients remain fully accessible offline.'}
          </span>
        </div>
      )}

      {!apiUnavailable && onCaseCreated && (
        <AddCasePanel
          onCaseCreated={async (created, input) => {
            setQuery('');
            setRiskFilter('all');
            setSelectedId(created.caseId);
            setRegistryTab('sheets');
            setDetailTab('profile');
            await onCaseCreated(created, input);
          }}
        />
      )}

      {casesWarning && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-5 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{casesWarning}</span>
        </div>
      )}

      {(duplicates.length > 0 || duplicateSummary.casingConflicts.length > 0) && (
        <div
          role="alert"
          className="space-y-1.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs leading-5 text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {isAr
                ? `تم اكتشاف سجلات مكررة عبر المصادر (${duplicates.length + duplicateSummary.casingConflicts.length})`
                : `Duplicate / conflicting IDs detected across sources (${duplicates.length + duplicateSummary.casingConflicts.length})`}
            </span>
          </div>
          <ul className="list-disc space-y-1 ps-5 text-[11px]">
            {duplicates.map((dup) => (
              <li key={`${dup.source}-${dup.normalizedId}`}>
                <button
                  type="button"
                  onClick={() => setSelectedId(dup.displayId)}
                  className="font-mono font-bold underline decoration-rose-400 underline-offset-2 hover:text-rose-700 dark:hover:text-rose-100"
                >
                  {dup.displayId}
                </button>{' '}
                <span>
                  — {dup.source}: {dup.count} rows
                  {dup.rowNumbers.length > 0 ? ` (rows ${dup.rowNumbers.join(', ')})` : ''}
                  {dup.reportIds.length > 0 ? ` · ${dup.reportIds.join(', ')}` : ''}
                  {dup.hasCasingMismatch ? ` · ID casing mismatch (${dup.rawIds.join(' / ')})` : ''}
                </span>
              </li>
            ))}
            {duplicateSummary.casingConflicts.map((c) => (
              <li key={`casing-${c.normalizedId}`}>
                <span className="font-mono font-bold">{c.rawIds.join(' / ')}</span> — cross-source casing/whitespace mismatch
              </li>
            ))}
          </ul>
          <p className="text-[11px] opacity-85">
            {isAr
              ? 'لا يتم حذف أي صف مكرر تلقائيًا؛ جميع الصفوف المرتبطة ظاهرة في تبويب السجلات.'
              : 'No duplicate rows are silently discarded — all linked source rows remain visible inside each patient record.'}
          </p>
        </div>
      )}

      {/* Transparent source breakdown */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-[#0d1829] dark:text-slate-300">
        <span className="font-bold text-slate-900 dark:text-white">
          {isAr ? `إجمالي المعرّفات الفريدة: ${registryCounts.totalUnique}` : `Unique IDs: ${registryCounts.totalUnique}`}
        </span>
        <span>
          {isAr ? `قاعدة الحالات: ${registryCounts.casesRows}` : `Cases DB: ${registryCounts.casesRows} rows (${registryCounts.casesUnique} unique)`}
        </span>
        <span>
          {isAr ? `نموذج الطبيب: ${registryCounts.doctorsRows}` : `Doctor Form: ${registryCounts.doctorsRows} rows (${registryCounts.doctorsUnique} unique)`}
        </span>
        <span>
          {isAr
            ? `تقارير SOAP: ${registryCounts.reportsRows} (${registryCounts.reportsUniqueCases} حالات)`
            : `SOAP Reports: ${registryCounts.reportsRows} rows (${registryCounts.reportsUniqueCases} cases)`}
        </span>
        {registryCounts.overlapCount === 0 && (registryCounts.casesRows > 0 && registryCounts.doctorsRows > 0) && (
          <span className="font-medium text-amber-700 dark:text-amber-300">
            {isAr ? 'لا توجد معرّفات مشتركة بين قاعدة الحالات ونموذج الطبيب' : '0 overlapping IDs between Cases DB & Doctor Form'}
          </span>
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Patient list sidebar */}
        <Panel
          title={isAr ? 'سجل المرضى الاصطناعي' : 'Synthetic patient registry'}
          sub={`${filtered.length} / ${unified.length}`}
        >
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isAr ? 'بحث بالمعرّف أو التشخيص…' : 'Search ID, diagnosis, region…'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-8 pe-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value as 'all' | 'red' | 'standard')}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="all">{isAr ? 'كل الحالات' : 'All risk levels'}</option>
                <option value="red">{isAr ? 'علامات حمراء فقط' : 'Red flags only'}</option>
                <option value="standard">{isAr ? 'بدون علامات حمراء' : 'No red flag'}</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'id' | 'date' | 'diagnosis')}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="id">{isAr ? 'ترتيب بالمعرّف' : 'Sort by ID'}</option>
                <option value="date">{isAr ? 'الأحدث أولاً' : 'Newest date'}</option>
                <option value="diagnosis">{isAr ? 'بالتشخيص' : 'By diagnosis'}</option>
              </select>
            </div>

            <div className="max-h-[540px] space-y-2 overflow-y-auto pe-1">
              {filtered.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">{t.common.noRecords}</p>
              ) : (
                filtered.map((p) => {
                  const active = selected?.normalizedId === p.normalizedId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(p.id);
                        setEditing(false);
                      }}
                      className={`w-full rounded-xl border p-3 text-start transition ${
                        active
                          ? 'border-teal-500 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/30'
                          : 'border-slate-200 hover:border-teal-300 dark:border-slate-800 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {p.id}
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            p.redFlag
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {p.redFlag ? (isAr ? 'علامة حمراء' : 'Red flag') : p.source}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs text-slate-700 dark:text-slate-300">
                        {p.diagnosis}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{p.region}</span>
                        <span>·</span>
                        <span>{p.age !== '—' ? `${p.age}y` : '—'}</span>
                        {p.linkedReports.length > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-teal-700 dark:text-teal-400">
                              {p.linkedReports.length} SOAP
                            </span>
                          </>
                        )}
                        {p.hasDuplicateRecord && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-amber-700 dark:text-amber-300">
                              {isAr ? 'مكرر' : 'Dup'}
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </Panel>

        {/* Patient detail workspace */}
        {selected ? (
          <div className="min-w-0 space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1829]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                    <span>{isAr ? 'سجل تعليمي اصطناعي' : 'SYNTHETIC EDUCATIONAL RECORD'}</span>
                    <span>·</span>
                    <span>{selected.source}</span>
                  </div>
                  <h3 className="mt-1 flex flex-wrap items-center gap-2.5 text-xl font-bold text-slate-900 dark:text-white">
                    <span className="font-mono">{selected.id}</span>
                    {selected.redFlag && (
                      <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                        · {isAr ? 'حالة علامة حمراء' : 'Red flag flagged'}
                      </span>
                    )}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {selected.diagnosis}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onOpenPrescriptions && canRx && (
                    <button
                      type="button"
                      onClick={() => {
                        queuePatientForRx({
                          patientId: selected.id,
                          patientNameEn: selected.id,
                          patientAge: selected.age !== '—' ? selected.age : '',
                          patientSex: selected.sex !== '—' ? selected.sex : '',
                          allergies: selectedOverride.allergies || '',
                          diagnosis: selected.diagnosis,
                        });
                        onOpenPrescriptions();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
                    >
                      <Pill className="h-3.5 w-3.5" />
                      {isAr ? 'روشتة' : 'Write Rx'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setWaOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    {isAr ? 'مسودة واتساب' : 'WhatsApp Draft'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    {isAr ? 'رمز QR' : 'QR pass'}
                  </button>
                  <button
                    type="button"
                    onClick={onGoToScheduling}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    {isAr ? 'جدولة موعد' : 'Schedule'}
                  </button>
                </div>
              </div>

              {/* Horizontal sub-tabs */}
              <div className="mt-5 flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
                {(
                  [
                    ['profile', isAr ? 'الملف الطبي' : 'Profile'],
                    ...(canClinical ? [['vitals', isAr ? 'العلامات الحيوية والتحاليل' : 'Vitals & Blood Work'] as const] : []),
                    ['timeline', isAr ? 'الجدول الزمني' : 'Timeline'],
                    ...(canClinical ? [['medications', isAr ? 'جدول الأدوية' : 'Medication Schedule'] as const] : []),
                    ['records', isAr ? 'التقارير والمواعيد' : 'Linked Records'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDetailTab(id)}
                    className={`border-b-2 px-3.5 py-2 text-xs font-semibold transition ${
                      detailTab === id
                        ? 'border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab content */}
              <div className="mt-5">
                {(detailTab === 'profile' || (!canClinical && (detailTab === 'vitals' || detailTab === 'medications'))) && (
                  <div className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                        <div className="text-[11px] text-slate-500">{isAr ? 'المنطقة التشريحية' : 'Anatomical region'}</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{selected.region}</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                        <div className="text-[11px] text-slate-500">{isAr ? 'العمر / الجنس' : 'Age / Sex'}</div>
                        <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                          {selected.age} · {selected.sex}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                        <div className="text-[11px] text-slate-500">{isAr ? 'تاريخ الزيارة' : 'Visit date'}</div>
                        <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                          {selected.visitDate}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                        <div className="text-[11px] text-slate-500">{isAr ? 'التقارير المرتبطة' : 'SOAP reports'}</div>
                        <div className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                          {selected.linkedReports.length}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-4 text-xs leading-6 ${
                        selected.redFlag
                          ? 'border-rose-200 bg-rose-50/60 text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/25 dark:text-rose-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300'
                      }`}
                    >
                      <div className="font-semibold">
                        {isAr ? 'تفاصيل العلامات الحمراء والإجراء المقترح' : 'Red-flag status & recommended action'}
                      </div>
                      <p className="mt-1">{selected.redFlagDetails}</p>
                      <p className="mt-1 opacity-80">{selected.action}</p>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                            {isAr ? 'معلومات سريرية إضافية (محلية للتجربة)' : 'Extended clinical profile (browser-local overlay)'}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t.common.localDemoLabel}
                          </p>
                        </div>
                        {!editing && canClinical && (
                          <button
                            type="button"
                            onClick={startEditing}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-600 dark:text-slate-200"
                          >
                            {t.common.edit}
                          </button>
                        )}
                      </div>

                      {editing ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {(
                            [
                              ['contactPhone', isAr ? 'هاتف التواصل (تجريبي)' : 'Contact phone (synthetic)'],
                              ['allergies', isAr ? 'الحساسيات' : 'Allergies'],
                              ['medicalHistory', isAr ? 'التاريخ الطبي' : 'Medical history'],
                              ['previousComplaints', isAr ? 'الشكاوى العظمية السابقة' : 'Previous orthopedic complaints'],
                              ['investigationsNote', isAr ? 'الفحوصات والأشعة' : 'Relevant investigations'],
                              ['clinicalNotes', isAr ? 'ملاحظات الطبيب' : 'Clinician notes'],
                            ] as const
                          ).map(([key, label]) => (
                            <label key={key} className="block">
                              <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                {label}
                              </span>
                              <textarea
                                rows={2}
                                value={editDraft[key]}
                                onChange={(e) =>
                                  setEditDraft((prev) => ({ ...prev, [key]: e.target.value }))
                                }
                                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                              />
                            </label>
                          ))}
                          <div className="flex gap-2 sm:col-span-2">
                            <button
                              type="button"
                              onClick={handleSaveEdit}
                              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                            >
                              {t.common.save}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditing(false)}
                              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
                            >
                              {t.common.cancel}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid gap-3 text-xs sm:grid-cols-2">
                          <div>
                            <span className="text-slate-400">{isAr ? 'الهاتف:' : 'Contact:'}</span>{' '}
                            <span className="text-slate-800 dark:text-slate-200">
                              {selectedOverride.contactPhone || '—'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">{isAr ? 'الحساسيات:' : 'Allergies:'}</span>{' '}
                            <span className="text-slate-800 dark:text-slate-200">
                              {selectedOverride.allergies || 'Not documented'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">{isAr ? 'التاريخ الطبي:' : 'Medical history:'}</span>{' '}
                            <span className="text-slate-800 dark:text-slate-200">
                              {selectedOverride.medicalHistory || 'Not documented'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400">{isAr ? 'شكاوى سابقة:' : 'Previous complaints:'}</span>{' '}
                            <span className="text-slate-800 dark:text-slate-200">
                              {selectedOverride.previousComplaints || 'Not documented'}
                            </span>
                          </div>
                          <div className="sm:col-span-2">
                            <span className="text-slate-400">{isAr ? 'الفحوصات:' : 'Investigations:'}</span>{' '}
                            <span className="text-slate-800 dark:text-slate-200">
                              {selectedOverride.investigationsNote || 'Not documented'}
                            </span>
                          </div>
                          <div className="sm:col-span-2">
                            <span className="text-slate-400">{isAr ? 'ملاحظات:' : 'Notes:'}</span>{' '}
                            <span className="text-slate-800 dark:text-slate-200">
                              {selectedOverride.clinicalNotes || '—'}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {detailTab === 'vitals' && canClinical && (
                  <VitalsLabsTab patientId={selected.id} patientLabel={selected.id} />
                )}

                {detailTab === 'timeline' && (
                  <div className="space-y-3">
                    {[
                      {
                        date: selected.visitDate,
                        title: isAr ? 'تسجيل الحالة الأساسية' : 'Baseline case record',
                        detail: selected.complaint,
                      },
                      ...selected.linkedDoctorRows.map((d) => ({
                        date: clean(d['Encounter date'] || d.Encounter_Date || d.Assessment_Date || d.Timestamp, '—'),
                        title: isAr ? 'نموذج تقييم الطبيب' : 'Doctor_Responses submission',
                        detail: clean(
                          d['Primary working diagnosis'] || d.Working_Diagnosis || d.Diagnosis,
                          'Doctor assessment logged'
                        ),
                      })),
                      ...selected.linkedReports.map((r) => ({
                        date: clean(r.Generated_At, '—'),
                        title: `${isAr ? 'تقرير SOAP' : 'SOAP Report'} · ${clean(r.Report_ID)}`,
                        detail: clean(r.Review_Status, 'Pending doctor review'),
                      })),
                      ...selectedAppts.map((a) => ({
                        date: `${a.date} ${a.time}`,
                        title: `${isAr ? 'موعد' : 'Appointment'} · ${a.status}`,
                        detail: `${a.reason} — ${a.doctor}`,
                      })),
                      ...selectedFollowUps.map((f) => ({
                        date: f.dueDate,
                        title: `${isAr ? 'متابعة' : 'Follow-up'} · ${f.status}`,
                        detail: f.reason,
                      })),
                    ].map((ev, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                      >
                        <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white">{ev.title}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">{ev.date}</div>
                          <p className="mt-1 text-slate-600 dark:text-slate-300">{ev.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {detailTab === 'medications' && canClinical && (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
                      {isAr
                        ? 'أداة توثيق يدوي فقط: تُدخل الجرعات والمواعيد بواسطة الطبيب المرخّص. لا يقوم النظام بوصف الأدوية أو حساب الجرعات تلقائيًا.'
                        : 'Documentation only: clinician-entered schedule reference. OrthoClinic AI never prescribes medications, selects doses, or alters treatment orders autonomously.'}
                    </div>

                    <form onSubmit={handleAddMed} className="grid gap-2.5 sm:grid-cols-2">
                      <input
                        value={medName}
                        onChange={(e) => setMedName(e.target.value)}
                        placeholder={isAr ? 'اسم الدواء (كما وثّقه الطبيب)' : 'Medication name (clinician-entered)'}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={medSchedule}
                        onChange={(e) => setMedSchedule(e.target.value)}
                        placeholder={isAr ? 'الجدول الزمني الموثّق (مثال: مرتين يوميًا)' : 'Clinician-approved schedule note'}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={medPurpose}
                        onChange={(e) => setMedPurpose(e.target.value)}
                        placeholder={isAr ? 'الغرض / ملاحظة التثقيف' : 'Purpose / patient education note'}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <div className="flex gap-2">
                        <input
                          value={medDuration}
                          onChange={(e) => setMedDuration(e.target.value)}
                          placeholder={isAr ? 'المدة' : 'Duration note'}
                          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {isAr ? 'إضافة' : 'Add'}
                        </button>
                      </div>
                    </form>

                    {selectedMeds.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">
                        {isAr ? 'لا توجد جداول أدوية موثّقة محليًا لهذه الحالة.' : 'No medication schedules documented for this synthetic case yet.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {selectedMeds.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                          >
                            <div className="flex items-start gap-2.5">
                              <Pill className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white">{m.name}</div>
                                <div className="text-slate-600 dark:text-slate-300">
                                  {m.clinicianEnteredSchedule}
                                  {m.durationNote ? ` · ${m.durationNote}` : ''}
                                </div>
                                {m.purposeNote && (
                                  <div className="mt-0.5 text-[11px] text-slate-500">{m.purposeNote}</div>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteMedication(m.id)}
                              aria-label="Remove entry"
                              className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {detailTab === 'records' && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <FileText className="h-3.5 w-3.5 text-teal-600" />
                        {isAr ? 'تقارير SOAP المرتبطة' : 'Linked SOAP Reports'} ({selected.linkedReports.length})
                      </h4>
                      {selected.linkedReports.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          {isAr ? 'لا توجد تقارير SOAP مرتبطة بهذه الحالة.' : 'No SOAP reports linked to this ID yet.'}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selected.linkedReports.map((r, rIdx) => (
                            <button
                              key={`${String(r.Report_ID ?? 'soap')}-${r._row ?? rIdx}`}
                              type="button"
                              onClick={() => onOpenReport(clean(r.Report_ID))}
                              className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-start text-xs transition hover:border-teal-500 dark:border-slate-800"
                            >
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {clean(r.Report_ID)}
                                  {typeof r._row === 'number' && (
                                    <span className="ms-1.5 text-[10px] font-normal text-slate-400">
                                      (Row {r._row})
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500">{clean(r.Review_Status)}</div>
                              </div>
                              <span className="font-semibold text-teal-700 dark:text-teal-400">
                                {isAr ? 'فتح ←' : 'Open →'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {selected.hasDuplicateRecord && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
                        <b>{isAr ? 'ملاحظة تكرار:' : 'Duplicate / conflict note:'}</b>{' '}
                        {selected.duplicateReasons.join(' · ')}
                      </div>
                    )}

                    {selected.linkedCaseRows.length > 1 && (
                      <div>
                        <h4 className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                          {isAr ? 'صفوف قاعدة الحالات المرتبطة' : 'Linked Cases DB Rows'} ({selected.linkedCaseRows.length})
                        </h4>
                        <div className="space-y-1.5">
                          {selected.linkedCaseRows.map((row, idx) => (
                            <div
                              key={`case-${row._row ?? idx}`}
                              className="rounded-xl border border-slate-200 p-2.5 text-[11px] dark:border-slate-800"
                            >
                              <span className="font-mono font-semibold">Row {row._row ?? idx + 1}</span>
                              {' · '}{clean(row['Visit Date'] || row.Visit_Date, '—')}
                              {' · '}{clean(row.Diagnosis || row.Primary_Diagnosis, 'Unspecified')}
                              {' · Red flag: '}{clean(row['Red Flag Status'] || row.Red_Flag_Status, '—')}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {selected.linkedDoctorRows.length > 0 && (
                      <div>
                        <h4 className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                          {isAr ? 'صفوف نموذج الطبيب المرتبطة' : 'Linked Doctor Form Rows'} ({selected.linkedDoctorRows.length})
                        </h4>
                        <div className="space-y-1.5">
                          {selected.linkedDoctorRows.map((row, idx) => (
                            <div
                              key={`doc-${row._row ?? idx}`}
                              className="rounded-xl border border-slate-200 p-2.5 text-[11px] dark:border-slate-800"
                            >
                              <span className="font-mono font-semibold">Row {row._row ?? idx + 1}</span>
                              {' · '}{clean(row['Encounter date'] || row.Encounter_Date || row.Timestamp, '—')}
                              {' · '}{clean(row['Primary working diagnosis'] || row.Working_Diagnosis || row.Diagnosis, 'See Doctor_Responses')}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <ReportCameraPanel
                      caseId={selected.id}
                      clinicianName={profile.physicianNameEn || undefined}
                    />

                    <ReferralsPanel
                      caseId={selected.id}
                      defaultSummary={selected.diagnosis || selected.complaint || ''}
                      clinicianName={profile.physicianNameEn || undefined}
                    />

                    <div className="grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={onGoToScheduling}
                        className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-start text-xs transition hover:border-teal-500 dark:border-slate-800"
                      >
                        <CalendarDays className="h-4 w-4 text-teal-600" />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {isAr ? 'المواعيد المحلية' : 'Appointments'} ({selectedAppts.length})
                          </div>
                          <div className="text-[11px] text-slate-500">{t.common.localDemoLabel}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={onGoToFollowups}
                        className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-start text-xs transition hover:border-teal-500 dark:border-slate-800"
                      >
                        <CalendarClock className="h-4 w-4 text-teal-600" />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {isAr ? 'المتابعات المحلية' : 'Follow-ups'} ({selectedFollowUps.length})
                          </div>
                          <div className="text-[11px] text-slate-500">{t.common.localDemoLabel}</div>
                        </div>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        ) : (
          <Panel title={isAr ? 'لا توجد حالة محددة' : 'No patient selected'}>
            <p className="text-sm text-slate-500">{t.common.noRecords}</p>
          </Panel>
        )}
      </div>

      <QrCodeModal
        open={qrOpen}
        title={selected ? `${isAr ? 'مرجع الحالة' : 'Synthetic Case'} ${selected.id}` : ''}
        referenceId={selected?.id || ''}
        value={qrUrl || selected?.id || 'ORTHOCLINIC-DEMO'}
        subtitle={isAr ? 'رابط مرجعي داخلي غير سري' : 'Internal non-confidential deep link'}
        onClose={() => setQrOpen(false)}
      />

      {selected && (
        <WhatsAppDraftModal
          open={waOpen}
          initialPhone={selectedOverride.contactPhone || ''}
          recipientLabel={`${selected.id} — ${selected.diagnosis}`}
          draftEn={`Hello,\n\nThis is ${profile.physicianNameEn || 'your physician'} from ${profile.clinicNameEn} following up regarding orthopedic case ${selected.id} (${selected.diagnosis}).\n\nPlease let us know how your symptoms are progressing and reply if you would like to confirm your next follow-up appointment.\n\nWarm regards,\n${profile.clinicNameEn}`}
          draftAr={`مرحبًا،\n\nمعكم ${profile.physicianNameAr || 'طبيبك'} من ${profile.clinicNameAr} بخصوص متابعة حالة العظام رقم ${selected.id} (${selected.diagnosis}).\n\nنرجو طمأنتنا على تحسّن الأعراض والرد في حال الرغبة في تأكيد موعد المتابعة القادم.\n\nمع خالص التحيات،\n${profile.clinicNameAr}`}
          onClose={() => setWaOpen(false)}
        />
      )}
        </>
      )}
    </div>
  );
}
