import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Edit3,
  FilePlus2,
  Moon,
  Pin,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import type { MedicationRecord } from '../types/clinic';
import { Panel } from './ClinicUI';

interface FavouritesViewProps {
  onOpenPrescriptions: () => void;
}

const EMPTY_MED: MedicationRecord = {
  id: '',
  conditionId: 'msk-pain',
  conditionName: 'Musculoskeletal pain',
  drugClass: '',
  tier: 'first-line',
  innName: '',
  genericName: '',
  arabicGenericName: '',
  egyptianTradeName: 'Not verified in Egyptian market',
  tradeNameVerified: false,
  activeIngredient: '',
  manufacturer: 'Not verified',
  dosageForms: ['Tablet'],
  strengths: [''],
  route: 'Oral',
  standardAdultDosing: '',
  frequency: '',
  duration: '',
  maxDailyDose: '',
  renalAdjustment: '',
  hepaticAdjustment: '',
  contraindications: '',
  interactions: '',
  adverseEffects: '',
  pregnancyBreastfeeding: '',
  monitoring: '',
  referenceSource: '',
  lastVerificationDate: new Date().toISOString().slice(0, 10),
  isFavourite: true,
  pinned: false,
  scope: 'private',
  useCount: 0,
  defaultInstructions: '',
  defaultInstructionsAr: '',
  ramadanTimingNote: '',
};

export function FavouritesView({ onOpenPrescriptions }: FavouritesViewProps) {
  const { isAr } = useLanguage();
  const {
    conditions,
    medications,
    templates,
    ramadanMode,
    addCondition,
    saveMedication,
    toggleFavourite,
    togglePinned,
    deleteMedication,
    deleteTemplate,
    queueMedicationForRx,
    queueTemplateForRx,
  } = useClinic();

  const [selectedConditionId, setSelectedConditionId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('All');
  const [formFilter, setFormFilter] = useState('All');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'fav' | 'private' | 'clinic'>('all');
  const [sortBy, setSortBy] = useState<'pinned' | 'useCount' | 'name'>('pinned');

  const [detailMed, setDetailMed] = useState<MedicationRecord | null>(null);
  const [editingMed, setEditingMed] = useState<MedicationRecord | null>(null);
  const [newCondOpen, setNewCondOpen] = useState(false);
  const [newCondName, setNewCondName] = useState('');
  const [newCondNameAr, setNewCondNameAr] = useState('');
  const [newCondNotes, setNewCondNotes] = useState('');
  const [toast, setToast] = useState('');

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  };

  const drugClasses = useMemo(
    () => ['All', ...Array.from(new Set(medications.map((m) => m.drugClass).filter(Boolean))).sort()],
    [medications]
  );

  const dosageForms = useMemo(
    () => ['All', ...Array.from(new Set(medications.flatMap((m) => m.dosageForms).filter(Boolean))).sort()],
    [medications]
  );

  const activeCondition = conditions.find((c) => c.id === selectedConditionId) ?? null;

  const filteredMeds = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = medications.filter((m) => {
      if (selectedConditionId !== 'all' && m.conditionId !== selectedConditionId) return false;
      if (classFilter !== 'All' && m.drugClass !== classFilter) return false;
      if (formFilter !== 'All' && !m.dosageForms.includes(formFilter)) return false;
      if (scopeFilter === 'fav' && !m.isFavourite) return false;
      if (scopeFilter === 'private' && m.scope !== 'private') return false;
      if (scopeFilter === 'clinic' && m.scope !== 'clinic') return false;
      if (!q) return true;
      return (
        m.innName.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.arabicGenericName.toLowerCase().includes(q) ||
        m.egyptianTradeName.toLowerCase().includes(q) ||
        m.drugClass.toLowerCase().includes(q) ||
        m.conditionName.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'pinned') {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (a.isFavourite !== b.isFavourite) return a.isFavourite ? -1 : 1;
        return b.useCount - a.useCount;
      }
      if (sortBy === 'useCount') return b.useCount - a.useCount;
      return a.innName.localeCompare(b.innName);
    });
  }, [medications, selectedConditionId, classFilter, formFilter, scopeFilter, search, sortBy]);

  const matchingTemplates = useMemo(
    () =>
      selectedConditionId === 'all'
        ? templates
        : templates.filter((t) => t.conditionId === selectedConditionId),
    [templates, selectedConditionId]
  );

  const handleSendToRx = (med: MedicationRecord) => {
    queueMedicationForRx(med);
    flash(isAr ? `تمت إضافة ${med.genericName} إلى مسودة الروشتة` : `Added ${med.genericName} to prescription draft`);
  };

  const handleCreateCondition = () => {
    if (!newCondName.trim()) return;
    const created = addCondition({
      name: newCondName.trim(),
      nameAr: newCondNameAr.trim() || newCondName.trim(),
      specialty: 'general',
      considerations: newCondNotes.trim() || 'Clinician-curated custom condition.',
      warnings: 'Review allergies, renal/hepatic status, and contraindications before prescribing.',
    });
    setSelectedConditionId(created.id);
    setNewCondName('');
    setNewCondNameAr('');
    setNewCondNotes('');
    setNewCondOpen(false);
    flash(isAr ? 'تمت إضافة الحالة بنجاح' : 'Custom condition created');
  };

  const handleSaveMed = () => {
    if (!editingMed || !editingMed.innName.trim()) return;
    const cond = conditions.find((c) => c.id === editingMed.conditionId);
    const cleaned: MedicationRecord = {
      ...editingMed,
      id: editingMed.id || `med-${Date.now().toString(36)}`,
      genericName: editingMed.genericName.trim() || editingMed.innName.trim(),
      activeIngredient: editingMed.activeIngredient.trim() || editingMed.innName.trim(),
      conditionName: cond?.name ?? editingMed.conditionName,
      egyptianTradeName:
        editingMed.egyptianTradeName.trim() || 'Not verified in Egyptian market',
      manufacturer: editingMed.manufacturer.trim() || 'Not verified',
      dosageForms: editingMed.dosageForms.map((s) => s.trim()).filter(Boolean),
      strengths: editingMed.strengths.map((s) => s.trim()).filter(Boolean),
    };
    saveMedication(cleaned);
    setEditingMed(null);
    flash(isAr ? 'تم حفظ الدواء' : 'Medication saved');
  };

  return (
    <div className="space-y-5">
      {/* Safety Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-100">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            {isAr
              ? 'مكتبة مرجعية بالأسماء العلمية (INN) فقط — لا يتم اختلاق أي أسماء تجارية أو شركات مصنّعة مصرية. الأسماء غير الموثّقة تُعرض كـ «غير موثّق في السوق المصري». كل خيار يتطلب اختيار الطبيب ومراجعته.'
              : 'INN generic reference library — Egyptian trade names & manufacturers are never fabricated. Unverified entries read "Not verified in Egyptian market". No item is ever auto-prescribed without physician selection and verification.'}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenPrescriptions}
          className="shrink-0 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
        >
          {isAr ? 'فتح محرر الروشتات' : 'Open Prescription Editor'}
        </button>
      </div>

      {toast && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-900 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200">
          {toast}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Condition Sidebar */}
        <div className="lg:col-span-3">
          <Panel
            title={isAr ? 'الحالات والشكاوى' : 'Ailment Categories'}
            sub={`${conditions.length} ${isAr ? 'فئة' : 'categories'}`}
            action={
              <button
                type="button"
                onClick={() => setNewCondOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-teal-700 dark:bg-teal-700"
              >
                <Plus className="h-3 w-3" />
                {isAr ? 'جديد' : 'New'}
              </button>
            }
          >
            {newCondOpen && (
              <div className="mb-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900">
                <input
                  value={newCondName}
                  onChange={(e) => setNewCondName(e.target.value)}
                  placeholder="Condition name (EN)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  value={newCondNameAr}
                  onChange={(e) => setNewCondNameAr(e.target.value)}
                  placeholder="اسم الحالة (عربي)"
                  dir="rtl"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <textarea
                  rows={2}
                  value={newCondNotes}
                  onChange={(e) => setNewCondNotes(e.target.value)}
                  placeholder="Prescribing considerations…"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNewCondOpen(false)}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateCondition}
                    className="rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                  >
                    {isAr ? 'حفظ' : 'Save'}
                  </button>
                </div>
              </div>
            )}

            <div className="max-h-[540px] space-y-1 overflow-y-auto pe-1">
              <button
                type="button"
                onClick={() => setSelectedConditionId('all')}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-start text-xs font-semibold transition ${
                  selectedConditionId === 'all'
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span>{isAr ? 'جميع الحالات' : 'All conditions'}</span>
                <span className="tabular-nums opacity-80">{medications.length}</span>
              </button>
              {conditions.map((c) => {
                const count = medications.filter((m) => m.conditionId === c.id).length;
                const active = selectedConditionId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedConditionId(c.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-xs transition ${
                      active
                        ? 'bg-teal-600 font-semibold text-white'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate">{isAr ? c.nameAr : c.name}</span>
                    <span className="shrink-0 text-[10.5px] tabular-nums opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </Panel>
        </div>

        {/* Right Main Library */}
        <div className="space-y-4 lg:col-span-9">
          {activeCondition && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1829]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {activeCondition.name} ·{' '}
                    <span className="font-normal text-teal-700 dark:text-teal-400">
                      {activeCondition.nameAr}
                    </span>
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                    <b>{isAr ? 'اعتبارات الوصف:' : 'Considerations:'}</b> {activeCondition.considerations}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-amber-800 dark:text-amber-300">
                    <b>{isAr ? 'تحذيرات:' : 'Warnings:'}</b> {activeCondition.warnings}
                  </p>
                </div>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {activeCondition.specialty}
                </span>
              </div>
            </div>
          )}

          {/* Saved Templates */}
          {matchingTemplates.length > 0 && (
            <Panel
              title={isAr ? 'القوالب الشخصية المحفوظة' : 'Saved Favourite Templates'}
              sub={`${matchingTemplates.length} ${isAr ? 'قالب' : 'template(s)'}`}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                {matchingTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-teal-200/80 bg-teal-50/40 p-3 dark:border-teal-900/60 dark:bg-teal-950/20"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{tpl.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {tpl.items.length} item(s) · {tpl.scope === 'clinic' ? 'Clinic-wide' : 'Private'}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          queueTemplateForRx(tpl);
                          onOpenPrescriptions();
                        }}
                        className="rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                      >
                        {isAr ? 'تطبيق' : 'Apply to Rx'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTemplate(tpl.id)}
                        aria-label="Delete template"
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <Panel
            title={isAr ? 'الأدوية المرجعية والمفضلة' : 'Medications & Personal Favourites'}
            sub={`${filteredMeds.length} / ${medications.length} ${isAr ? 'دواء' : 'records'}`}
            action={
              <button
                type="button"
                onClick={() =>
                  setEditingMed({
                    ...EMPTY_MED,
                    conditionId: selectedConditionId === 'all' ? conditions[0]?.id ?? 'msk-pain' : selectedConditionId,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
              >
                <Plus className="h-3.5 w-3.5" />
                {isAr ? 'إضافة دواء' : 'Add medication'}
              </button>
            }
          >
            {/* Filter Controls */}
            <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isAr ? 'بحث بالاسم العلمي أو العربي أو الفئة…' : 'Search INN, Arabic name, trade name, class…'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-8 pe-3 py-2 text-xs outline-none focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="Filter by drug class"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              >
                {drugClasses.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? (isAr ? 'كل الفئات الدوائية' : 'All drug classes') : c}
                  </option>
                ))}
              </select>
              <select
                value={formFilter}
                onChange={(e) => setFormFilter(e.target.value)}
                aria-label="Filter by dosage form"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              >
                {dosageForms.map((f) => (
                  <option key={f} value={f}>
                    {f === 'All' ? (isAr ? 'كل الأشكال' : 'All forms') : f}
                  </option>
                ))}
              </select>
              <select
                value={`${scopeFilter}:${sortBy}`}
                onChange={(e) => {
                  const [sc, so] = e.target.value.split(':');
                  setScopeFilter(sc as 'all' | 'fav' | 'private' | 'clinic');
                  setSortBy(so as 'pinned' | 'useCount' | 'name');
                }}
                aria-label="Scope and sort"
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="all:pinned">{isAr ? 'الكل (المثبت أولاً)' : 'All · Pinned first'}</option>
                <option value="fav:pinned">{isAr ? 'المفضلة فقط' : 'Favourites only'}</option>
                <option value="clinic:useCount">{isAr ? 'مشترك للعيادة · الأكثر' : 'Clinic-wide · Most used'}</option>
                <option value="private:useCount">{isAr ? 'خاص · الأكثر' : 'Private · Most used'}</option>
                <option value="all:name">{isAr ? 'ترتيب أبجدي' : 'All · A–Z'}</option>
              </select>
            </div>

            {filteredMeds.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                {isAr ? 'لا توجد أدوية مطابقة.' : 'No matching medications found.'}
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {filteredMeds.map((med) => (
                  <article
                    key={med.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      med.pinned
                        ? 'border-teal-300 bg-teal-50/20 dark:border-teal-800 dark:bg-teal-950/15'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1627]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {med.innName}
                            </h4>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                                med.tier === 'first-line'
                                  ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {med.tier}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-teal-700 dark:text-teal-400" dir="rtl">
                            {med.arabicGenericName}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => togglePinned(med.id)}
                            title={isAr ? 'تثبيت' : 'Pin'}
                            className={`rounded-lg p-1.5 transition ${
                              med.pinned
                                ? 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300'
                                : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFavourite(med.id)}
                            title={isAr ? 'مفضلة' : 'Favourite'}
                            className={`rounded-lg p-1.5 transition ${
                              med.isFavourite
                                ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Star className={`h-3.5 w-3.5 ${med.isFavourite ? 'fill-amber-400' : ''}`} />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2.5 space-y-1 text-[11px] leading-5 text-slate-600 dark:text-slate-300">
                        <div>
                          <b>{isAr ? 'الفئة:' : 'Class:'}</b> {med.drugClass} · <b>{isAr ? 'المسار:' : 'Route:'}</b> {med.route}
                        </div>
                        <div>
                          <b>{isAr ? 'الاسم التجاري المصري:' : 'Egyptian trade name:'}</b>{' '}
                          <span
                            className={
                              med.tradeNameVerified
                                ? 'font-semibold text-teal-700 dark:text-teal-300'
                                : 'italic text-amber-700 dark:text-amber-300'
                            }
                          >
                            {med.egyptianTradeName}
                          </span>
                        </div>
                        <div>
                          <b>{isAr ? 'الأشكال / التركيزات:' : 'Forms / Strengths:'}</b>{' '}
                          {med.dosageForms.join(', ')} · {med.strengths.join(', ')}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          <b>{isAr ? 'تحذيرات:' : 'Key caution:'}</b> {med.contraindications}
                        </div>
                        {ramadanMode && med.ramadanTimingNote && (
                          <div className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-[10.5px] text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
                            <Moon className="mt-0.5 h-3 w-3 shrink-0" />
                            <span>{med.ramadanTimingNote}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {med.scope === 'clinic' ? 'Clinic-wide' : 'Private'} · Used {med.useCount}×
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailMed(med)}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[10.5px] font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
                        >
                          {isAr ? '22 حقل' : 'Full monograph'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMed(med)}
                          aria-label="Edit medication"
                          className="rounded-lg border border-slate-200 p-1 text-slate-600 hover:border-teal-500 dark:border-slate-700 dark:text-slate-300"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendToRx(med)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[10.5px] font-semibold text-white transition hover:bg-teal-700 dark:bg-teal-700"
                        >
                          <FilePlus2 className="h-3 w-3" />
                          {isAr ? 'للروشتة' : '+ Rx'}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {/* Full 22-Field Monograph Modal */}
      {detailMed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setDetailMed(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d1829]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{detailMed.innName}</h3>
                <p className="text-xs text-teal-700 dark:text-teal-400">{detailMed.arabicGenericName}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailMed(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="grid gap-2 text-xs sm:grid-cols-2">
              {[
                ['1. International Generic Name (INN)', detailMed.innName],
                ['2. Medical Generic Name', detailMed.genericName],
                ['3. Arabic Generic Name (NOT brand)', detailMed.arabicGenericName],
                ['4. Egyptian Trade Name', detailMed.egyptianTradeName],
                ['5. Active Ingredient', detailMed.activeIngredient],
                ['6. Manufacturer', detailMed.manufacturer],
                ['7. Dosage Forms', detailMed.dosageForms.join(', ')],
                ['8. Strengths', detailMed.strengths.join(', ')],
                ['9. Route', detailMed.route],
                ['10. Standard Adult Dosing Ref', detailMed.standardAdultDosing],
                ['11. Frequency', detailMed.frequency],
                ['12. Duration', detailMed.duration],
                ['13. Max Daily Dose', detailMed.maxDailyDose],
                ['14. Renal Adjustment', detailMed.renalAdjustment],
                ['15. Hepatic Adjustment', detailMed.hepaticAdjustment],
                ['16. Contraindications', detailMed.contraindications],
                ['17. Important Interactions', detailMed.interactions],
                ['18. Common Adverse Effects', detailMed.adverseEffects],
                ['19. Pregnancy & Breastfeeding', detailMed.pregnancyBreastfeeding],
                ['20. Monitoring Requirements', detailMed.monitoring],
                ['21. Reference Source', detailMed.referenceSource],
                ['22. Last Verification Date', detailMed.lastVerificationDate],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900">
                  <dt className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-400">{k}</dt>
                  <dd className="mt-0.5 leading-5 text-slate-700 dark:text-slate-200">{v || '—'}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  saveMedication({
                    ...detailMed,
                    id: `med-${Date.now().toString(36)}`,
                    innName: `${detailMed.innName} (Copy)`,
                    scope: 'private',
                    useCount: 0,
                  });
                  setDetailMed(null);
                  flash('Duplicated as private medication');
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                <Copy className="h-3.5 w-3.5" /> Duplicate
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteMedication(detailMed.id);
                  setDetailMed(null);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSendToRx(detailMed);
                  setDetailMed(null);
                  onOpenPrescriptions();
                }}
                className="rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Send to Prescription
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Medication Modal */}
      {editingMed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingMed(null)}
        >
          <div
            className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d1829]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingMed.id ? 'Edit Medication Record' : 'Add Custom Medication'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMed(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <label className="space-y-1">
                <span className="font-semibold">Condition Category</span>
                <select
                  value={editingMed.conditionId}
                  onChange={(e) => setEditingMed({ ...editingMed, conditionId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                >
                  {conditions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">INN Generic Name *</span>
                <input
                  value={editingMed.innName}
                  onChange={(e) => setEditingMed({ ...editingMed, innName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Arabic Generic Name (Transliteration)</span>
                <input
                  dir="rtl"
                  value={editingMed.arabicGenericName}
                  onChange={(e) => setEditingMed({ ...editingMed, arabicGenericName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Drug Class</span>
                <input
                  value={editingMed.drugClass}
                  onChange={(e) => setEditingMed({ ...editingMed, drugClass: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Egyptian Trade Name (only if verified)</span>
                <input
                  value={editingMed.egyptianTradeName}
                  onChange={(e) => setEditingMed({ ...editingMed, egyptianTradeName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="flex items-center gap-2 pt-5">
                <input
                  type="checkbox"
                  checked={editingMed.tradeNameVerified}
                  onChange={(e) => setEditingMed({ ...editingMed, tradeNameVerified: e.target.checked })}
                  className="accent-teal-600"
                />
                <span>I verified this trade name in the Egyptian market</span>
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Dosage Forms (comma-separated)</span>
                <input
                  value={editingMed.dosageForms.join(', ')}
                  onChange={(e) =>
                    setEditingMed({ ...editingMed, dosageForms: e.target.value.split(',') })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Strengths (comma-separated)</span>
                <input
                  value={editingMed.strengths.join(', ')}
                  onChange={(e) =>
                    setEditingMed({ ...editingMed, strengths: e.target.value.split(',') })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Route</span>
                <input
                  value={editingMed.route}
                  onChange={(e) => setEditingMed({ ...editingMed, route: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Visibility Scope</span>
                <select
                  value={editingMed.scope}
                  onChange={(e) =>
                    setEditingMed({ ...editingMed, scope: e.target.value as 'private' | 'clinic' })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="private">Private favourite</option>
                  <option value="clinic">Clinic-wide favourite</option>
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">Contraindications / Safety Warnings</span>
                <textarea
                  rows={2}
                  value={editingMed.contraindications}
                  onChange={(e) => setEditingMed({ ...editingMed, contraindications: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">Default Instructions (EN)</span>
                <input
                  value={editingMed.defaultInstructions}
                  onChange={(e) => setEditingMed({ ...editingMed, defaultInstructions: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">Default Instructions (AR)</span>
                <input
                  dir="rtl"
                  value={editingMed.defaultInstructionsAr}
                  onChange={(e) => setEditingMed({ ...editingMed, defaultInstructionsAr: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMed(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveMed}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Save Medication
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
