import { useMemo, useState } from 'react';
import {
  Activity,
  FlaskConical,
  HeartPulse,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import type { BloodWorkEntry } from '../types/clinic';
import { escapeHtml } from '../utils/print';
import { PrintActionButton } from './PrintButton';

interface VitalsLabsTabProps {
  patientId: string;
  patientLabel: string;
}

const LAB_PRESETS: Array<{ testName: string; unit: string; referenceRange: string }> = [
  { testName: 'CBC — Hemoglobin', unit: 'g/dL', referenceRange: '12.0–17.0' },
  { testName: 'ESR (1st hr)', unit: 'mm/hr', referenceRange: '< 20' },
  { testName: 'CRP (C-Reactive Protein)', unit: 'mg/L', referenceRange: '< 5.0' },
  { testName: 'Vitamin D (25-OH)', unit: 'ng/mL', referenceRange: '30–100' },
  { testName: 'Serum Uric Acid', unit: 'mg/dL', referenceRange: '3.5–7.2' },
  { testName: 'HbA1c', unit: '%', referenceRange: '< 5.7' },
  { testName: 'Serum Creatinine', unit: 'mg/dL', referenceRange: '0.6–1.2' },
  { testName: 'Serum Calcium', unit: 'mg/dL', referenceRange: '8.5–10.5' },
  { testName: 'Rheumatoid Factor (RF)', unit: 'IU/mL', referenceRange: '< 14' },
  { testName: 'INR / Coagulation', unit: 'ratio', referenceRange: '0.8–1.2' },
];

function computeBmi(weightKg: string, heightCm: string): string {
  const w = Number(weightKg);
  const h = Number(heightCm) / 100;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return '—';
  return (w / (h * h)).toFixed(1);
}

export function VitalsLabsTab({ patientId, patientLabel }: VitalsLabsTabProps) {
  const { isAr } = useLanguage();
  const { patientClinicals, addVitalSign, deleteVitalSign, addBloodWork, deleteBloodWork } =
    useClinic();

  const data = patientClinicals[patientId] ?? { vitals: [], labs: [] };

  // Vital signs form
  const [bpSys, setBpSys] = useState('');
  const [bpDia, setBpDia] = useState('');
  const [hr, setHr] = useState('');
  const [temp, setTemp] = useState('');
  const [rr, setRr] = useState('');
  const [spo2, setSpo2] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [painScore, setPainScore] = useState('');
  const [vitNotes, setVitNotes] = useState('');

  // Blood work form
  const [labDate, setLabDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [testName, setTestName] = useState('');
  const [labValue, setLabValue] = useState('');
  const [labUnit, setLabUnit] = useState('');
  const [refRange, setRefRange] = useState('');
  const [labStatus, setLabStatus] = useState<BloodWorkEntry['status']>('Normal');
  const [labNotes, setLabNotes] = useState('');

  const handleAddVital = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bpSys && !hr && !temp && !spo2 && !weightKg && !painScore) return;
    addVitalSign(patientId, {
      recordedAt: new Date().toISOString().slice(0, 16),
      bpSystolic: bpSys.trim(),
      bpDiastolic: bpDia.trim(),
      heartRate: hr.trim(),
      temperature: temp.trim(),
      respiratoryRate: rr.trim(),
      spo2: spo2.trim(),
      weightKg: weightKg.trim(),
      heightCm: heightCm.trim(),
      painScore: painScore.trim(),
      notes: vitNotes.trim(),
    });
    setBpSys('');
    setBpDia('');
    setHr('');
    setTemp('');
    setRr('');
    setSpo2('');
    setPainScore('');
    setVitNotes('');
  };

  const handleAddLab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testName.trim() || !labValue.trim()) return;
    addBloodWork(patientId, {
      date: labDate,
      testName: testName.trim(),
      value: labValue.trim(),
      unit: labUnit.trim(),
      referenceRange: refRange.trim(),
      status: labStatus,
      notes: labNotes.trim(),
    });
    setTestName('');
    setLabValue('');
    setLabUnit('');
    setRefRange('');
    setLabNotes('');
  };

  const chartData = useMemo(
    () =>
      [...data.vitals]
        .reverse()
        .map((v) => ({
          label: v.recordedAt.replace('T', ' ').slice(5, 16),
          systolic: v.bpSystolic ? Number(v.bpSystolic) : null,
          hr: v.heartRate ? Number(v.heartRate) : null,
          pain: v.painScore ? Number(v.painScore) : null,
        })),
    [data.vitals]
  );

  const buildPrintHtml = () => {
    const vitRows = data.vitals
      .map(
        (v) => `<tr>
          <td>${escapeHtml(v.recordedAt.replace('T', ' '))}</td>
          <td>${escapeHtml(v.bpSystolic && v.bpDiastolic ? `${v.bpSystolic}/${v.bpDiastolic}` : '—')}</td>
          <td>${escapeHtml(v.heartRate || '—')}</td>
          <td>${escapeHtml(v.temperature || '—')}</td>
          <td>${escapeHtml(v.spo2 ? `${v.spo2}%` : '—')}</td>
          <td>${escapeHtml(computeBmi(v.weightKg, v.heightCm))}</td>
          <td>${escapeHtml(v.painScore ? `${v.painScore}/10` : '—')}</td>
          <td>${escapeHtml(v.notes || '—')}</td>
        </tr>`
      )
      .join('');
    const labRows = data.labs
      .map(
        (l) => `<tr>
          <td>${escapeHtml(l.date)}</td>
          <td><strong>${escapeHtml(l.testName)}</strong></td>
          <td>${escapeHtml(l.value)} ${escapeHtml(l.unit)}</td>
          <td>${escapeHtml(l.referenceRange || '—')}</td>
          <td>${escapeHtml(l.status)}</td>
          <td>${escapeHtml(l.notes || '—')}</td>
        </tr>`
      )
      .join('');

    return `
      <h3>Vital Signs History (${escapeHtml(patientLabel)})</h3>
      <table>
        <thead><tr><th>Date</th><th>BP</th><th>HR</th><th>Temp</th><th>SpO2</th><th>BMI</th><th>Pain</th><th>Notes</th></tr></thead>
        <tbody>${vitRows || '<tr><td colspan="8">No vital signs recorded.</td></tr>'}</tbody>
      </table>
      <h3 style="margin-top:14px;">Blood Work & Lab Results</h3>
      <table>
        <thead><tr><th>Date</th><th>Test</th><th>Result</th><th>Reference</th><th>Status</th><th>Notes</th></tr></thead>
        <tbody>${labRows || '<tr><td colspan="6">No blood work recorded.</td></tr>'}</tbody>
      </table>
    `;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {isAr
            ? 'سجل العلامات الحيوية وتحاليل الدم (تخزين تجريبي محلي في المتصفح).'
            : 'Vital signs & blood work tracker (browser-local synthetic demo data).'}
        </div>
        <PrintActionButton
          label={isAr ? 'طباعة التقرير / PDF' : 'Print Vitals & Labs'}
          title={`Vitals & Blood Work — ${patientLabel}`}
          subtitle={`Patient ID: ${patientId}`}
          filename={`vitals-labs-${patientId}`}
          getBodyHtml={buildPrintHtml}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
        />
      </div>

      {/* Vital Signs Section */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
          <HeartPulse className="h-4 w-4 text-rose-500" />
          {isAr ? 'العلامات الحيوية' : 'Vital Signs'}
        </div>

        <form onSubmit={handleAddVital} className="grid gap-2 sm:grid-cols-4 lg:grid-cols-5">
          <input
            type="number"
            placeholder="BP Sys (mmHg)"
            value={bpSys}
            onChange={(e) => setBpSys(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            placeholder="BP Dia (mmHg)"
            value={bpDia}
            onChange={(e) => setBpDia(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            placeholder="HR (bpm)"
            value={hr}
            onChange={(e) => setHr(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            step="0.1"
            placeholder="Temp (°C)"
            value={temp}
            onChange={(e) => setTemp(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            placeholder="RR (/min)"
            value={rr}
            onChange={(e) => setRr(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            placeholder="SpO2 (%)"
            value={spo2}
            onChange={(e) => setSpo2(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            step="0.1"
            placeholder="Weight (kg)"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            placeholder="Height (cm)"
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            min={0}
            max={10}
            placeholder="Pain VAS (0–10)"
            value={painScore}
            onChange={(e) => setPainScore(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {isAr ? 'تسجيل' : 'Log Vitals'}
          </button>
          <input
            placeholder={isAr ? 'ملاحظات (اختياري)…' : 'Notes (optional)…'}
            value={vitNotes}
            onChange={(e) => setVitNotes(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 sm:col-span-4 lg:col-span-5 dark:border-slate-700 dark:bg-slate-950"
          />
        </form>

        {chartData.length >= 2 && (
          <div className="mt-4 h-44 w-full rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-950/60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 16, left: -18, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '0.75rem',
                    border: '1px solid #334155',
                    background: '#0f172a',
                    color: '#f1f5f9',
                    fontSize: '11px',
                  }}
                />
                <Line type="monotone" dataKey="systolic" name="BP Sys" stroke="#14b8a6" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                <Line type="monotone" dataKey="hr" name="HR (bpm)" stroke="#38bdf8" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                <Line type="monotone" dataKey="pain" name="Pain (0-10)" stroke="#f43f5e" strokeWidth={2} dot={{ r: 3 }} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="mt-3 overflow-x-auto">
          {data.vitals.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-500">
              {isAr ? 'لا توجد قراءات حيوية مسجلة بعد.' : 'No vital signs logged yet.'}
            </p>
          ) : (
            <table className="min-w-full text-start text-xs">
              <thead className="text-[11px] text-slate-500">
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="py-1.5 pe-2 text-start">Time</th>
                  <th className="py-1.5 pe-2 text-start">BP</th>
                  <th className="py-1.5 pe-2 text-start">HR</th>
                  <th className="py-1.5 pe-2 text-start">Temp</th>
                  <th className="py-1.5 pe-2 text-start">SpO2</th>
                  <th className="py-1.5 pe-2 text-start">BMI</th>
                  <th className="py-1.5 pe-2 text-start">Pain</th>
                  <th className="py-1.5 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800/70">
                {data.vitals.map((v) => (
                  <tr key={v.id}>
                    <td className="py-2 pe-2 text-[11px] text-slate-500">{v.recordedAt.replace('T', ' ')}</td>
                    <td className="py-2 pe-2 font-semibold">{v.bpSystolic && v.bpDiastolic ? `${v.bpSystolic}/${v.bpDiastolic}` : '—'}</td>
                    <td className="py-2 pe-2">{v.heartRate || '—'}</td>
                    <td className="py-2 pe-2">{v.temperature ? `${v.temperature}°C` : '—'}</td>
                    <td className="py-2 pe-2">{v.spo2 ? `${v.spo2}%` : '—'}</td>
                    <td className="py-2 pe-2">{computeBmi(v.weightKg, v.heightCm)}</td>
                    <td className="py-2 pe-2 font-semibold text-rose-500">{v.painScore ? `${v.painScore}/10` : '—'}</td>
                    <td className="py-2 text-end">
                      <button
                        type="button"
                        onClick={() => deleteVitalSign(patientId, v.id)}
                        aria-label="Remove vital sign"
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Blood Work & Labs Section */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
          <FlaskConical className="h-4 w-4 text-teal-500" />
          {isAr ? 'تحاليل الدم والفحوصات المخبرية' : 'Blood Work & Lab Results'}
        </div>

        <div className="mb-3 flex flex-wrap gap-1.5">
          {LAB_PRESETS.map((preset) => (
            <button
              key={preset.testName}
              type="button"
              onClick={() => {
                setTestName(preset.testName);
                setLabUnit(preset.unit);
                setRefRange(preset.referenceRange);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
            >
              + {preset.testName}
            </button>
          ))}
        </div>

        <form onSubmit={handleAddLab} className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <input
            type="date"
            value={labDate}
            onChange={(e) => setLabDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            required
            placeholder="Test name *"
            value={testName}
            onChange={(e) => setTestName(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            required
            placeholder="Result *"
            value={labValue}
            onChange={(e) => setLabValue(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            placeholder="Unit (e.g., mg/L)"
            value={labUnit}
            onChange={(e) => setLabUnit(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            placeholder="Reference range"
            value={refRange}
            onChange={(e) => setRefRange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <select
            value={labStatus}
            onChange={(e) => setLabStatus(e.target.value as BloodWorkEntry['status'])}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="Normal">Normal</option>
            <option value="High">High</option>
            <option value="Low">Low</option>
            <option value="Pending">Pending</option>
          </select>
          <input
            placeholder={isAr ? 'ملاحظات سريرية…' : 'Notes (optional)…'}
            value={labNotes}
            onChange={(e) => setLabNotes(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500 sm:col-span-2 lg:col-span-5 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {isAr ? 'إضافة تحليل' : 'Add Lab'}
          </button>
        </form>

        <div className="mt-3 overflow-x-auto">
          {data.labs.length === 0 ? (
            <div className="flex flex-col items-center py-4 text-xs text-slate-500">
              <Activity className="mb-1 h-5 w-5 opacity-40" />
              {isAr ? 'لا توجد نتائج تحاليل مسجلة بعد.' : 'No blood work results logged yet.'}
            </div>
          ) : (
            <table className="min-w-full text-start text-xs">
              <thead className="text-[11px] text-slate-500">
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="py-1.5 pe-2 text-start">Date</th>
                  <th className="py-1.5 pe-2 text-start">Test</th>
                  <th className="py-1.5 pe-2 text-start">Value</th>
                  <th className="py-1.5 pe-2 text-start">Ref</th>
                  <th className="py-1.5 pe-2 text-start">Status</th>
                  <th className="py-1.5 text-end" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800/70">
                {data.labs.map((l) => {
                  const statusTone =
                    l.status === 'High'
                      ? 'text-rose-600 dark:text-rose-400 font-bold'
                      : l.status === 'Low'
                        ? 'text-amber-600 dark:text-amber-400 font-bold'
                        : l.status === 'Normal'
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-slate-500';
                  return (
                    <tr key={l.id}>
                      <td className="py-2 pe-2 text-[11px] text-slate-500">{l.date}</td>
                      <td className="py-2 pe-2 font-semibold text-slate-900 dark:text-white">{l.testName}</td>
                      <td className="py-2 pe-2 font-mono">{l.value} {l.unit}</td>
                      <td className="py-2 pe-2 text-slate-500">{l.referenceRange || '—'}</td>
                      <td className={`py-2 pe-2 ${statusTone}`}>{l.status}</td>
                      <td className="py-2 text-end">
                        <button
                          type="button"
                          onClick={() => deleteBloodWork(patientId, l.id)}
                          aria-label="Remove lab result"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
