import { useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace, type FollowUpStatus } from '../context/WorkspaceContext';
import type { SheetRow } from '../lib/api';
import { canViewPatientName, maskPatientName } from '../utils/permissions';
import { CircularProgress, Panel } from './ClinicUI';
import { PatientQuickPicker } from './PatientQuickPicker';

interface FollowupsViewProps {
  patients: SheetRow[];
  onGoToScheduling: (prefill?: { caseId: string; patientName: string; reason?: string }) => void;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function FollowupsView({ patients, onGoToScheduling }: FollowupsViewProps) {
  const { isAr, t } = useLanguage();
  const { activeRole } = useClinic();
  const { followUps, addFollowUp, updateFollowUp, deleteFollowUp } = useWorkspace();
  const showNames = canViewPatientName(activeRole);

  const [caseId, setCaseId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [reason, setReason] = useState('');
  const [intervalLabel, setIntervalLabel] = useState('2 weeks');
  const [dueDate, setDueDate] = useState(() => addDaysIso(14));
  const [doctorNote, setDoctorNote] = useState('');
  const [filter, setFilter] = useState<'all' | FollowUpStatus | 'overdue'>('all');

  const today = todayIso();

  const isOverdue = (due: string, status: FollowUpStatus) =>
    status === 'Pending' && due < today;

  const stats = useMemo(() => {
    const completed = followUps.filter((f) => f.status === 'Completed').length;
    const overdue = followUps.filter((f) => isOverdue(f.dueDate, f.status) || f.status === 'Missed').length;
    const pending = followUps.filter((f) => f.status === 'Pending' && f.dueDate >= today).length;
    const pct = followUps.length ? (completed / followUps.length) * 100 : 0;
    return { completed, overdue, pending, pct };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followUps, today]);

  const filtered = useMemo(
    () =>
      followUps
        .filter((f) => {
          if (filter === 'all') return true;
          if (filter === 'overdue') return isOverdue(f.dueDate, f.status) || f.status === 'Missed';
          return f.status === filter;
        })
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [followUps, filter, today]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveName = patientName.trim() || caseId.trim();
    if (!effectiveName || !reason.trim()) return;
    addFollowUp({
      caseId: caseId.trim() || 'DEMO-FU',
      patientName: effectiveName,
      reason: reason.trim(),
      intervalLabel,
      dueDate,
      status: 'Pending',
      doctorNote: doctorNote.trim(),
    });
    setCaseId('');
    setPatientName('');
    setReason('');
    setDoctorNote('');
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1829]">
          <div>
            <div className="text-xs text-slate-500">{isAr ? 'معدل الإنجاز' : 'Completion Rate'}</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {stats.completed}/{followUps.length}
            </div>
          </div>
          <CircularProgress percent={stats.pct} size={52} color="#0d9488" />
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1829]">
          <div className="text-xs text-slate-500">{isAr ? 'متابعات قادمة' : 'Upcoming Pending'}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
            {stats.pending}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">{t.common.localDemoLabel}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1829]">
          <div className="text-xs text-slate-500">{isAr ? 'متأخرة / فائتة' : 'Overdue / Missed'}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {stats.overdue}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">{isAr ? 'تحتاج مراجعة' : 'Requires outreach'}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1829]">
          <div className="text-xs text-slate-500">{isAr ? 'المكتملة' : 'Completed'}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-teal-600 dark:text-teal-400">
            {stats.completed}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">{isAr ? 'تم إغلاقها' : 'Verified closed'}</div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Panel
          title={isAr ? 'إضافة متابعة جديدة' : 'Schedule Follow-up'}
          sub={t.common.localDemoLabel}
        >
          <form onSubmit={handleAdd} className="space-y-3">
            <PatientQuickPicker
              caseId={caseId}
              onChangeCaseId={setCaseId}
              sheetPatients={patients}
              idLabel={isAr ? 'معرّف الحالة (اضغط لاختيار مريض حديث)' : 'Synthetic Case ID (click for recent)'}
              onSelectPatient={(picked) => {
                setCaseId(picked.caseId);
                setPatientName(picked.patientName);
              }}
            />
            {showNames ? (
              <input
                required={!caseId.trim()}
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder={isAr ? 'اسم تجريبي للمريض *' : 'Synthetic patient label *'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              />
            ) : (
              <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                {caseId.trim()
                  ? maskPatientName(patientName, caseId, activeRole, isAr)
                  : isAr
                    ? 'أسماء المرضى مرئية للطبيب فقط — اختر الحالة بالمعرّف.'
                    : 'Patient names are visible to Physician only — select by Case ID.'}
              </div>
            )}
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={isAr ? 'سبب المتابعة *' : 'Follow-up objective *'}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                value={intervalLabel}
                onChange={(e) => {
                  const val = e.target.value;
                  setIntervalLabel(val);
                  const days = val === '1 week' ? 7 : val === '2 weeks' ? 14 : val === '4 weeks' ? 28 : 42;
                  setDueDate(addDaysIso(days));
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="1 week">{isAr ? 'أسبوع واحد' : '1 week'}</option>
                <option value="2 weeks">{isAr ? 'أسبوعان' : '2 weeks'}</option>
                <option value="4 weeks">{isAr ? '4 أسابيع' : '4 weeks'}</option>
                <option value="6 weeks">{isAr ? '6 أسابيع' : '6 weeks'}</option>
              </select>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <textarea
              rows={2}
              value={doctorNote}
              onChange={(e) => setDoctorNote(e.target.value)}
              placeholder={isAr ? 'ملاحظات الطبيب (اختياري)' : 'Physician interval note (optional)'}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              {isAr ? 'إضافة المتابعة' : 'Add Follow-up'}
            </button>
          </form>
        </Panel>

        <Panel
          title={isAr ? 'قائمة المتابعات' : 'Follow-up Queue'}
          action={
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['all', isAr ? 'الكل' : 'All'],
                  ['Pending', isAr ? 'قيد الانتظار' : 'Pending'],
                  ['overdue', isAr ? 'متأخرة' : 'Overdue'],
                  ['Completed', isAr ? 'مكتملة' : 'Completed'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    filter === k
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          }
        >
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Clock className="h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs text-slate-500">
                {isAr ? 'لا توجد متابعات مطابقة.' : 'No follow-ups match the selected filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((f) => {
                const overdue = isOverdue(f.dueDate, f.status) || f.status === 'Missed';
                return (
                  <div
                    key={f.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                      overdue
                        ? 'border-rose-200 bg-rose-50/50 dark:border-rose-900/70 dark:bg-rose-950/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 tabular-nums dark:text-white">
                          {f.dueDate}
                        </span>
                        <span className="text-teal-700 dark:text-teal-400">{f.caseId}</span>
                        {overdue && (
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            · {isAr ? 'متأخرة' : 'Overdue'}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 font-semibold text-slate-800 dark:text-slate-100">
                        {maskPatientName(f.patientName, f.caseId, activeRole, isAr)} — {f.reason}
                      </div>
                      {f.doctorNote && (
                        <div className="mt-0.5 text-[11px] text-slate-500">{f.doctorNote}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateFollowUp(f.id, {
                            status: f.status === 'Completed' ? 'Pending' : 'Completed',
                            completedAt: f.status === 'Completed' ? undefined : new Date().toISOString(),
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                          f.status === 'Completed'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200'
                            : 'border-slate-200 text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {f.status === 'Completed' ? (isAr ? 'مكتمل' : 'Done') : (isAr ? 'إكمال' : 'Mark done')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onGoToScheduling({
                            caseId: f.caseId,
                            patientName: f.patientName,
                            reason: f.reason,
                          })
                        }
                        title="Book appointment"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-teal-500 dark:border-slate-700 dark:text-slate-300"
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFollowUp(f.id)}
                        title={t.common.delete}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-rose-600 dark:border-slate-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
