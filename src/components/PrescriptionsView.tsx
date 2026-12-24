import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CheckCircle2,
  Copy,
  FilePlus2,
  MessageCircle,
  Moon,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import type {
  MedicationRecord,
  PrescriptionItem,
  PrescriptionLang,
  PrescriptionRecord,
} from '../types/clinic';
import type { SheetRow } from '../lib/api';
import { clean } from '../utils/formatters';
import { escapeHtml } from '../utils/print';
import { applyPatientSelectionToRx } from '../utils/prescriptionSafety';
import { Panel } from './ClinicUI';
import { PrintActionButton } from './PrintButton';
import { WhatsAppDraftModal } from './WhatsAppDraftModal';

const TIMING_OPTIONS = [
  '',
  'Before food',
  'After food',
  'With food',
  'At bedtime',
  'As needed (state max frequency)',
  'Apply locally',
  'Shake before use',
];

const ROUTE_OPTIONS = ['Oral', 'Topical', 'Ophthalmic', 'Intranasal', 'IM / IV (verify)', 'Inhaled', 'Rectal'];

function makeNewRxId(): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `RX-${ymd}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function makeEmptyRx(lang: PrescriptionLang = 'en'): PrescriptionRecord {
  return {
    id: makeNewRxId(),
    date: new Date().toISOString().slice(0, 10),
    patientId: '',
    patientNameEn: '',
    patientNameAr: '',
    patientAge: '',
    patientSex: '',
    patientWeight: '',
    allergies: '',
    diagnosis: '',
    language: lang,
    items: [],
    generalInstructions: '',
    lifestyleAdvice: '',
    investigations: '',
    followUpDate: '',
    warningSigns: '',
    status: 'draft',
    updatedAt: new Date().toISOString(),
  };
}

interface PrescriptionsViewProps {
  sheetPatients?: SheetRow[];
  sheetDoctors?: SheetRow[];
}

export function PrescriptionsView({ sheetPatients = [], sheetDoctors = [] }: PrescriptionsViewProps) {
  const { isAr } = useLanguage();
  const {
    profile,
    ramadanMode,
    medications,
    conditions,
    templates,
    prescriptions,
    localPatients,
    consumePendingRx,
    incrementMedUse,
    savePrescription,
    deletePrescription,
    saveTemplate,
  } = useClinic();

  const [rx, setRx] = useState<PrescriptionRecord>(() => makeEmptyRx(isAr ? 'ar' : 'en'));
  const [medSearch, setMedSearch] = useState('');
  const [condPick, setCondPick] = useState('all');
  const [clinicianApproved, setClinicianApproved] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [tplName, setTplName] = useState('');
  const [showSaveTpl, setShowSaveTpl] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [loadedPhone, setLoadedPhone] = useState('');

  // Absorb handoffs queued from Favourites / Consultation / Patients
  useEffect(() => {
    const { items, patient } = consumePendingRx();
    if (items.length || patient) {
      setRx((prev) => {
        const base = patient ? applyPatientSelectionToRx(prev, patient) : {
          ...prev,
          status: 'draft' as const,
          approvedBy: undefined,
          approvedAt: undefined,
          updatedAt: new Date().toISOString(),
        };
        return {
          ...base,
          items: items.length ? [...prev.items, ...items] : prev.items,
        };
      });
      setClinicianApproved(false);
      setSavedNotice(isAr ? 'تم تحميل البيانات في مسودة الروشتة' : 'Queued items loaded into draft');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flash = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(''), 2500);
  };

  const quickMeds = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    return medications
      .filter((m) => {
        if (condPick !== 'all' && m.conditionId !== condPick) return false;
        if (!q) return true;
        return (
          m.innName.toLowerCase().includes(q) ||
          m.genericName.toLowerCase().includes(q) ||
          m.egyptianTradeName.toLowerCase().includes(q) ||
          m.arabicGenericName.toLowerCase().includes(q) ||
          m.drugClass.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.useCount - a.useCount)
      .slice(0, 12);
  }, [medications, medSearch, condPick]);

  const addMedRow = (med: MedicationRecord) => {
    const item: PrescriptionItem = {
      id: `rxi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      medicationId: med.id,
      genericName: med.genericName,
      arabicGenericName: med.arabicGenericName,
      tradeName: med.tradeNameVerified ? med.egyptianTradeName : '',
      strength: med.strengths[0] ?? '',
      dosageForm: med.dosageForms[0] ?? '',
      dose: '',
      route: med.route,
      frequency: med.frequency,
      timing: '',
      duration: med.duration,
      quantity: '',
      instructions: med.defaultInstructions,
      instructionsAr: med.defaultInstructionsAr,
      ramadanAlternative: med.ramadanTimingNote,
    };
    setRx((prev) => ({
      ...prev,
      items: [...prev.items, item],
      status: 'draft',
      updatedAt: new Date().toISOString(),
    }));
    setClinicianApproved(false);
  };

  const addBlankRow = () => {
    setRx((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `rxi-${Date.now().toString(36)}`,
          genericName: '',
          arabicGenericName: '',
          tradeName: '',
          strength: '',
          dosageForm: 'Tablet',
          dose: '',
          route: 'Oral',
          frequency: '',
          timing: '',
          duration: '',
          quantity: '',
          instructions: '',
          instructionsAr: '',
        },
      ],
      status: 'draft',
    }));
    setClinicianApproved(false);
  };

  const updateItem = (id: string, patch: Partial<PrescriptionItem>) => {
    setRx((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
      status: 'draft',
      updatedAt: new Date().toISOString(),
    }));
    setClinicianApproved(false);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    setClinicianApproved(false);
    setRx((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.items.length) return prev;
      const next = [...prev.items];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, items: next, status: 'draft', approvedBy: undefined, approvedAt: undefined, updatedAt: new Date().toISOString() };
    });
  };

  const duplicateItem = (item: PrescriptionItem) => {
    setClinicianApproved(false);
    setRx((prev) => ({
      ...prev,
      items: [...prev.items, { ...item, id: `rxi-${Date.now().toString(36)}` }],
      status: 'draft',
      approvedBy: undefined,
      approvedAt: undefined,
      updatedAt: new Date().toISOString(),
    }));
  };

  const removeItem = (id: string) => {
    setRx((prev) => ({ ...prev, items: prev.items.filter((it) => it.id !== id), status: 'draft', approvedBy: undefined, approvedAt: undefined, updatedAt: new Date().toISOString() }));
    setClinicianApproved(false);
  };

  const loadPatient = (selectedValue: string) => {
    if (!selectedValue) return;
    if (selectedValue.startsWith('local:')) {
      const id = selectedValue.slice(6);
      const found = localPatients.find((p) => p.id === id);
      if (!found) return;
      setLoadedPhone(found.phone || '');
      setClinicianApproved(false);
      setRx((prev) =>
        applyPatientSelectionToRx(prev, {
          patientId: found.id,
          patientNameEn: found.fullNameEn,
          patientNameAr: found.fullNameAr,
          patientAge: found.age,
          patientSex: found.sex,
          patientWeight: '',
          allergies: found.allergies,
          diagnosis: '',
        })
      );
      flash(isAr ? `تم تحميل المريض ${found.id}` : `Loaded local patient ${found.id}`);
      return;
    }

    if (selectedValue.startsWith('sheet:')) {
      const idx = Number(selectedValue.slice(6));
      const row = sheetPatients[idx];
      if (!row) return;
      const pid = clean(row['Patient ID'] || row.Case_ID, `SHEET-${row._row ?? idx + 1}`);
      const diagnosis = clean(row.Diagnosis || row.Primary_Diagnosis, '');
      const allergies = clean(row.Allergies, '');
      const phone = clean(row.Phone || row['Phone Number'] || row.Contact, '');
      setLoadedPhone(phone);
      setClinicianApproved(false);
      setRx((prev) =>
        applyPatientSelectionToRx(prev, {
          patientId: pid,
          patientNameEn: clean(row['Patient Name'] || row.Name, pid),
          patientNameAr: clean(row['Patient Name AR'] || '', ''),
          patientAge: clean(row.Age, ''),
          patientSex: clean(row.Sex, ''),
          patientWeight: '',
          allergies,
          diagnosis,
        })
      );
      flash(isAr ? `تم تحميل الحالة ${pid} من Google Sheets` : `Loaded ${pid} from Google Sheets`);
      return;
    }

    if (selectedValue.startsWith('doc:')) {
      const idx = Number(selectedValue.slice(4));
      const row = sheetDoctors[idx];
      if (!row) return;
      const pid = clean(row.Case_ID || row['Case ID'] || row.Patient_ID, `DOC-${row._row ?? idx + 1}`);
      const diagnosis = clean(
        row['Primary working diagnosis'] ||
          row.Working_Diagnosis ||
          row['Working Diagnosis'] ||
          row.Suspected_Diagnosis ||
          row.Diagnosis,
        ''
      );
      const allergies = clean(row.Allergies, '');
      const phone = clean(row.Phone || row['Phone Number'] || row.Contact, '');
      setLoadedPhone(phone);
      setClinicianApproved(false);
      setRx((prev) =>
        applyPatientSelectionToRx(prev, {
          patientId: pid,
          patientNameEn: clean(row['Patient Name'] || row.Name, pid),
          patientNameAr: clean(row['Patient Name AR'] || '', ''),
          patientAge: clean(row.Age, ''),
          patientSex: clean(row.Sex, ''),
          patientWeight: '',
          allergies,
          diagnosis,
        })
      );
      flash(isAr ? `تم تحميل التقييم ${pid} من نموذج الطبيب` : `Loaded ${pid} from Doctor Responses`);
    }
  };

  const matchedLocalPatient = localPatients.find((p) => p.id === rx.patientId);
  const waPhone = loadedPhone || matchedLocalPatient?.phone || '';
  const waDraftEn = [
    `Hello ${rx.patientNameEn || rx.patientNameAr || 'Patient'},`,
    `This is a message from ${profile.clinicNameEn}${profile.physicianNameEn ? ` (${profile.physicianNameEn})` : ''}.`,
    `Prescription Ref: ${rx.id} (${rx.date})`,
    rx.diagnosis ? `Diagnosis: ${rx.diagnosis}` : '',
    rx.items.length
      ? '\nSummary of medications:\n' +
        rx.items
          .map(
            (it, i) =>
              `${i + 1}. ${it.genericName}${it.tradeName ? ` [${it.tradeName}]` : ''}${it.strength ? ` ${it.strength}` : ''} — ${[it.dose, it.frequency, it.duration].filter(Boolean).join(', ')}`
          )
          .join('\n')
      : '',
    rx.generalInstructions ? `\nInstructions: ${rx.generalInstructions}` : '',
    rx.followUpDate ? `Suggested follow-up: ${rx.followUpDate}` : '',
    clinicianApproved ? '\nPlease contact the clinic if you have any questions.' : '\n[DRAFT — pending physician review before sending]',
  ]
    .filter((l) => l !== '')
    .join('\n');

  const waDraftAr = [
    `مرحبًا ${rx.patientNameAr || rx.patientNameEn || 'عزيزي المريض'}،`,
    `معكم ${profile.clinicNameAr}${profile.physicianNameAr ? ` (${profile.physicianNameAr})` : ''}.`,
    `رقم الروشتة المرجعي: ${rx.id} (${rx.date})`,
    rx.diagnosis ? `التشخيص: ${rx.diagnosis}` : '',
    rx.items.length
      ? '\nملخص الأدوية:\n' +
        rx.items
          .map(
            (it, i) =>
              `${i + 1}. ${it.arabicGenericName || it.genericName}${it.tradeName ? ` [${it.tradeName}]` : ''}${it.strength ? ` ${it.strength}` : ''} — ${[it.dose, it.frequency, it.duration].filter(Boolean).join('، ')}`
          )
          .join('\n')
      : '',
    rx.generalInstructions ? `\nتعليمات عامة: ${rx.generalInstructions}` : '',
    rx.followUpDate ? `موعد المتابعة المقترح: ${rx.followUpDate}` : '',
    clinicianApproved ? '\nنتمنى لكم الشفاء العاجل، ولا تترددوا في التواصل مع العيادة لأي استفسار.' : '\n[مسودة — يرجى المراجعة والاعتماد قبل الإرسال]',
  ]
    .filter((l) => l !== '')
    .join('\n');

  const handleSaveDraft = () => {
    const next: PrescriptionRecord = {
      ...rx,
      status: clinicianApproved ? 'approved' : 'draft',
      approvedBy: clinicianApproved ? profile.physicianNameEn : undefined,
      approvedAt: clinicianApproved ? new Date().toISOString() : undefined,
      ramadanModeActive: ramadanMode,
      updatedAt: new Date().toISOString(),
    };
    savePrescription(next);
    if (clinicianApproved) {
      incrementMedUse(next.items.map((it) => it.medicationId ?? '').filter(Boolean));
    }
    setRx(next);
    flash(clinicianApproved ? (isAr ? 'تم اعتماد وحفظ الروشتة' : 'Prescription approved & saved') : (isAr ? 'تم حفظ المسودة محليًا' : 'Draft saved locally'));
  };

  const handleSaveAsTemplate = () => {
    if (!tplName.trim() || rx.items.length === 0) return;
    saveTemplate({
      name: tplName.trim(),
      conditionId: condPick === 'all' ? 'msk-pain' : condPick,
      scope: 'private',
      items: rx.items,
      generalInstructions: rx.generalInstructions,
    });
    setTplName('');
    setShowSaveTpl(false);
    flash(isAr ? 'تم حفظ القالب في المفضلة' : 'Saved as favourite template');
  };

  // Build clean, ink-efficient, professional Egyptian A4 prescription HTML
  const buildPrescriptionHtml = () => {
    const lang = rx.language;
    const isRtl = lang === 'ar';
    const isBi = lang === 'bilingual';

    const labels = {
      patient: isRtl ? 'المريض' : isBi ? 'Patient / المريض' : 'Patient',
      ageSex: isRtl ? 'السن / النوع' : isBi ? 'Age / Sex · السن / النوع' : 'Age / Sex',
      id: isRtl ? 'رقم الملف' : isBi ? 'Patient ID / رقم الملف' : 'Patient ID',
      weight: isRtl ? 'الوزن' : isBi ? 'Weight / الوزن' : 'Weight',
      allergies: isRtl ? 'الحساسية' : isBi ? 'Allergies / الحساسية' : 'Allergies',
      diagnosis: isRtl ? 'التشخيص المبدئي' : isBi ? 'Diagnosis / التشخيص' : 'Diagnosis',
      rxTitle: isRtl ? 'الوصفة الطبية (℞)' : isBi ? 'Prescription / الوصفة الطبية (℞)' : '℞ Prescription',
      gen: isRtl ? 'تعليمات عامة' : isBi ? 'General Instructions / تعليمات عامة' : 'General Instructions',
      life: isRtl ? 'نصائح نمط الحياة' : isBi ? 'Lifestyle Advice / نصائح' : 'Lifestyle Advice',
      inv: isRtl ? 'الفحوصات المطلوبة' : isBi ? 'Investigations / الفحوصات' : 'Investigations Requested',
      fu: isRtl ? 'موعد المتابعة' : isBi ? 'Follow-up Date / المتابعة' : 'Follow-up Date',
      warn: isRtl ? 'علامات الإنذار' : isBi ? 'Return Precautions / علامات الإنذار' : 'Warning Signs / Return Precautions',
      sig: isRtl ? 'توقيع الطبيب' : isBi ? 'Physician Signature / توقيع الطبيب' : 'Physician Signature',
      stamp: isRtl ? 'ختم العيادة' : isBi ? 'Clinic Stamp / ختم العيادة' : 'Clinic Stamp',
    };

    const clinicTitle = isRtl
      ? profile.clinicNameAr
      : isBi
        ? `${profile.clinicNameEn} — ${profile.clinicNameAr}`
        : profile.clinicNameEn;
    const docName = isRtl
      ? profile.physicianNameAr
      : isBi
        ? `${profile.physicianNameEn} · ${profile.physicianNameAr}`
        : profile.physicianNameEn;
    const specLine = isRtl ? profile.specialtyAr : profile.specialtyEn;
    const addrLine = isRtl ? profile.addressAr : profile.addressEn;
    const patientDisplay = isRtl
      ? rx.patientNameAr || rx.patientNameEn || '—'
      : isBi
        ? `${rx.patientNameEn || '—'} / ${rx.patientNameAr || '—'}`
        : rx.patientNameEn || rx.patientNameAr || '—';

    const rowsHtml = rx.items
      .map((it, idx) => {
        const drugTitle = `<strong>${idx + 1}. ${escapeHtml(it.genericName || 'Unspecified medication')}</strong>${
          it.strength ? ` <span style="font-family:monospace;">${escapeHtml(it.strength)}</span>` : ''
        }${it.dosageForm ? ` · ${escapeHtml(it.dosageForm)}` : ''}${
          it.tradeName ? `<div style="font-size:10px;color:#0f766e;">Verified trade: ${escapeHtml(it.tradeName)}</div>` : ''
        }${
          (isRtl || isBi) && it.arabicGenericName
            ? `<div style="font-size:10px;color:#475569;" dir="rtl">${escapeHtml(it.arabicGenericName)}</div>`
            : ''
        }`;

        const instr = isRtl
          ? it.instructionsAr || it.instructions
          : isBi
            ? `${it.instructions || ''}${it.instructionsAr ? `\n${it.instructionsAr}` : ''}`
            : it.instructions;

        return `
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="width:36%;">${drugTitle}</td>
          <td style="width:18%;">${escapeHtml([it.dose, it.route].filter(Boolean).join(' · ') || '—')}</td>
          <td style="width:20%;">${escapeHtml([it.frequency, it.timing].filter(Boolean).join(' · ') || '—')}</td>
          <td style="width:12%;">${escapeHtml([it.duration, it.quantity ? `Qty: ${it.quantity}` : ''].filter(Boolean).join(' · ') || '—')}</td>
          <td style="width:14%;font-size:10px;">${escapeHtml(instr || '—')}${
            ramadanMode && it.ramadanAlternative
              ? `<div style="margin-top:3px;color:#3730a3;font-size:9px;">Ramadan note: ${escapeHtml(it.ramadanAlternative)}</div>`
              : ''
          }</td>
        </tr>`;
      })
      .join('');

    return `
      <div style="border-bottom:2px solid #0f766e;padding-bottom:10px;margin-bottom:14px;display:flex;justify-content:space-between;gap:14px;${isRtl ? 'direction:rtl;' : ''}">
        <div>
          <div style="font-size:17px;font-weight:800;color:#0f172a;">${escapeHtml(clinicTitle)}</div>
          <div style="font-size:13px;font-weight:700;color:#0f766e;margin-top:2px;">${escapeHtml(docName)}</div>
          <div style="font-size:11px;color:#334155;">${escapeHtml(specLine)}${profile.qualifications ? ` · ${escapeHtml(profile.qualifications)}` : ''}</div>
          ${profile.registrationNumber ? `<div style="font-size:10px;color:#475569;">Reg. No: ${escapeHtml(profile.registrationNumber)}</div>` : ''}
        </div>
        <div style="font-size:10.5px;color:#475569;text-align:${isRtl ? 'left' : 'right'};">
          <div><strong>Rx ID:</strong> ${escapeHtml(rx.id)}</div>
          <div><strong>Date:</strong> ${escapeHtml(rx.date)}</div>
          <div>${escapeHtml(addrLine)}</div>
          ${profile.phone ? `<div>Tel: ${escapeHtml(profile.phone)}</div>` : ''}
          ${profile.email ? `<div>${escapeHtml(profile.email)}</div>` : ''}
        </div>
      </div>

      <div class="section section-muted" style="${isRtl ? 'direction:rtl;' : ''}">
        <div class="grid-2">
          <div><strong>${labels.patient}:</strong> ${escapeHtml(patientDisplay)}</div>
          <div><strong>${labels.id}:</strong> ${escapeHtml(rx.patientId || '—')}</div>
          <div><strong>${labels.ageSex}:</strong> ${escapeHtml([rx.patientAge, rx.patientSex].filter(Boolean).join(' / ') || '—')}</div>
          <div><strong>${labels.weight}:</strong> ${escapeHtml(rx.patientWeight || '—')}</div>
          <div style="grid-column:span 2;${rx.allergies && !rx.allergies.toLowerCase().startsWith('no known') ? 'color:#9f1239;font-weight:700;' : ''}">
            <strong>${labels.allergies}:</strong> ${escapeHtml(rx.allergies || 'Verify with patient')}
          </div>
          ${rx.diagnosis ? `<div style="grid-column:span 2;"><strong>${labels.diagnosis}:</strong> ${escapeHtml(rx.diagnosis)}</div>` : ''}
        </div>
      </div>

      ${
        ramadanMode
          ? `<div class="section" style="background:#eef2ff;border-color:#a5b4fc;font-size:10.5px;color:#312e81;">
              <strong>Ramadan Mode Notice:</strong> Fasting-related timing notes are advisory only. Do not alter dose, frequency, route, or duration without direct physician discussion. Religious and medical rulings vary by patient.
            </div>`
          : ''
      }

      <h2 style="font-size:15px;margin:12px 0 6px;color:#0f766e;${isRtl ? 'direction:rtl;' : ''}">${labels.rxTitle}</h2>
      <table style="${isRtl ? 'direction:rtl;' : ''}">
        <thead>
          <tr>
            <th>${isRtl ? 'الدواء / التركيز / الشكل' : 'Medication / Strength / Form'}</th>
            <th>${isRtl ? 'الجرعة والمسار' : 'Dose / Route'}</th>
            <th>${isRtl ? 'التكرار والتوقيت' : 'Frequency / Timing'}</th>
            <th>${isRtl ? 'المدة / الكمية' : 'Duration / Qty'}</th>
            <th>${isRtl ? 'تعليمات' : 'Instructions'}</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="5">No medications entered.</td></tr>'}
        </tbody>
      </table>

      <div class="grid-2" style="margin-top:10px;${isRtl ? 'direction:rtl;' : ''}">
        ${rx.generalInstructions ? `<div class="section"><h4>${labels.gen}</h4><p>${escapeHtml(rx.generalInstructions)}</p></div>` : ''}
        ${rx.lifestyleAdvice ? `<div class="section"><h4>${labels.life}</h4><p>${escapeHtml(rx.lifestyleAdvice)}</p></div>` : ''}
        ${rx.investigations ? `<div class="section"><h4>${labels.inv}</h4><p>${escapeHtml(rx.investigations)}</p></div>` : ''}
        ${rx.warningSigns ? `<div class="section section-warn"><h4>${labels.warn}</h4><p>${escapeHtml(rx.warningSigns)}</p></div>` : ''}
      </div>
      ${rx.followUpDate ? `<p style="margin-top:8px;${isRtl ? 'direction:rtl;' : ''}"><strong>${labels.fu}:</strong> ${escapeHtml(rx.followUpDate)}</p>` : ''}

      <div style="margin-top:28px;display:flex;justify-content:space-between;align-items:flex-end;gap:24px;break-inside:avoid;${isRtl ? 'direction:rtl;' : ''}">
        <div style="border:1px dashed #94a3b8;border-radius:8px;padding:18px 28px;font-size:10px;color:#64748b;text-align:center;min-width:160px;">
          ${labels.stamp}<br/>(Manual)
        </div>
        <div style="min-width:230px;text-align:center;">
          <div style="border-bottom:1px solid #0f172a;height:36px;margin-bottom:4px;"></div>
          <div style="font-size:11px;font-weight:700;">${labels.sig}: ${escapeHtml(docName)}</div>
          ${profile.registrationNumber ? `<div style="font-size:10px;color:#475569;">Reg: ${escapeHtml(profile.registrationNumber)}</div>` : ''}
          <div style="font-size:10px;color:#64748b;">${escapeHtml(rx.date)}</div>
        </div>
      </div>

      ${
        !clinicianApproved
          ? `<div class="section section-warn" style="margin-top:14px;text-align:center;font-weight:700;">DRAFT — NOT APPROVED BY PHYSICIAN · FOR ACADEMIC DEMO ONLY</div>`
          : ''
      }
    `;
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0d1829]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {(
              [
                ['en', 'EN'],
                ['ar', 'العربية'],
                ['bilingual', 'Bilingual'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRx((prev) => ({ ...prev, language: k }))}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  rx.language === k
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setRx(makeEmptyRx(rx.language));
              setClinicianApproved(false);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            {isAr ? 'روشتة جديدة' : 'New Rx'}
          </button>

          {ramadanMode && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-100 px-2.5 py-1 text-[11px] font-semibold text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-200">
              <Moon className="h-3.5 w-3.5" />
              {isAr ? 'وضع رمضان نشط' : 'Ramadan Mode ON'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedNotice && (
            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
              {savedNotice}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowSaveTpl((v) => !v)}
            disabled={rx.items.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            {isAr ? 'حفظ كقالب' : 'Save template'}
          </button>
          <button
            type="button"
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 dark:bg-slate-800 dark:hover:bg-teal-700"
          >
            <Save className="h-3.5 w-3.5" />
            {clinicianApproved ? (isAr ? 'حفظ واعتماد' : 'Save & Approve') : (isAr ? 'حفظ مسودة' : 'Save draft')}
          </button>
          <button
            type="button"
            onClick={() => setWaOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-950/70"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            {isAr ? 'مسودة واتساب' : 'WhatsApp Draft'}
          </button>
          <PrintActionButton
            label={isAr ? 'معاينة / طباعة A4' : 'Preview / Print A4'}
            title={`Prescription ${rx.id}`}
            subtitle={`${rx.patientNameEn || rx.patientNameAr || 'Patient'} · ${rx.date}`}
            filename={`prescription-${rx.id}`}
            getBodyHtml={buildPrescriptionHtml}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
          />
        </div>
      </div>

      {showSaveTpl && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 p-3 dark:border-teal-900 dark:bg-teal-950/30">
          <input
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder={isAr ? 'اسم القالب المفضل…' : 'Favourite template name (e.g., Acute Knee OA)…'}
            className="min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="button"
            onClick={handleSaveAsTemplate}
            className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
          >
            Save
          </button>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-12">
        {/* Left: Quick Favourites Picker & Saved Prescriptions */}
        <div className="space-y-4 xl:col-span-4">
          <Panel
            title={isAr ? 'إضافة سريعة من المفضلة' : 'Quick-Add from Favourites'}
            sub={isAr ? 'اضغط لإضافة الدواء فورًا للروشتة' : 'One click adds to current prescription'}
          >
            <div className="mb-3 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={medSearch}
                  onChange={(e) => setMedSearch(e.target.value)}
                  placeholder={isAr ? 'ابحث عن دواء…' : 'Search medication…'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-8 pe-3 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <select
                value={condPick}
                onChange={(e) => setCondPick(e.target.value)}
                aria-label="Filter favourites by condition"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="all">{isAr ? 'كل الحالات' : 'All conditions'}</option>
                {conditions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isAr ? c.nameAr : c.name}
                  </option>
                ))}
              </select>
            </div>

            {templates.length > 0 && (
              <div className="mb-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="mb-1.5 text-[10.5px] font-bold text-slate-500 uppercase">
                  {isAr ? 'القوالب المحفوظة' : 'Saved Templates'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setRx((prev) => ({
                          ...prev,
                          items: [
                            ...prev.items,
                            ...tpl.items.map((it) => ({
                              ...it,
                              id: `rxi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
                            })),
                          ],
                          generalInstructions: prev.generalInstructions || tpl.generalInstructions,
                        }));
                        setClinicianApproved(false);
                      }}
                      className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-300"
                    >
                      + {tpl.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="max-h-80 space-y-1.5 overflow-y-auto pe-1">
              {quickMeds.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => addMedRow(m)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-start transition hover:border-teal-500 hover:bg-teal-50/40 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:bg-teal-950/30"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      {m.genericName}
                    </div>
                    <div className="truncate text-[10.5px] font-medium text-teal-700 dark:text-teal-400">
                      {m.egyptianTradeName}
                    </div>
                    <div className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                      {m.drugClass} · {m.route}
                    </div>
                  </div>
                  <Plus className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                </button>
              ))}
            </div>
          </Panel>

          <Panel
            title={isAr ? 'الروشتات المحفوظة' : 'Saved Prescriptions'}
            sub={`${prescriptions.length} ${isAr ? 'سجل' : 'saved locally'}`}
          >
            {prescriptions.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isAr ? 'لا توجد روشتات محفوظة بعد.' : 'No prescriptions saved yet.'}
              </p>
            ) : (
              <div className="max-h-60 space-y-2 overflow-y-auto">
                {prescriptions.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-800"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setRx(p);
                        setClinicianApproved(p.status === 'approved');
                      }}
                      className="min-w-0 flex-1 text-start"
                    >
                      <div className="truncate font-bold text-slate-900 dark:text-white">
                        {p.patientNameEn || p.patientNameAr || p.id}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        {p.date} · {p.items.length} item(s) ·{' '}
                        <span className={p.status === 'approved' ? 'text-teal-600 font-semibold' : 'text-amber-600'}>
                          {p.status}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePrescription(p.id)}
                      aria-label="Delete prescription"
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        {/* Right: Editable Prescription Canvas */}
        <div className="space-y-4 xl:col-span-8">
          <Panel
            title={`${rx.id} · ${rx.date}`}
            sub={
              rx.language === 'ar'
                ? 'وضع العربية (RTL)'
                : rx.language === 'bilingual'
                  ? 'Bilingual EN + AR'
                  : 'English (LTR)'
            }
            action={
              <button
                type="button"
                onClick={addBlankRow}
                className="inline-flex items-center gap-1 rounded-xl border border-teal-300 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-200"
              >
                <Plus className="h-3.5 w-3.5" />
                {isAr ? 'سطر دواء فارغ' : 'Add blank row'}
              </button>
            }
          >
            {/* Patient Fields */}
            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-wider text-teal-700 uppercase dark:text-teal-400">
                  {isAr ? 'بيانات المريض' : 'Patient Details'}
                </span>
                <select
                  value=""
                  onChange={(e) => loadPatient(e.target.value)}
                  aria-label="Load patient from local registry or Google Sheets"
                  className="max-w-[280px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">
                    {isAr ? 'تحميل مريض (محلي / Google Sheets)…' : 'Load patient (Local / Sheets)…'}
                  </option>
                  {localPatients.length > 0 && (
                    <optgroup label={isAr ? 'المرضى المحليون (EN/AR)' : 'Local Bilingual Patients'}>
                      {localPatients.map((p) => (
                        <option key={`local-${p.id}`} value={`local:${p.id}`}>
                          {p.id} — {p.fullNameEn || p.fullNameAr}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {sheetPatients.length > 0 && (
                    <optgroup label={isAr ? 'حالات Google Sheets' : `Google Sheets Cases (${sheetPatients.length})`}>
                      {sheetPatients.map((row, idx) => {
                        const pid = clean(row['Patient ID'] || row.Case_ID, `ROW-${row._row ?? idx + 1}`);
                        const diag = clean(row.Diagnosis || row.Primary_Diagnosis, '');
                        return (
                          <option key={`sheet-${pid}-${idx}`} value={`sheet:${idx}`}>
                            {pid}{diag ? ` — ${diag.slice(0, 36)}` : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  {sheetDoctors.length > 0 && (
                    <optgroup label={isAr ? 'نماذج الطبيب (Google Sheets)' : `Doctor_Responses (${sheetDoctors.length})`}>
                      {sheetDoctors.map((row, idx) => {
                        const pid = clean(row.Case_ID || row['Case ID'] || row.Patient_ID, `DOC-${row._row ?? idx + 1}`);
                        const diag = clean(
                          row['Primary working diagnosis'] || row.Working_Diagnosis || row.Diagnosis,
                          ''
                        );
                        return (
                          <option key={`doc-${pid}-${idx}`} value={`doc:${idx}`}>
                            {pid}{diag ? ` — ${diag.slice(0, 36)}` : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                </select>
              </div>

              <div className="grid gap-2.5 text-xs sm:grid-cols-3">
                <input
                  value={rx.patientNameEn}
                  onChange={(e) => setRx({ ...rx, patientNameEn: e.target.value })}
                  placeholder="Patient name (EN)"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  dir="rtl"
                  value={rx.patientNameAr}
                  onChange={(e) => setRx({ ...rx, patientNameAr: e.target.value })}
                  placeholder="اسم المريض (عربي)"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  value={rx.patientId}
                  onChange={(e) => setRx({ ...rx, patientId: e.target.value })}
                  placeholder="Patient ID"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  value={rx.patientAge}
                  onChange={(e) => setRx({ ...rx, patientAge: e.target.value })}
                  placeholder="Age"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  value={rx.patientSex}
                  onChange={(e) => setRx({ ...rx, patientSex: e.target.value })}
                  placeholder="Sex"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  value={rx.patientWeight}
                  onChange={(e) => setRx({ ...rx, patientWeight: e.target.value })}
                  placeholder="Weight (kg, optional)"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  value={rx.allergies}
                  onChange={(e) => setRx({ ...rx, allergies: e.target.value })}
                  placeholder="Allergies (e.g., NKDA or Penicillin rash)"
                  className="rounded-lg border border-rose-200 bg-rose-50/40 px-2.5 py-1.5 font-medium text-rose-900 outline-none focus:border-rose-500 sm:col-span-2 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
                />
                <input
                  value={rx.diagnosis}
                  onChange={(e) => setRx({ ...rx, diagnosis: e.target.value })}
                  placeholder="Working diagnosis"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            {/* Medication Inline Rows */}
            <div className="space-y-3">
              {rx.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500 dark:border-slate-700">
                  {isAr
                    ? 'اختر دواءً من قائمة «إضافة سريعة من المفضلة» أو اضغط «سطر دواء فارغ».'
                    : 'Click a medication from Quick-Add Favourites on the left, or press "Add blank row".'}
                </div>
              ) : (
                rx.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#0b1627]"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-teal-700 dark:text-teal-400">
                        ℞ #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move up"
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === rx.items.length - 1}
                          aria-label="Move down"
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateItem(item)}
                          aria-label="Duplicate row"
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label="Remove row"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-2 text-xs sm:grid-cols-4">
                      <input
                        value={item.genericName}
                        onChange={(e) => updateItem(item.id, { genericName: e.target.value })}
                        placeholder="Generic name (INN)"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold outline-none focus:border-teal-500 sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={item.strength}
                        onChange={(e) => updateItem(item.id, { strength: e.target.value })}
                        placeholder="Strength"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={item.dosageForm}
                        onChange={(e) => updateItem(item.id, { dosageForm: e.target.value })}
                        placeholder="Dosage form"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={item.dose}
                        onChange={(e) => updateItem(item.id, { dose: e.target.value })}
                        placeholder="Dose (e.g., 1 tab)"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <select
                        value={item.route}
                        onChange={(e) => updateItem(item.id, { route: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      >
                        {ROUTE_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <input
                        value={item.frequency}
                        onChange={(e) => updateItem(item.id, { frequency: e.target.value })}
                        placeholder="Frequency"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <select
                        value={item.timing}
                        onChange={(e) => updateItem(item.id, { timing: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      >
                        {TIMING_OPTIONS.map((tm) => (
                          <option key={tm} value={tm}>
                            {tm || 'Timing…'}
                          </option>
                        ))}
                      </select>
                      <input
                        value={item.duration}
                        onChange={(e) => updateItem(item.id, { duration: e.target.value })}
                        placeholder="Duration"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={item.quantity}
                        onChange={(e) => updateItem(item.id, { quantity: e.target.value })}
                        placeholder="Qty to dispense"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        value={item.instructions}
                        onChange={(e) => updateItem(item.id, { instructions: e.target.value })}
                        placeholder="Special instructions (EN)"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none focus:border-teal-500 sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        dir="rtl"
                        value={item.instructionsAr}
                        onChange={(e) => updateItem(item.id, { instructionsAr: e.target.value })}
                        placeholder="تعليمات الاستخدام (عربي)"
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none focus:border-teal-500 sm:col-span-4 dark:border-slate-700 dark:bg-slate-900"
                      />
                      {ramadanMode && (
                        <input
                          value={item.ramadanAlternative ?? ''}
                          onChange={(e) => updateItem(item.id, { ramadanAlternative: e.target.value })}
                          placeholder="Ramadan alternative timing note (advisory only — verify clinically)"
                          className="rounded-lg border border-indigo-200 bg-indigo-50/50 px-2.5 py-1.5 text-indigo-900 outline-none focus:border-indigo-500 sm:col-span-4 dark:border-indigo-900 dark:bg-indigo-950/30 dark:text-indigo-200"
                        />
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Extra Prescription Instructions */}
            <div className="mt-4 grid gap-2.5 text-xs sm:grid-cols-2">
              <textarea
                rows={2}
                value={rx.generalInstructions}
                onChange={(e) => setRx({ ...rx, generalInstructions: e.target.value })}
                placeholder="General instructions…"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              />
              <textarea
                rows={2}
                value={rx.lifestyleAdvice}
                onChange={(e) => setRx({ ...rx, lifestyleAdvice: e.target.value })}
                placeholder="Lifestyle advice…"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              />
              <textarea
                rows={2}
                value={rx.investigations}
                onChange={(e) => setRx({ ...rx, investigations: e.target.value })}
                placeholder="Investigation requests…"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              />
              <textarea
                rows={2}
                value={rx.warningSigns}
                onChange={(e) => setRx({ ...rx, warningSigns: e.target.value })}
                placeholder="Warning signs & return precautions…"
                className="rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2 outline-none focus:border-amber-500 dark:border-amber-900/60 dark:bg-amber-950/20"
              />
              <label className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {isAr ? 'موعد المتابعة:' : 'Follow-up date:'}
                </span>
                <input
                  type="date"
                  value={rx.followUpDate}
                  onChange={(e) => setRx({ ...rx, followUpDate: e.target.value })}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            {/* Mandatory Physician Approval Gate */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3 text-xs dark:border-teal-900 dark:bg-teal-950/25">
              <label className="flex items-start gap-2.5 font-medium text-slate-800 dark:text-slate-100">
                <input
                  type="checkbox"
                  checked={clinicianApproved}
                  onChange={(e) => setClinicianApproved(e.target.checked)}
                  className="mt-0.5 accent-teal-600"
                />
                <span>
                  {isAr
                    ? 'أقرّ بصفتي الطبيب المسؤول بمراجعة كافة الجرعات والتعارضات والحساسيات يدويًا قبل الطباعة. (هذا نموذج عرض تجريبي ولا يولّد توقيعًا أو ختمًا تلقائيًا).'
                    : 'I confirm as the reviewing clinician that I have verified all doses, interactions, strengths, and allergies manually. (Demo mode — no signature, stamp, or license is fabricated).'}
                </span>
              </label>
              {clinicianApproved ? (
                <span className="inline-flex items-center gap-1 font-bold text-teal-700 dark:text-teal-300">
                  <CheckCircle2 className="h-4 w-4" /> Approved
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" /> Draft
                </span>
              )}
            </div>
          </Panel>
        </div>
      </div>

      <WhatsAppDraftModal
        open={waOpen}
        initialPhone={waPhone}
        recipientLabel={`${rx.patientNameEn || rx.patientNameAr || rx.patientId || rx.id}`}
        draftEn={waDraftEn}
        draftAr={waDraftAr}
        onClose={() => setWaOpen(false)}
      />
    </div>
  );
}
