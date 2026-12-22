import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  MessageCircle,
  Plus,
  QrCode,
  Trash2,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import {
  useWorkspace,
  type AppointmentItem,
  type AppointmentStatus,
} from '../context/WorkspaceContext';
import type { SheetRow } from '../lib/api';
import { canViewPatientName, maskPatientName } from '../utils/permissions';
import { Panel } from './ClinicUI';
import { PatientQuickPicker } from './PatientQuickPicker';
import { QrCodeModal } from './QrCodeModal';

interface SchedulingViewProps {
  patients: SheetRow[];
  prefill?: { caseId: string; patientName: string; reason?: string } | null;
  onClearPrefill?: () => void;
}

const SUGGESTED_SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '13:00', '14:00', '15:00', '16:00'];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function SchedulingView({ patients, prefill, onClearPrefill }: SchedulingViewProps) {
  const { isAr, t } = useLanguage();
  const { activeRole } = useClinic();
  const { appointments, addAppointment, updateAppointment, deleteAppointment } = useWorkspace();
  const showNames = canViewPatientName(activeRole);

  const [calMode, setCalMode] = useState<'day' | 'week' | 'month'>('week');
  const [focusDate, setFocusDate] = useState(todayIso);
  const [qrTarget, setQrTarget] = useState<AppointmentItem | null>(null);

  // Create form
  const [caseId, setCaseId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [doctor, setDoctor] = useState('Dr. Demo Orthopedic');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(todayIso);
  const [time, setTime] = useState('10:00');
  const [durationMin, setDurationMin] = useState(30);
  const [notes, setNotes] = useState('');
  const [formMsg, setFormMsg] = useState('');

  // WhatsApp handoff composer state (never claims auto-sent!)
  const [waTarget, setWaTarget] = useState<AppointmentItem | null>(null);

  useEffect(() => {
    if (!prefill) return;
    setCaseId(prefill.caseId || '');
    setPatientName(prefill.patientName || '');
    if (prefill.reason) setReason(prefill.reason);
    onClearPrefill?.();
  }, [prefill, onClearPrefill]);

  const conflict = useMemo(
    () =>
      appointments.find(
        (a) =>
          a.status !== 'Cancelled' &&
          a.date === date &&
          a.time === time &&
          a.doctor.trim().toLowerCase() === doctor.trim().toLowerCase()
      ),
    [appointments, date, time, doctor]
  );

  const openSlotsForDate = useMemo(() => {
    const taken = new Set(
      appointments
        .filter(
          (a) =>
            a.status !== 'Cancelled' &&
            a.date === date &&
            a.doctor.trim().toLowerCase() === doctor.trim().toLowerCase()
        )
        .map((a) => a.time)
    );
    return SUGGESTED_SLOTS.filter((slot) => !taken.has(slot));
  }, [appointments, date, doctor]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveName = patientName.trim() || caseId.trim();
    if (!effectiveName || !reason.trim()) return;
    if (conflict) {
      setFormMsg(
        isAr
          ? `تعارض في الموعد: الطبيب لديه حجز في ${conflict.date} الساعة ${conflict.time}.`
          : `Schedule conflict: ${doctor} is already booked at ${conflict.date} ${conflict.time}.`
      );
      return;
    }
    addAppointment({
      caseId: caseId.trim() || 'DEMO-WALKIN',
      patientName: effectiveName,
      phone: phone.trim(),
      doctor: doctor.trim() || 'Dr. Demo Orthopedic',
      reason: reason.trim(),
      date,
      time,
      durationMin,
      status: 'Scheduled',
      notes: notes.trim(),
    });
    setCaseId('');
    setPatientName('');
    setPhone('');
    setReason('');
    setNotes('');
    setFormMsg(isAr ? 'تم حفظ الموعد محليًا في المتصفح.' : 'Appointment saved in browser-local demo schedule.');
  };

  const visibleAppointments = useMemo(() => {
    const focus = new Date(`${focusDate}T00:00:00`);
    return appointments
      .filter((a) => {
        const d = new Date(`${a.date}T00:00:00`);
        if (Number.isNaN(d.getTime()) || Number.isNaN(focus.getTime())) return true;
        if (calMode === 'day') return a.date === focusDate;
        if (calMode === 'week') {
          const diffDays = Math.abs((d.getTime() - focus.getTime()) / 86_400_000);
          return diffDays <= 7;
        }
        return d.getMonth() === focus.getMonth() && d.getFullYear() === focus.getFullYear();
      })
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [appointments, calMode, focusDate]);

  const buildWhatsAppLink = (a: AppointmentItem): string => {
    const digits = a.phone.replace(/[^\d]/g, '');
    const msg = isAr
      ? `تذكير موعد تجريبي — OrthoClinic AI\nالمرجع: ${a.caseId}\nالتاريخ: ${a.date} الساعة ${a.time}\nيرجى التواصل مع العيادة للتأكيد أو التعديل. (رسالة عرض تجريبي، لا تتضمن تفاصيل طبية)`
      : `OrthoClinic AI (Demo Reminder)\nRef: ${a.caseId}\nDate: ${a.date} at ${a.time}\nPlease contact the clinic to confirm or reschedule. (No medical details included.)`;
    return digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
        <b>{isAr ? 'تخزين محلي تجريبي:' : 'Browser-local prototype schedule:'}</b>{' '}
        {isAr
          ? 'تُحفظ المواعيد داخل متصفحك فقط ولا تُزامن تلقائيًا مع خادم خارجي. المزامنة المشتركة تتطلب قاعدة بيانات خلفية.'
          : 'Appointments are persisted in this browser only. Shared multi-staff scheduling requires a backend database.'}
      </div>

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* New appointment form */}
        <Panel
          title={isAr ? 'إنشاء موعد جديد' : 'Book Synthetic Appointment'}
          sub={t.common.localDemoLabel}
        >
          <form onSubmit={handleCreate} className="space-y-3">
            <PatientQuickPicker
              caseId={caseId}
              onChangeCaseId={setCaseId}
              sheetPatients={patients}
              idLabel={isAr ? 'ربط بمعرّف حالة أو تحميل مريض' : 'Link Case ID or load patient'}
              onSelectPatient={(picked) => {
                setCaseId(picked.caseId);
                setPatientName(picked.patientName);
                if (picked.phone) setPhone(picked.phone);
              }}
            />

            {showNames ? (
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isAr ? 'اسم تجريبي للمريض *' : 'Synthetic patient label *'}
                </span>
                <input
                  required={!caseId.trim()}
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder={isAr ? 'مثال: Demo Patient A' : 'e.g., Demo Patient A'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            ) : (
              <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                {caseId.trim()
                  ? maskPatientName(patientName, caseId, activeRole, isAr)
                  : isAr
                    ? 'أسماء المرضى مرئية للطبيب فقط — اختر المريض بالمعرّف.'
                    : 'Patient names are visible to Physician only — select by Case ID.'}
              </div>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isAr ? 'هاتف (اختياري)' : 'Phone (optional)'}
                </span>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+2010..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isAr ? 'الطبيب' : 'Doctor'}
                </span>
                <input
                  value={doctor}
                  onChange={(e) => setDoctor(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {isAr ? 'سبب الزيارة *' : 'Visit reason *'}
              </span>
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={isAr ? 'تقييم مبدئي / متابعة…' : 'Initial ortho consult / follow-up…'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
              />
            </label>

            <div className="grid gap-2.5 sm:grid-cols-3">
              <label className="block sm:col-span-1">
                <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isAr ? 'التاريخ' : 'Date'}
                </span>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isAr ? 'الوقت' : 'Time'}
                </span>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {isAr ? 'المدة (د)' : 'Min'}
                </span>
                <input
                  type="number"
                  min={15}
                  max={120}
                  step={15}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value) || 30)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs tabular-nums outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            {conflict && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-[11px] text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {isAr ? 'هذا الوقت محجوز بالفعل لهذا الطبيب.' : 'Conflict detected: slot already booked for this doctor.'}
                </span>
              </div>
            )}

            <div>
              <div className="mb-1 text-[10px] font-medium text-slate-500">
                {isAr ? 'أوقات متاحة مقترحة:' : 'Suggested open slots:'}
              </div>
              <div className="flex flex-wrap gap-1">
                {openSlotsForDate.slice(0, 6).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setTime(slot)}
                    className={`rounded-md border px-2 py-1 text-[10px] font-medium tabular-nums transition ${
                      time === slot
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-200 text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              {isAr ? 'إضافة الموعد' : 'Schedule Appointment'}
            </button>

            {formMsg && (
              <p role="status" className="text-[11px] text-teal-700 dark:text-teal-300">
                {formMsg}
              </p>
            )}
          </form>
        </Panel>

        {/* Calendar list view */}
        <Panel
          title={isAr ? 'جدول المواعيد' : 'Clinic Schedule'}
          sub={`${visibleAppointments.length} ${isAr ? 'موعد معروض' : 'appointments in view'}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={focusDate}
                onChange={(e) => setFocusDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
              />
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-900">
                {(['day', 'week', 'month'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCalMode(m)}
                    className={`rounded-md px-2.5 py-1 font-semibold capitalize transition ${
                      calMode === m
                        ? 'bg-white text-teal-700 shadow-xs dark:bg-slate-800 dark:text-teal-300'
                        : 'text-slate-500'
                    }`}
                  >
                    {m === 'day' ? (isAr ? 'يومي' : 'Day') : m === 'week' ? (isAr ? 'أسبوعي' : 'Week') : (isAr ? 'شهري' : 'Month')}
                  </button>
                ))}
              </div>
            </div>
          }
        >
          {visibleAppointments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <CalendarDays className="h-9 w-9 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'لا توجد مواعيد مجدولة في هذه الفترة. أنشئ أول موعد تجريبي من النموذج.'
                  : 'No appointments in this range yet. Add a synthetic appointment on the left.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleAppointments.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-slate-900 tabular-nums dark:text-white">
                        {a.date} · {a.time}
                      </span>
                      <span className="text-[11px] text-teal-700 dark:text-teal-400">{a.caseId}</span>
                      <span className="text-[11px] text-slate-500">{a.durationMin}m</span>
                    </div>
                    <div className="mt-1 font-semibold text-slate-800 dark:text-slate-100">
                      {maskPatientName(a.patientName, a.caseId, activeRole, isAr)} — {a.reason}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{a.doctor}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={a.status}
                      onChange={(e) =>
                        updateAppointment(a.id, { status: e.target.value as AppointmentStatus })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium dark:border-slate-700 dark:bg-slate-900"
                    >
                      {(['Scheduled', 'Confirmed', 'Completed', 'Cancelled', 'No-show'] as const).map(
                        (s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        )
                      )}
                    </select>
                    <button
                      type="button"
                      onClick={() => setQrTarget(a)}
                      title="QR pass"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setWaTarget(a)}
                      title="WhatsApp handoff"
                      className="rounded-lg border border-slate-200 p-1.5 text-emerald-700 hover:border-emerald-500 dark:border-slate-700 dark:text-emerald-400"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAppointment(a.id)}
                      title={t.common.delete}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-rose-400 hover:text-rose-600 dark:border-slate-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {waTarget && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs dark:border-emerald-900/70 dark:bg-emerald-950/25">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    {isAr ? 'تحضير رابط تذكير عبر واتساب (خارجي)' : 'WhatsApp Reminder Handoff (External)'}
                  </div>
                  <p className="mt-1 leading-5 text-emerald-800 dark:text-emerald-300">
                    {isAr
                      ? 'لا يتم الإرسال التلقائي من هذا التطبيق. الإرسال الآلي وتأكيد التسليم يتطلبان ربط WhatsApp Business API. يفتح الرابط أدناه مسودة غير طبية في واتساب للمراجعة اليدوية.'
                      : 'Automated sending and delivery tracking require WhatsApp Business API credentials. The link below opens a non-clinical draft in WhatsApp for manual review — this app does NOT claim the message was delivered.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWaTarget(null)}
                  className="text-xs font-semibold text-emerald-900 underline dark:text-emerald-200"
                >
                  {t.common.close}
                </button>
              </div>
              <a
                href={buildWhatsAppLink(waTarget)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 font-semibold text-white hover:bg-emerald-800"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                {isAr ? 'فتح المسودة في واتساب' : 'Open draft in WhatsApp'} ↗
              </a>
            </div>
          )}
        </Panel>
      </div>

      <QrCodeModal
        open={Boolean(qrTarget)}
        title={qrTarget ? `${isAr ? 'تذكرة موعد' : 'Appointment Pass'} · ${qrTarget.caseId}` : ''}
        referenceId={qrTarget?.id || ''}
        value={qrTarget ? `ORTHOCLINIC-APPT:${qrTarget.id}:${qrTarget.caseId}:${qrTarget.date}` : ''}
        subtitle={qrTarget ? `${qrTarget.date} ${qrTarget.time}` : undefined}
        onClose={() => setQrTarget(null)}
      />
    </div>
  );
}
