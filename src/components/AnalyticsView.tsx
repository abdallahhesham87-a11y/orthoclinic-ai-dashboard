import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { SheetRow } from '../lib/api';
import { downloadCsv, downloadJson } from '../utils/export';
import { clean } from '../utils/formatters';
import { escapeHtml } from '../utils/print';
import { CircularProgress, Panel } from './ClinicUI';
import { PrintActionButton } from './PrintButton';

interface AnalyticsViewProps {
  patients: SheetRow[];
  doctors: SheetRow[];
  reports: SheetRow[];
  casesWarning?: string;
}

const TEAL_PALETTE = ['#0d9488', '#2563eb', '#f59e0b', '#e11d48', '#64748b', '#14b8a6'];

function isRedFlagRow(r: SheetRow): boolean {
  const s = String(r['Red Flag Status'] ?? r.Red_Flag_Status ?? '').toLowerCase();
  if (s.includes('yes') || s.includes('flag') || s.includes('urgent') || s.includes('true')) return true;
  if (s.includes('no') || s.includes('clear') || s.includes('none')) return false;
  return /urgent|red flag|cauda equina|compartment|absent distal pulse|open fracture|rupture|weight loss/i.test(
    String(r['Red Flag Details'] ?? r.Red_Flags ?? '')
  );
}

export function AnalyticsView({ patients, doctors, reports, casesWarning }: AnalyticsViewProps) {
  const { isAr, t } = useLanguage();
  const { appointments, followUps } = useWorkspace();
  const [regionFilter, setRegionFilter] = useState('All');

  const regions = useMemo(
    () => [
      'All',
      ...Array.from(new Set(patients.map((p) => clean(p.Anatomical_Region, 'Unspecified')))).sort(),
    ],
    [patients]
  );

  const filteredPatients = useMemo(
    () =>
      regionFilter === 'All'
        ? patients
        : patients.filter((p) => clean(p.Anatomical_Region, 'Unspecified') === regionFilter),
    [patients, regionFilter]
  );

  const conditionData = useMemo(() => {
    const map = new Map<string, number>();
    filteredPatients.forEach((p) => {
      const k = clean(p.Diagnosis || p.Primary_Diagnosis, 'Unspecified');
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [filteredPatients]);

  const regionData = useMemo(() => {
    const map = new Map<string, number>();
    patients.forEach((p) => {
      const k = clean(p.Anatomical_Region, 'Unspecified');
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [patients]);

  const riskData = useMemo(() => {
    const red = filteredPatients.filter(isRedFlagRow).length;
    const nonRed = filteredPatients.length - red;
    return [
      { name: isAr ? 'علامة حمراء' : 'Red-flag flagged', value: red, color: '#e11d48' },
      { name: isAr ? 'بدون علامة حمراء' : 'Non-red flag', value: nonRed, color: '#0d9488' },
    ];
  }, [filteredPatients, isAr]);

  const soapStatusData = useMemo(() => {
    let reviewed = 0;
    let pending = 0;
    reports.forEach((r) => {
      const st = String(r.Review_Status ?? '').toLowerCase();
      if (st.includes('signed') || st.includes('reviewed')) reviewed += 1;
      else pending += 1;
    });
    return [
      { name: isAr ? 'مراجَعة تجريبيًا' : 'Demo reviewed', value: reviewed, color: '#0d9488' },
      { name: isAr ? 'بانتظار الطبيب' : 'Pending review', value: pending, color: '#f59e0b' },
    ];
  }, [reports, isAr]);

  const apptStats = useMemo(() => {
    const counts = new Map<string, number>();
    appointments.forEach((a) => counts.set(a.status, (counts.get(a.status) || 0) + 1));
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [appointments]);

  const followUpPct = followUps.length
    ? (followUps.filter((f) => f.status === 'Completed').length / followUps.length) * 100
    : 0;

  const exportSummary = () => {
    downloadJson('orthoclinic-analytics-summary.json', {
      generatedAt: new Date().toISOString(),
      syntheticNotice: 'Academic synthetic demonstration metrics only.',
      regionFilter,
      totals: {
        cases: filteredPatients.length,
        doctorAssessments: doctors.length,
        soapReports: reports.length,
        appointmentsLocal: appointments.length,
        followUpsLocal: followUps.length,
      },
      conditionDistribution: conditionData,
      regionDistribution: regionData,
      riskDistribution: riskData,
      soapStatus: soapStatusData,
      appointmentStatusLocal: apptStats,
    });
  };

  return (
    <div className="space-y-5">
      {casesWarning && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
          {casesWarning}
        </div>
      )}

      {/* Toolbar */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0d1829]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            {isAr ? 'تصفية المنطقة:' : 'Region filter:'}
          </span>
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            {regions.map((r) => (
              <option key={r} value={r}>
                {r === 'All' ? t.common.all : r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadCsv('orthoclinic-cases.csv', filteredPatients)}
            disabled={filteredPatients.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            {t.common.exportCsv}
          </button>
          <button
            type="button"
            onClick={exportSummary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            {t.common.exportJson}
          </button>
          <PrintActionButton
            label={t.common.print}
            title={isAr ? 'تقرير التحليلات والمؤشرات' : 'OrthoClinic AI — Analytics Summary'}
            subtitle={`Region filter: ${regionFilter} · ${filteredPatients.length} synthetic cases`}
            filename="orthoclinic-analytics-report"
            getBodyHtml={() => `
              <div class="grid-4" style="margin-bottom:14px;">
                <div class="kpi"><div class="kpi-label">Synthetic Cases</div><div class="kpi-value">${filteredPatients.length}</div></div>
                <div class="kpi"><div class="kpi-label">Doctor Assessments</div><div class="kpi-value">${doctors.length}</div></div>
                <div class="kpi"><div class="kpi-label">SOAP Reports</div><div class="kpi-value">${reports.length}</div></div>
                <div class="kpi"><div class="kpi-label">Follow-up Completion</div><div class="kpi-value">${followUpPct.toFixed(0)}%</div></div>
              </div>
              <div class="grid-2">
                <div>
                  <h3>Cases by Orthopedic Condition</h3>
                  <table><thead><tr><th>Condition</th><th>Cases</th></tr></thead><tbody>
                    ${conditionData.length ? conditionData.map((r) => `<tr><td>${escapeHtml(r.name)}</td><td>${r.count}</td></tr>`).join('') : '<tr><td colspan="2">No case records loaded.</td></tr>'}
                  </tbody></table>
                </div>
                <div>
                  <h3>Cases by Anatomical Region</h3>
                  <table><thead><tr><th>Region</th><th>Cases</th></tr></thead><tbody>
                    ${regionData.length ? regionData.map((r) => `<tr><td>${escapeHtml(r.name)}</td><td>${r.count}</td></tr>`).join('') : '<tr><td colspan="2">No case records loaded.</td></tr>'}
                  </tbody></table>
                </div>
              </div>
              <div class="grid-2" style="margin-top:8px;">
                <div>
                  <h3>Clinical Risk Distribution</h3>
                  <table><thead><tr><th>Status</th><th>Cases</th></tr></thead><tbody>
                    ${riskData.map((r) => `<tr><td>${escapeHtml(r.name)}</td><td>${r.value}</td></tr>`).join('')}
                  </tbody></table>
                </div>
                <div>
                  <h3>SOAP Review Status</h3>
                  <table><thead><tr><th>Status</th><th>Reports</th></tr></thead><tbody>
                    ${soapStatusData.map((r) => `<tr><td>${escapeHtml(r.name)}</td><td>${r.value}</td></tr>`).join('')}
                  </tbody></table>
                </div>
              </div>
            `}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title={isAr ? 'توزيع الحالات حسب التشخيص' : 'Cases by Orthopedic Condition'}
          sub={`${filteredPatients.length} ${isAr ? 'حالة اصطناعية' : 'synthetic cases'}`}
        >
          {conditionData.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{t.common.noRecords}</p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={conditionData.slice(0, 8)} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={150}
                    tick={{ fontSize: 10.5, fill: '#475569' }}
                    tickFormatter={(v: string) => (v.length > 24 ? `${v.slice(0, 23)}…` : v)}
                  />
                  <Tooltip />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                    {conditionData.slice(0, 8).map((entry, idx) => (
                      <Cell key={entry.name} fill={TEAL_PALETTE[idx % TEAL_PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel
          title={isAr ? 'التوزيع حسب المنطقة التشريحية' : 'Anatomical Region Distribution'}
          sub={`${regionData.length} ${isAr ? 'مناطق' : 'regions'}`}
        >
          {regionData.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{t.common.noRecords}</p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionData} margin={{ top: 10, right: 16, left: -12, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: '#64748b' }} interval={0} angle={-18} textAnchor="end" height={50} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0d9488" radius={[6, 6, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title={isAr ? 'توزيع المخاطر السريرية' : 'Clinical Risk Distribution'}>
          {filteredPatients.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{t.common.noRecords}</p>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-6">
              <div className="h-52 w-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={riskData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3}>
                      {riskData.map((d) => (
                        <Cell key={d.name} fill={d.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 text-xs">
                {riskData.map((d) => (
                  <div key={d.name} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                    <span className="text-slate-600 dark:text-slate-300">{d.name}</span>
                    <b className="tabular-nums text-slate-900 dark:text-white">{d.value}</b>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>

        <Panel title={isAr ? 'حالة تقارير SOAP والمتابعات' : 'SOAP Review & Follow-up Status'}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col items-center justify-center rounded-xl bg-slate-50 p-4 dark:bg-slate-900/70">
              <div className="h-40 w-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={soapStatusData} dataKey="value" nameKey="name" innerRadius={38} outerRadius={62}>
                      {soapStatusData.map((d) => (
                        <Cell key={d.name} fill={d.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                {reports.length} {isAr ? 'تقارير SOAP' : 'SOAP reports'}
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl bg-slate-50 p-4 dark:bg-slate-900/70">
              <CircularProgress percent={followUpPct} size={96} stroke={8} color="#0d9488" />
              <div className="mt-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isAr ? 'نسبة إنجاز المتابعات المحلية' : 'Follow-up completion (local)'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {followUps.filter((f) => f.status === 'Completed').length}/{followUps.length} · {appointments.length} {isAr ? 'موعد' : 'appts'}
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
