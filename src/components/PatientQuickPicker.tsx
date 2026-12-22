import { useMemo, useState } from 'react';
import { ChevronDown, Clock, Lock, UserCheck } from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { SheetRow } from '../lib/api';
import { clean } from '../utils/formatters';
import { canViewPatientName, maskPatientName } from '../utils/permissions';

export interface PickedPatient {
  caseId: string;
  patientName: string;
  phone: string;
  source: 'recent' | 'local' | 'sheets';
}

interface PatientQuickPickerProps {
  caseId: string;
  onChangeCaseId: (val: string) => void;
  onSelectPatient: (picked: PickedPatient) => void;
  sheetPatients: SheetRow[];
  idLabel?: string;
  placeholder?: string;
}

export function PatientQuickPicker({
  caseId,
  onChangeCaseId,
  onSelectPatient,
  sheetPatients,
  idLabel,
  placeholder,
}: PatientQuickPickerProps) {
  const { isAr } = useLanguage();
  const { localPatients, activeRole } = useClinic();
  const { appointments, followUps } = useWorkspace();
  const [open, setOpen] = useState(false);

  const showNames = canViewPatientName(activeRole);

  const { recentList, localList, sheetList, allList } = useMemo(() => {
    const recentMap = new Map<string, PickedPatient & { subtitle: string }>();

    // Most recent appointments first
    for (const a of [...appointments].reverse()) {
      const id = (a.caseId || '').trim();
      if (!id || recentMap.has(id)) continue;
      recentMap.set(id, {
        caseId: id,
        patientName: a.patientName || id,
        phone: a.phone || '',
        source: 'recent',
        subtitle: `${a.date} · ${isAr ? 'موعد' : 'Appt'}`,
      });
    }

    // Recent follow-ups
    for (const f of [...followUps].reverse()) {
      const id = (f.caseId || '').trim();
      if (!id || recentMap.has(id)) continue;
      recentMap.set(id, {
        caseId: id,
        patientName: f.patientName || id,
        phone: '',
        source: 'recent',
        subtitle: `${f.dueDate} · ${isAr ? 'متابعة' : 'Follow-up'}`,
      });
    }

    // Local bilingual patients (sorted most recently updated)
    const sortedLocal = [...localPatients]
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .map((p) => {
        const displayName = isAr ? p.fullNameAr || p.fullNameEn : p.fullNameEn || p.fullNameAr;
        return {
          caseId: p.id,
          patientName: displayName || p.id,
          phone: p.phone || '',
          source: 'local' as const,
          subtitle: `${p.age || '—'}y · ${p.sex}`,
        };
      });

    // Google Sheets patients
    const sheets = sheetPatients
      .map((r, idx) => {
        const id = clean(r['Patient ID'] || r.Case_ID, '');
        if (!id) return null;
        return {
          caseId: id,
          patientName: clean(r['Patient Name'] || r.Name, id),
          phone: clean(r.Phone || r['Phone Number'] || r.Contact, ''),
          source: 'sheets' as const,
          subtitle: clean(r.Diagnosis || r.Anatomical_Region, `Row ${r._row ?? idx + 1}`).slice(0, 32),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    // Add top recent local patients into recentList if < 5 recents
    const recentCombined = Array.from(recentMap.values());
    for (const lp of sortedLocal) {
      if (recentCombined.length >= 6) break;
      if (!recentMap.has(lp.caseId)) {
        recentCombined.push({ ...lp, source: 'recent', subtitle: isAr ? 'مريض محلي حديث' : 'Recent local patient' });
      }
    }

    return {
      recentList: recentCombined.slice(0, 8),
      localList: sortedLocal,
      sheetList: sheets,
      allList: [...recentCombined.slice(0, 8), ...sortedLocal, ...sheets],
    };
  }, [appointments, followUps, localPatients, sheetPatients, isAr]);

  const suggestions = useMemo(() => {
    const q = caseId.trim().toLowerCase();
    const seen = new Set<string>();
    const deduped = allList.filter((item) => {
      if (seen.has(item.caseId)) return false;
      seen.add(item.caseId);
      return true;
    });
    if (!q) return deduped.slice(0, 8);
    return deduped
      .filter((item) => {
        if (item.caseId.toLowerCase().includes(q)) return true;
        if (showNames && item.patientName.toLowerCase().includes(q)) return true;
        return false;
      })
      .slice(0, 10);
  }, [allList, caseId, showNames]);

  const formatOptionLabel = (item: PickedPatient & { subtitle: string }) => {
    const labelName = showNames
      ? item.patientName
      : maskPatientName(item.patientName, item.caseId, activeRole, isAr);
    return showNames && item.patientName !== item.caseId
      ? `${item.caseId} — ${labelName} (${item.subtitle})`
      : `${item.caseId} — ${item.subtitle}`;
  };

  const handleLoadSelect = (val: string) => {
    if (!val) return;
    const [src, ...rest] = val.split(':');
    const id = rest.join(':');
    const pool = src === 'recent' ? recentList : src === 'local' ? localList : sheetList;
    const found = pool.find((x) => x.caseId === id);
    if (found) {
      onSelectPatient({
        caseId: found.caseId,
        patientName: found.patientName,
        phone: found.phone,
        source: found.source,
      });
      setOpen(false);
    }
  };

  return (
    <div className="space-y-2">
      {/* Quick Load Patient Dropdown Menu */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <UserCheck className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-teal-600 dark:text-teal-400" />
          <select
            value=""
            onChange={(e) => handleLoadSelect(e.target.value)}
            aria-label={isAr ? 'تحميل مريض حديث أو مسجل' : 'Load recent or saved patient'}
            className="w-full appearance-none rounded-xl border border-teal-300/70 bg-teal-50/70 ps-8 pe-7 py-2 text-[11px] font-semibold text-teal-900 outline-none transition hover:border-teal-500 focus:border-teal-500 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
          >
            <option value="">
              {isAr ? 'تحميل مريض حديث / مسجل…' : 'Load recent / saved patient…'}
            </option>
            {recentList.length > 0 && (
              <optgroup label={isAr ? 'الأحدث استخدامًا' : 'Recent Patients'}>
                {recentList.map((item) => (
                  <option key={`rec-${item.caseId}`} value={`recent:${item.caseId}`}>
                    {formatOptionLabel(item)}
                  </option>
                ))}
              </optgroup>
            )}
            {localList.length > 0 && (
              <optgroup label={isAr ? 'السجل المحلي' : 'Local Bilingual Patients'}>
                {localList.map((item) => (
                  <option key={`loc-${item.caseId}`} value={`local:${item.caseId}`}>
                    {formatOptionLabel(item)}
                  </option>
                ))}
              </optgroup>
            )}
            {sheetList.length > 0 && (
              <optgroup label={isAr ? 'حالات Google Sheets' : `Google Sheets (${sheetList.length})`}>
                {sheetList.map((item) => (
                  <option key={`sh-${item.caseId}`} value={`sheets:${item.caseId}`}>
                    {formatOptionLabel(item)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <ChevronDown className="pointer-events-none absolute end-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-teal-600 dark:text-teal-400" />
        </div>
      </div>

      {/* Synthetic Case ID Input with instant click/focus Recent Patient popover */}
      <div className="relative">
        {idLabel && (
          <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
            {idLabel}
          </span>
        )}
        <input
          value={caseId}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 180)}
          onChange={(e) => {
            onChangeCaseId(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder || (isAr ? 'اضغط لاختيار مريض حديث أو اكتب P001' : 'Click to pick recent patient or type P001')}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />

        {open && suggestions.length > 0 && (
          <div className="absolute start-0 end-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#0d1829]">
            <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {isAr ? 'المرضى المقترحون' : 'Recent & Saved Patients'}
              </span>
              {!showNames && (
                <span className="inline-flex items-center gap-1 text-amber-500">
                  <Lock className="h-2.5 w-2.5" />
                  {isAr ? 'الاسم مخفي' : 'Names hidden'}
                </span>
              )}
            </div>
            {suggestions.map((item) => (
              <button
                key={`${item.source}-${item.caseId}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelectPatient({
                    caseId: item.caseId,
                    patientName: item.patientName,
                    phone: item.phone,
                    source: item.source,
                  });
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition hover:bg-teal-50 dark:hover:bg-teal-950/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                      {item.caseId}
                    </span>
                    {showNames && item.patientName !== item.caseId && (
                      <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {item.patientName}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {item.subtitle}
                  </div>
                </div>
                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {item.source}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
