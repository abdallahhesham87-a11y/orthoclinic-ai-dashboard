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
import {
  hasSmallNonZeroGroup,
  hasStructuredField,
  MIN_GROUP_SIZE,
  SUPPRESSED_LABEL,
  suppressSmallNamedCounts,
  UNAVAILABLE_KPI_METRICS,
} from '../utils/privacy';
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

  const hasStructuredRegions = useMemo(
    () => hasStructuredField(patients, 'Anatomical_Region'),
    [patients]
  );

  const regions = useMemo(() => {
    if (!hasStructuredRegions) return ['All'];
    return [
      'All',
      ...Array.from(
        new Set(patients.map((p) => clean(p.Anatomical_Region, 'Unspecified')))
      ).sort(),
    ];
  }, [patients, hasStructuredRegions]);

  const effectiveRegionFilter = hasStructuredRegions ? regionFilter : 'All';

  const filteredPatients = useMemo(
    () =>
      effectiveRegionFilter === 'All'
        ? patients
        : patients.filter((p) => clean(p.Anatomical_Region, 'Unspecified') === effectiveRegionFilter),
    [patients, effectiveRegionFilter]
  );

  const conditionResult = useMemo(() => {
    const map = new Map<string, number>();
    filteredPatients.forEach((p) => {
      const k = clean(p.Diagnosis || p.Primary_Diagnosis, 'Unspecified');
      map.set(k, (map.get(k) || 0) + 1);
    });
    const raw = Array.from(map.entries()).map(([name, count]) => ({ name, count }));
    return suppressSmallNamedCounts(raw);
  }, [filteredPatients]);
  const conditionData = conditionResult.items;

  const regionResult = useMemo(() => {
    if (!hasStructuredRegions) return { items: [], suppressedCount: 0, suppressedGroups: 0 };
    const map = new Map<string, number>();
    patients.forEach((p) => {
      const k = clean(p.Anatomical_Region, 'Unspecified');
      map.set(k, (map.get(k) || 0) + 1);
    });
    const raw = Array.from(map.entries()).map(([name, count]) => ({ name, count }));
    return suppressSmallNamedCounts(raw);
  }, [patients, hasStructuredRegions]);
  const regionData = regionResult.items;

  const riskSummary = useMemo(() => {
    const red = filteredPatients.filter(isRedFlagRow).length;
    const nonRed = filteredPatients.length - red;
    const suppressed = hasSmallNonZeroGroup([red, nonRed]);
    return {
      suppressed,
      total: filteredPatients.length,
      items: [
        { name: isAr ? 'علامة حمراء' : 'Red-flag flagged', value: red, color: '#e11d48' },
        { name: isAr ? 'بدون علامة حمراء' : 'Non-red flag', value: nonRed, color: '#0d9488' },
      ],
    };
  }, [filteredPatients, isAr]);
  const riskData = riskSummary.items;

  const soapStatusSummary = useMemo(() => {
    let reviewed = 0;
    let pending = 0;
    reports.forEach((r) => {
      const st = String(r.Review_Status ?? '').toLowerCase();
      if (st.includes('signed') || st.includes('reviewed')) reviewed += 1;
      else pending += 1;
    });
    const suppressed = hasSmallNonZeroGroup([reviewed, pending]);
    return {
      suppressed,
      total: reports.length,
      items: [
        { name: isAr ? 'مراجَعة تجريبيًا' : 'Demo reviewed', value: reviewed, color: '#0d9488' },
        { name: isAr ? 'بانتظار الطبيب' : 'Pending review', value: pending, color: '#f59e0b' },
      ],
    };
  }, [reports, isAr]);
  const soapStatusData = soapStatusSummary.items;

  const apptStats = useMemo(() => {
    const counts = new Map<string, number>();
    appointments.forEach((a) => counts.set(a.status, (counts.get(a.status) || 0) + 1));
    const raw = Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
    return suppressSmallNamedCounts(raw).items;
  }, [appointments]);

  const followUpPct = followUps.length
    ? (followUps.filter((f) => f.status === 'Completed').length / followUps.length) * 100
    : 0;

  const exportSummary = () => {
    downloadJson('orthoclinic-analytics-summary.json', {
      generatedAt: new Date().toISOString(),
      syntheticNotice: 'Academic synthetic demonstration metrics only.',
      privacyRule: `Aggregate groups with fewer than ${MIN_GROUP_SIZE} cases are suppressed (${SUPPRESSED_LABEL}).`,
      regionFilter: effectiveRegionFilter,
      totals: {
        cases: filteredPatients.length,
        doctorAssessments: doctors.length,
        soapReports: reports.length,
        appointmentsLocal: appointments.length,
        followUpsLocal: followUps.length,
      },
      conditionDistribution: conditionData,
      regionDistribution: hasStructuredRegions
        ? regionData
        : { status: 'Unavailable', reason: 'No structured Anatomical_Region column in source sheet.' },
      riskDistribution: riskSummary.suppressed
        ? { status: SUPPRESSED_LABEL, total: riskSummary.total }
        : riskData,
      soapStatus: soapStatusSummary.suppressed
        ? { status: SUPPRESSED_LABEL, total: soapStatusSummary.total }
        : soapStatusData,
      appointmentStatusLocal: apptStats,
      unavailableMetrics: UNAVAILABLE_KPI_METRICS.map((m) => ({
        metric: m.labelEn,
        status: 'Unavailable',
        reason: m.reasonEn,
      })),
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
            value={effectiveRegionFilter}
            disabled={!hasStructuredRegions}
            onChange={(e) => setRegionFilter(e.target.value)}
            title={
              hasStructuredRegions
                ? undefined
                : isAr
                  ? 'غير متاح: لا يوجد عمود منظم للمنطقة التشريحية'
                  : 'Unavailable: no structured Anatomical_Region column in source sheet'
            }
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
          >
            {regions.map((r) => (
              <option key={r} value={r}>
                {r === 'All'
                  ? hasStructuredRegions
                    ? t.common.all
                    : isAr
                      ? 'غير متاح (لا يوجد عمود منظم)'
                      : 'Unavailable (no structured field)'
                  : r}
              </option>
            ))}
          </select>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
            {isAr
              ? `إخفاء المجموعات الأقل من ${MIN_GROUP_SIZE} حالات`
              : `Groups <${MIN_GROUP_SIZE} suppressed`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadCsv('orthoclinic-synthetic-demo-cases.csv', filteredPatients)}
            disabled={filteredPatients.length === 0}
            title={
              isAr
                ? 'تصدير بيانات تجريبية اصطناعية فقط — ليست بيانات مرضى حقيقية'
                : 'Exports synthetic academic demonstration rows only — not real patient data'
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:border-amber-500 disabled:opacity-40 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <Download className="h-3.5 w-3.5" />
            {isAr ? `${t.common.exportCsv} (اصطناعي)` : `${t.common.exportCsv} (Synthetic Only)`}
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
            subtitle={`Region filter: ${effectiveRegionFilter} · ${filteredPatients.length} synthetic cases · Groups <${MIN_GROUP_SIZE} suppressed`}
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
                    ${!hasStructuredRegions
                      ? '<tr><td colspan="2">Unavailable — no structured Anatomical_Region column in source sheet (not derived from free text).</td></tr>'
                      : regionData.length
                        ? regionData.map((r) => `<tr><td>${escapeHtml(r.name)}</td><td>${r.count}</td></tr>`).join('')
                        : '<tr><td colspan="2">No case records loaded.</td></tr>'}
                  </tbody></table>
                </div>
              </div>
              <div class="grid-2" style="margin-top:8px;">
                <div>
                  <h3>Clinical Risk Distribution</h3>
                  <table><thead><tr><th>Status</th><th>Cases</th></tr></thead><tbody>
                    ${riskSummary.suppressed
                      ? `<tr><td colspan="2">${escapeHtml(SUPPRESSED_LABEL)} — breakdown hidden (total: ${riskSummary.total})</td></tr>`
                      : riskData.map((r) => `<tr><td>${escapeHtml(r.name)}</td><td>${r.value}</td></tr>`).join('')}
                  </tbody></table>
                </div>
                <div>
                  <h3>SOAP Review Status</h3>
                  <table><thead><tr><th>Status</th><th>Reports</th></tr></thead><tbody>
                    ${soapStatusSummary.suppressed
                      ? `<tr><td colspan="2">${escapeHtml(SUPPRESSED_LABEL)} — breakdown hidden (total: ${soapStatusSummary.total})</td></tr>`
                      : soapStatusData.map((r) => `<tr><td>${escapeHtml(r.name)}</td><td>${r.value}</td></tr>`).join('')}
                  </tbody></table>
                </div>
              </div>
              <div style="margin-top:12px;">
                <h3>Unavailable Metrics (Audited Schema Gaps)</h3>
                <table><thead><tr><th>Metric</th><th>Reason</th></tr></thead><tbody>
                  ${UNAVAILABLE_KPI_METRICS.map((m) => `<tr><td>${escapeHtml(m.labelEn)}</td><td>${escapeHtml(m.reasonEn)}</td></tr>`).join('')}
                </tbody></table>
              </div>
            `}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
          />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title={isAr ? 'توزيع الحالات حسب التشخيص' : 'Cases by Orthopedic Condition'}
          sub={`${filteredPatients.length} ${isAr ? 'حالة اصطناعية' : 'synthetic cases'} · ${isAr ? `إخفاء <${MIN_GROUP_SIZE}` : `<${MIN_GROUP_SIZE} suppressed`}`}
        >
          {conditionData.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{t.common.noRecords}</p>
          ) : (
            <div className="space-y-2">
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
                        <Cell
                          key={entry.name}
                          fill={entry.name === SUPPRESSED_LABEL ? '#94a3b8' : TEAL_PALETTE[idx % TEAL_PALETTE.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {conditionResult.suppressedGroups > 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr
                    ? `تم دمج ${conditionResult.suppressedGroups} فئة أصغر من ${MIN_GROUP_SIZE} (${conditionResult.suppressedCount} حالة) في "${SUPPRESSED_LABEL}".`
                    : `${conditionResult.suppressedGroups} group(s) below ${MIN_GROUP_SIZE} (${conditionResult.suppressedCount} case(s)) combined into "${SUPPRESSED_LABEL}".`}
                </p>
              )}
            </div>
          )}
        </Panel>

        <Panel
          title={isAr ? 'التوزيع حسب المنطقة التشريحية' : 'Anatomical Region Distribution'}
          sub={
            hasStructuredRegions
              ? `${regionData.length} ${isAr ? 'فئات' : 'groups'} · <${MIN_GROUP_SIZE} suppressed`
              : isAr
                ? 'غير متاح · لا يوجد عمود منظم'
                : 'Unavailable · no structured field'
          }
        >
          {!hasStructuredRegions ? (
            <div className="flex h-72 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-slate-900/50">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {isAr ? 'المقياس غير متاح في البيانات المصدرية' : 'Metric unavailable in source schema'}
              </div>
              <p className="mt-1.5 max-w-xs text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'جدول الحالات الخارجي المدقق لا يحتوي على عمود منظم للمنطقة التشريحية، ولا يتم استنتاجه من نص الشكوى الرئيسية.'
                  : 'The audited external cases sheet has no structured Anatomical_Region column. Values are intentionally not derived from free-text Main Complaint.'}
              </p>
            </div>
          ) : regionData.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{t.common.noRecords}</p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionData} margin={{ top: 10, right: 16, left: -12, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: '#64748b' }} interval={0} angle={-18} textAnchor="end" height={50} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={42}>
                    {regionData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={entry.name === SUPPRESSED_LABEL ? '#94a3b8' : '#0d9488'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title={isAr ? 'توزيع المخاطر السريرية' : 'Clinical Risk Distribution'}>
          {filteredPatients.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{t.common.noRecords}</p>
          ) : riskSummary.suppressed ? (
            <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center dark:border-slate-700 dark:bg-slate-900/50">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{SUPPRESSED_LABEL}</div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? `تم إخفاء التفصيل لأن إحدى الفئات أقل من ${MIN_GROUP_SIZE} (الإجمالي: ${riskSummary.total}).`
                  : `Breakdown suppressed because at least one non-zero group has fewer than ${MIN_GROUP_SIZE} cases (total: ${riskSummary.total}).`}
              </p>
            </div>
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
              {soapStatusSummary.suppressed ? (
                <div className="flex h-40 flex-col items-center justify-center px-3 text-center">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{SUPPRESSED_LABEL}</div>
                  <p className="mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                    {isAr
                      ? `التفصيل مخفي (إجمالي ${reports.length} تقارير، توجد فئة أقل من ${MIN_GROUP_SIZE}).`
                      : `Split hidden (at least one group <${MIN_GROUP_SIZE}).`}
                  </p>
                </div>
              ) : (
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
              )}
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

      <Panel
        title={isAr ? 'مقاييس غير متاحة (فجوات المخطط المدقق)' : 'Unavailable Metrics (Audited Schema Gaps)'}
        sub={
          isAr
            ? 'لا تُحتسب من نصوص حرة ولا تُستنتج بقيم افتراضية'
            : 'Not derived from free text or assumed values'
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          {UNAVAILABLE_KPI_METRICS.map((m) => (
            <div
              key={m.key}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {isAr ? m.labelAr : m.labelEn}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  {isAr ? 'غير متاح' : 'Unavailable'}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                {isAr ? m.reasonAr : m.reasonEn}
              </p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
