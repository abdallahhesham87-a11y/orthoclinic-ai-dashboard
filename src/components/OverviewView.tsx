import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  Clock,
  FileText,
  FolderKanban,
  Moon,
  Pill,
  QrCode,
  Sparkles,
  Stethoscope,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useClinic } from '../context/ClinicContext';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { DOCTOR_FORM_URL, PATIENT_FORM_URL } from '../data/registers';
import { postConsult, type SheetRow } from '../lib/api';
import type { DashboardView } from '../types/ortho';
import { clean, excerpt, tone } from '../utils/formatters';
import { canAccessView, canViewRevenue } from '../utils/permissions';
import { buildUnifiedPatientRegistry } from '../utils/patientRegistry';
import { buildDiagnosisGroups } from '../utils/chartLabels';
import {
  AGE_GROUP_ORDER,
  type AgeGroupLabel,
  getAgeGroup,
  hasSmallNonZeroGroup,
  hasStructuredField,
  isExplicitRedFlagRow,
  isExplicitSoapRedFlagStatus,
  MIN_GROUP_SIZE,
  SUPPRESSED_LABEL,
  suppressSmallNamedCounts,
  suppressSmallPieSlices,
  suppressSmallTupleCounts,
  UNAVAILABLE_KPI_METRICS,
} from '../utils/privacy';
import { Bars, KpiCard, Panel } from './ClinicUI';
import { QrCodeModal } from './QrCodeModal';

interface OverviewViewProps {
  patients: SheetRow[];
  casesTab: string;
  casesWarning?: string;
  doctors?: SheetRow[];
  doctorsCount: number;
  reports: SheetRow[];
  syncedAt: string;
  onOpenReport: (reportId: string) => void;
  onNavigate?: (view: DashboardView) => void;
}

const BLUE = '#4285F4';
const ORANGE = '#F59E0B';
const RED = '#EF4444';
const PAGE_SIZE = 9;

const isRedFlagRow = isExplicitRedFlagRow;

function formatMonthLabel(rawDate: string): string | null {
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(parsed);
}

export function OverviewView({
  patients,
  casesTab,
  casesWarning,
  doctors = [],
  doctorsCount,
  reports,
  syncedAt,
  onOpenReport,
  onNavigate,
}: OverviewViewProps) {
  const { isAr } = useLanguage();
  const { appointments, followUps } = useWorkspace();
  const { localPatients, prescriptions, medications, ramadanMode, profile, specialty, activeRole } = useClinic();
  const [heroMetric, setHeroMetric] = useState<'trend' | 'diagnosis' | 'age' | 'region'>('trend');
  const [heroChartType, setHeroChartType] = useState<'area' | 'bar'>('area');
  const [heroRedOnly, setHeroRedOnly] = useState(false);
  const localDemoRevenueEgp = useMemo(
    () => localPatients.reduce((sum, p) => sum + (Number(p.consultationFeeEgp) || 0), 0),
    [localPatients]
  );
  const approvedRxCount = useMemo(
    () => prescriptions.filter((rx) => rx.status === 'approved').length,
    [prescriptions]
  );
  const [diagnosisFilter, setDiagnosisFilter] = useState('All');
  const [sexFilter, setSexFilter] = useState('All');
  const [redFlagFilter, setRedFlagFilter] = useState<'All' | 'Red Flag' | 'Non-Red Flag'>('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [ageGroupFilter, setAgeGroupFilter] = useState<string>('All');
  const [ageChartMode, setAgeChartMode] = useState<'groups' | 'exact'>('groups');
  const [tableSearch, setTableSearch] = useState('');
  const [page, setPage] = useState(0);

  const [consultQuestion, setConsultQuestion] = useState('');
  const [consultAnswer, setConsultAnswer] = useState('');
  const [consultLimitations, setConsultLimitations] = useState('');
  const [consultLoading, setConsultLoading] = useState(false);
  const [consultError, setConsultError] = useState('');
  const [formQr, setFormQr] = useState<'patient' | 'doctor' | null>(null);

  const diagnosisOptions = useMemo(
    () => [
      'All',
      ...Array.from(new Set(patients.map((p) => clean(p.Diagnosis, 'Unspecified')))).sort(),
    ],
    [patients]
  );

  const sexOptions = useMemo(
    () => ['All', ...Array.from(new Set(patients.map((p) => clean(p.Sex, 'Not specified')))).sort()],
    [patients]
  );

  const severityOptions = useMemo(() => {
    const vals = Array.from(
      new Set(patients.map((p) => String(p.Severity ?? '').trim()).filter(Boolean))
    ).sort();
    return ['All', ...vals];
  }, [patients]);

  const filteredPatients = useMemo(() => {
    return patients.filter((p) => {
      if (diagnosisFilter !== 'All' && clean(p.Diagnosis, 'Unspecified') !== diagnosisFilter) {
        return false;
      }
      if (sexFilter !== 'All' && clean(p.Sex, 'Not specified') !== sexFilter) {
        return false;
      }
      if (severityFilter !== 'All' && String(p.Severity ?? '').trim() !== severityFilter) {
        return false;
      }
      if (ageGroupFilter !== 'All' && getAgeGroup(p.Age) !== ageGroupFilter) {
        return false;
      }
      const rf = isRedFlagRow(p);
      if (redFlagFilter === 'Red Flag' && !rf) return false;
      if (redFlagFilter === 'Non-Red Flag' && rf) return false;
      return true;
    });
  }, [patients, diagnosisFilter, sexFilter, severityFilter, ageGroupFilter, redFlagFilter]);

  const redFlagPatients = useMemo(() => {
    const parseDateMs = (row: SheetRow): number => {
      const raw = String(row['Visit Date'] ?? row.Visit_Date ?? row.Encounter_Date ?? '').trim();
      const t = raw ? Date.parse(raw) : Number.NaN;
      return Number.isNaN(t) ? 0 : t;
    };
    return filteredPatients
      .filter(isRedFlagRow)
      .slice()
      .sort((a, b) => {
        const dt = parseDateMs(b) - parseDateMs(a);
        if (dt !== 0) return dt;
        const rowDiff = (Number(b._row) || 0) - (Number(a._row) || 0);
        if (rowDiff !== 0) return rowDiff;
        return String(b['Patient ID'] ?? b.Case_ID ?? '').localeCompare(
          String(a['Patient ID'] ?? a.Case_ID ?? '')
        );
      });
  }, [filteredPatients]);

  const searchedRedFlags = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return redFlagPatients;
    return redFlagPatients.filter(
      (r) =>
        String(r['Patient ID'] ?? r.Case_ID ?? '').toLowerCase().includes(q) ||
        String(r.Diagnosis ?? '').toLowerCase().includes(q) ||
        String(r['Red Flag Details'] ?? r.Red_Flags ?? '').toLowerCase().includes(q) ||
        String(r['Recommended Action'] ?? '').toLowerCase().includes(q)
    );
  }, [redFlagPatients, tableSearch]);

  const newestRedFlagKey = String(
    redFlagPatients[0]?.['Patient ID'] ?? redFlagPatients[0]?.Case_ID ?? ''
  );
  useEffect(() => {
    setPage(0);
  }, [newestRedFlagKey, redFlagPatients.length]);

    const totalPages = Math.max(1, Math.ceil(searchedRedFlags.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageStart = safePage * PAGE_SIZE;
  const pageRows = searchedRedFlags.slice(pageStart, pageStart + PAGE_SIZE);

  const hasStructuredRegions = useMemo(
    () => hasStructuredField(patients, 'Anatomical_Region'),
    [patients]
  );

  // Horizontal bar chart: Record Count by Diagnosis (<3 suppressed)
  const diagnosisResult = useMemo(() => {
    const map = new Map<string, number>();
    filteredPatients.forEach((p) => {
      const k = clean(p.Diagnosis, 'Unspecified');
      map.set(k, (map.get(k) || 0) + 1);
    });
    const raw = Array.from(map.entries()).map(([name, count]) => ({ name, count }));
    return suppressSmallNamedCounts(raw);
  }, [filteredPatients]);
  const diagnosisData = diagnosisResult.items;

  // Smooth area line chart: Record Count by Visit Date (month, <3 suppressed)
  const monthlyResult = useMemo(() => {
    const map = new Map<string, { sortKey: string; label: string; count: number }>();
    filteredPatients.forEach((p) => {
      const raw = p['Visit Date'] || p.Encounter_Date || p.Visit_Date || '';
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) return;
      const sortKey = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
      const label = formatMonthLabel(raw) || sortKey;
      const existing = map.get(sortKey);
      if (existing) existing.count += 1;
      else map.set(sortKey, { sortKey, label, count: 1 });
    });
    const all = Array.from(map.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    const visible = all.filter((m) => m.count >= MIN_GROUP_SIZE);
    const suppressed = all.filter((m) => m.count < MIN_GROUP_SIZE);
    return {
      items: visible,
      suppressedMonths: suppressed.length,
      suppressedCount: suppressed.reduce((s, m) => s + m.count, 0),
    };
  }, [filteredPatients]);
  const monthlyData = monthlyResult.items;

  // Pie chart: Sex distribution (<3 suppressed; binary splits hide when any slice <3)
  const sexSummary = useMemo(() => {
    const map = new Map<string, number>();
    filteredPatients.forEach((p) => {
      const k = clean(p.Sex, 'Not specified');
      map.set(k, (map.get(k) || 0) + 1);
    });
    const order = (s: string) =>
      s.toLowerCase() === 'female' ? 0 : s.toLowerCase() === 'male' ? 1 : 2;
    const raw = Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => order(a.name) - order(b.name) || b.value - a.value);
    const binarySuppressed =
      raw.length === 2 && hasSmallNonZeroGroup(raw.map((d) => d.value));
    if (binarySuppressed) {
      return {
        items: [] as { name: string; value: number; color?: string }[],
        binarySuppressed: true,
        suppressedCount: filteredPatients.length,
        suppressedGroups: raw.filter((d) => d.value > 0 && d.value < MIN_GROUP_SIZE).length,
      };
    }
    const res = suppressSmallPieSlices(raw);
    return {
      items: res.items,
      binarySuppressed: false,
      suppressedCount: res.suppressedCount,
      suppressedGroups: res.suppressedGroups,
    };
  }, [filteredPatients]);
  const sexData = sexSummary.items;

  type AgeChartRow = {
    label: string;
    nonRedFlag: number;
    redFlag: number;
    suppressed: number;
    total: number;
    pct: string;
    suppressedSplit: boolean;
    isSuppressedBucket: boolean;
  };

  // Strictly ordered clinical age-group breakdown split by Red Flag status (<3 suppressed)
  const ageGroupData = useMemo<AgeChartRow[]>(() => {
    const counts = new Map<AgeGroupLabel, { nonRedFlag: number; redFlag: number }>();
    AGE_GROUP_ORDER.forEach((label) => counts.set(label, { nonRedFlag: 0, redFlag: 0 }));

    filteredPatients.forEach((p) => {
      const grp = getAgeGroup(p.Age);
      const bucket = counts.get(grp)!;
      if (isRedFlagRow(p)) bucket.redFlag += 1;
      else bucket.nonRedFlag += 1;
    });

    const visible: AgeChartRow[] = [];
    let suppressedTotal = 0;

    for (const label of AGE_GROUP_ORDER) {
      const b = counts.get(label)!;
      const total = b.nonRedFlag + b.redFlag;
      if (total === 0) continue;
      if (total < MIN_GROUP_SIZE) {
        suppressedTotal += total;
        continue;
      }
      const splitSuppressed = hasSmallNonZeroGroup([b.nonRedFlag, b.redFlag]);
      visible.push({
        label,
        nonRedFlag: splitSuppressed ? 0 : b.nonRedFlag,
        redFlag: splitSuppressed ? 0 : b.redFlag,
        suppressed: splitSuppressed ? total : 0,
        total,
        pct: filteredPatients.length ? ((total / filteredPatients.length) * 100).toFixed(1) : '0.0',
        suppressedSplit: splitSuppressed,
        isSuppressedBucket: false,
      });
    }

    if (suppressedTotal > 0) {
      visible.push({
        label: SUPPRESSED_LABEL,
        nonRedFlag: 0,
        redFlag: 0,
        suppressed: suppressedTotal,
        total: suppressedTotal,
        pct: filteredPatients.length ? ((suppressedTotal / filteredPatients.length) * 100).toFixed(1) : '0.0',
        suppressedSplit: true,
        isSuppressedBucket: true,
      });
    }

    return visible;
  }, [filteredPatients]);

  // Exact numeric ages sorted strictly ascending (<3 suppressed into single neutral bar)
  const exactAgeData = useMemo<AgeChartRow[]>(() => {
    const map = new Map<number, { age: number; nonRedFlag: number; redFlag: number }>();
    filteredPatients.forEach((p) => {
      const raw = String(p.Age ?? '').trim();
      const n = Number(raw);
      if (!raw || !Number.isFinite(n) || n < 0) return;
      const entry = map.get(n) ?? { age: n, nonRedFlag: 0, redFlag: 0 };
      if (isRedFlagRow(p)) entry.redFlag += 1;
      else entry.nonRedFlag += 1;
      map.set(n, entry);
    });

    const visible: AgeChartRow[] = [];
    let suppressedTotal = 0;

    for (const entry of Array.from(map.values()).sort((a, b) => a.age - b.age)) {
      const total = entry.nonRedFlag + entry.redFlag;
      if (total < MIN_GROUP_SIZE) {
        suppressedTotal += total;
        continue;
      }
      const splitSuppressed = hasSmallNonZeroGroup([entry.nonRedFlag, entry.redFlag]);
      visible.push({
        label: String(entry.age),
        nonRedFlag: splitSuppressed ? 0 : entry.nonRedFlag,
        redFlag: splitSuppressed ? 0 : entry.redFlag,
        suppressed: splitSuppressed ? total : 0,
        total,
        pct: filteredPatients.length ? ((total / filteredPatients.length) * 100).toFixed(1) : '0.0',
        suppressedSplit: splitSuppressed,
        isSuppressedBucket: false,
      });
    }

    if (suppressedTotal > 0) {
      visible.push({
        label: SUPPRESSED_LABEL,
        nonRedFlag: 0,
        redFlag: 0,
        suppressed: suppressedTotal,
        total: suppressedTotal,
        pct: filteredPatients.length ? ((suppressedTotal / filteredPatients.length) * 100).toFixed(1) : '0.0',
        suppressedSplit: true,
        isSuppressedBucket: true,
      });
    }

    return visible;
  }, [filteredPatients]);

  const ageSummary = useMemo(() => {
    const nums = filteredPatients
      .map((p) => {
        const raw = String(p.Age ?? '').trim();
        const n = Number(raw);
        return raw && Number.isFinite(n) && n >= 0 ? n : null;
      })
      .filter((n): n is number => n !== null)
      .sort((a, b) => a - b);

    if (nums.length === 0) return null;
    const mean = nums.reduce((sum, x) => sum + x, 0) / nums.length;
    const mid = Math.floor(nums.length / 2);
    const median = nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
    return {
      mean: mean.toFixed(1),
      median: Number.isInteger(median) ? String(median) : median.toFixed(1),
      min: nums[0],
      max: nums[nums.length - 1],
    };
  }, [filteredPatients]);

  const regionCounts = useMemo<[string, number][]>(() => {
    if (!hasStructuredRegions) return [];
    const map = new Map<string, number>();
    filteredPatients.forEach((p) => {
      const k = clean(p.Anatomical_Region, 'Not recorded');
      map.set(k, (map.get(k) || 0) + 1);
    });
    return suppressSmallTupleCounts(Array.from(map.entries())).items;
  }, [filteredPatients, hasStructuredRegions]);

  const flaggedReports = reports.filter((r) =>
    isExplicitSoapRedFlagStatus(r.Red_Flag_Status)
  );
  const uncertainReports = reports.filter((r) =>
    String(r.Red_Flag_Status ?? '').toLowerCase().includes('indeterminate')
  );
  const pendingReports = reports.filter(
    (r) =>
      !String(r.Review_Status ?? '').toLowerCase().includes('signed') &&
      !String(r.Review_Status ?? '').toLowerCase().includes('reviewed')
  );

  const hasFilters =
    diagnosisFilter !== 'All' ||
    sexFilter !== 'All' ||
    redFlagFilter !== 'All' ||
    severityFilter !== 'All' ||
    ageGroupFilter !== 'All';

  const resetFilters = () => {
    setDiagnosisFilter('All');
    setSexFilter('All');
    setRedFlagFilter('All');
    setSeverityFilter('All');
    setAgeGroupFilter('All');
    setTableSearch('');
    setPage(0);
  };

  async function askConsult() {
    if (!consultQuestion.trim() || consultLoading) return;
    setConsultLoading(true);
    setConsultError('');
    setConsultAnswer('');
    setConsultLimitations('');
    try {
      const result = await postConsult(consultQuestion.trim());
      setConsultAnswer(result.answer);
      setConsultLimitations(result.limitations);
    } catch (err) {
      setConsultError(
        err instanceof Error ? err.message : 'Could not complete AI data consultation.'
      );
    } finally {
      setConsultLoading(false);
    }
  }

  const registryCounts = useMemo(
    () => buildUnifiedPatientRegistry(patients, doctors, reports).counts,
    [patients, doctors, reports]
  );
  const activePatientIds = registryCounts.totalUnique;

  const scheduledAppts = appointments.filter(
    (a) => a.status === 'Scheduled' || a.status === 'Confirmed'
  ).length;
  const openFollowUps = followUps.filter((f) => f.status !== 'Completed').length;
  const totalRedFlagCount = patients.filter(isRedFlagRow).length;
  const reviewedReportsCount = reports.length - pendingReports.length;
  const reviewPct = reports.length ? (reviewedReportsCount / reports.length) * 100 : 0;
  const followUpPct = followUps.length
    ? ((followUps.length - openFollowUps) / followUps.length) * 100
    : 0;
  const redFlagPct = patients.length ? (totalRedFlagCount / patients.length) * 100 : 0;

  const showRevenue = canViewRevenue(activeRole);
  const canOpenRx = canAccessView(activeRole, 'prescriptions');
  const canOpenReports = canAccessView(activeRole, 'reports');

  // Interactive Hero Datasets strictly derived from real loaded state (<3 suppressed)
  type HeroDatum = { label: string; cases: number; redFlags: number | null };

  const heroMonthlySeries = useMemo<HeroDatum[]>(() => {
    const map = new Map<string, { sortKey: string; label: string; cases: number; redFlags: number }>();
    patients.forEach((p) => {
      const raw = p['Visit Date'] || p.Encounter_Date || p.Visit_Date || '';
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) return;
      const sortKey = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
      const label = formatMonthLabel(raw) || sortKey;
      const entry = map.get(sortKey) ?? { sortKey, label, cases: 0, redFlags: 0 };
      entry.cases += 1;
      if (isRedFlagRow(p)) entry.redFlags += 1;
      map.set(sortKey, entry);
    });
    return Array.from(map.values())
      .filter((e) => e.cases >= MIN_GROUP_SIZE)
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map((e) => ({
        label: e.label,
        cases: e.cases,
        redFlags: hasSmallNonZeroGroup([e.redFlags, e.cases - e.redFlags]) ? null : e.redFlags,
      }));
  }, [patients]);

  const heroDiagnosisSeries = useMemo<HeroDatum[]>(() => {
    const groups = buildDiagnosisGroups(
      patients,
      (p) => clean(p.Diagnosis || p.Primary_Diagnosis, 'Unspecified'),
      isRedFlagRow,
      20
    );
    const visible: HeroDatum[] = [];
    let suppressedTotal = 0;
    for (const e of groups) {
      if (e.cases < MIN_GROUP_SIZE) {
        suppressedTotal += e.cases;
      } else {
        visible.push({
          label: e.label,
          cases: e.cases,
          redFlags: hasSmallNonZeroGroup([e.redFlags, e.cases - e.redFlags]) ? null : e.redFlags,
        });
      }
    }
    if (suppressedTotal > 0) {
      visible.push({ label: SUPPRESSED_LABEL, cases: suppressedTotal, redFlags: null });
    }
    return visible.sort((a, b) => b.cases - a.cases).slice(0, 7);
  }, [patients]);

  const heroAgeSeries = useMemo<HeroDatum[]>(() => {
    const counts = new Map<AgeGroupLabel, { cases: number; redFlags: number }>();
    AGE_GROUP_ORDER.forEach((g) => counts.set(g, { cases: 0, redFlags: 0 }));
    patients.forEach((p) => {
      const g = getAgeGroup(p.Age);
      const b = counts.get(g)!;
      b.cases += 1;
      if (isRedFlagRow(p)) b.redFlags += 1;
    });
    const visible: HeroDatum[] = [];
    let suppressedTotal = 0;
    for (const label of AGE_GROUP_ORDER) {
      const b = counts.get(label)!;
      if (b.cases === 0) continue;
      if (b.cases < MIN_GROUP_SIZE) {
        suppressedTotal += b.cases;
      } else {
        visible.push({
          label,
          cases: b.cases,
          redFlags: hasSmallNonZeroGroup([b.redFlags, b.cases - b.redFlags]) ? null : b.redFlags,
        });
      }
    }
    if (suppressedTotal > 0) {
      visible.push({ label: SUPPRESSED_LABEL, cases: suppressedTotal, redFlags: null });
    }
    return visible;
  }, [patients]);

  const heroRegionSeries = useMemo<HeroDatum[]>(() => {
    if (!hasStructuredRegions) return [];
    const map = new Map<string, { label: string; cases: number; redFlags: number }>();
    patients.forEach((p) => {
      const reg = clean(p.Anatomical_Region, 'Not recorded');
      const entry = map.get(reg) ?? { label: reg, cases: 0, redFlags: 0 };
      entry.cases += 1;
      if (isRedFlagRow(p)) entry.redFlags += 1;
      map.set(reg, entry);
    });
    const visible: HeroDatum[] = [];
    let suppressedTotal = 0;
    for (const e of map.values()) {
      if (e.cases < MIN_GROUP_SIZE) {
        suppressedTotal += e.cases;
      } else {
        visible.push({
          label: e.label,
          cases: e.cases,
          redFlags: hasSmallNonZeroGroup([e.redFlags, e.cases - e.redFlags]) ? null : e.redFlags,
        });
      }
    }
    if (suppressedTotal > 0) {
      visible.push({ label: SUPPRESSED_LABEL, cases: suppressedTotal, redFlags: null });
    }
    return visible.sort((a, b) => b.cases - a.cases).slice(0, 7);
  }, [patients, hasStructuredRegions]);

  const heroModuleSeries = useMemo<HeroDatum[]>(
    () => [
      { label: isAr ? 'المرضى' : 'Patients', cases: localPatients.length + activePatientIds, redFlags: totalRedFlagCount },
      { label: isAr ? 'المواعيد' : 'Appts', cases: scheduledAppts, redFlags: 0 },
      { label: isAr ? 'المتابعات' : 'Follow-ups', cases: followUps.length, redFlags: openFollowUps },
      { label: isAr ? 'الروشتات' : 'Rx', cases: prescriptions.length, redFlags: prescriptions.length - approvedRxCount },
      { label: isAr ? 'الأدوية' : 'Meds', cases: medications.length, redFlags: 0 },
      { label: isAr ? 'تقارير SOAP' : 'SOAP', cases: reports.length, redFlags: pendingReports.length },
      { label: isAr ? 'النماذج' : 'Forms', cases: doctorsCount, redFlags: 0 },
    ],
    [
      isAr,
      localPatients.length,
      activePatientIds,
      totalRedFlagCount,
      scheduledAppts,
      followUps.length,
      openFollowUps,
      prescriptions.length,
      approvedRxCount,
      medications.length,
      reports.length,
      pendingReports.length,
      doctorsCount,
    ]
  );

  const heroRawSeries = useMemo(() => {
    if (patients.length === 0) return heroModuleSeries;
    if (heroMetric === 'diagnosis') return heroDiagnosisSeries;
    if (heroMetric === 'age') return heroAgeSeries;
    if (heroMetric === 'region') return heroRegionSeries;
    return heroMonthlySeries.length >= 2 ? heroMonthlySeries : heroModuleSeries;
  }, [
    patients.length,
    heroMetric,
    heroDiagnosisSeries,
    heroAgeSeries,
    heroRegionSeries,
    heroMonthlySeries,
    heroModuleSeries,
  ]);

  const heroChartData = useMemo(
    () =>
      heroRedOnly
        ? heroRawSeries.filter((d) => typeof d.redFlags === 'number' && d.redFlags > 0)
        : heroRawSeries,
    [heroRawSeries, heroRedOnly]
  );

  const heroPrimaryLabel =
    patients.length === 0
      ? isAr ? 'العناصر النشطة' : 'Loaded Records'
      : isAr ? 'إجمالي الحالات' : 'Total Cases';
  const heroSecondaryLabel =
    patients.length === 0
      ? isAr ? 'تحتاج مراجعة' : 'Pending / Open'
      : isAr ? 'العلامات الحمراء' : 'Red Flags';

  const leadingHeroDiagnoses = heroDiagnosisSeries.filter((d) => d.label !== SUPPRESSED_LABEL);
  const topDiagnosisEntry = leadingHeroDiagnoses[0] ?? null;

  const heroDonutData = useMemo(() => {
    if (patients.length > 0) {
      return [
        { name: isAr ? 'روتيني' : 'Non-Red Flag', value: Math.max(0, patients.length - totalRedFlagCount), color: '#14b8a6' },
        { name: isAr ? 'علامة حمراء' : 'Red Flag', value: totalRedFlagCount, color: '#f43f5e' },
      ];
    }
    const open = openFollowUps + (prescriptions.length - approvedRxCount) + pendingReports.length;
    const done = Math.max(0, followUps.length - openFollowUps) + approvedRxCount + reviewedReportsCount;
    return [
      { name: isAr ? 'مكتمل / معتمد' : 'Completed / Approved', value: done, color: '#14b8a6' },
      { name: isAr ? 'مفتوح / مسودة' : 'Open / Draft', value: open, color: '#f59e0b' },
    ];
  }, [
    patients.length,
    totalRedFlagCount,
    isAr,
    openFollowUps,
    prescriptions.length,
    approvedRxCount,
    pendingReports.length,
    followUps.length,
    reviewedReportsCount,
  ]);

  const heroDonutTotal = heroDonutData.reduce((s, d) => s + d.value, 0);
  const heroDonutSuppressed = hasSmallNonZeroGroup(heroDonutData.map((d) => d.value));
  const heroDonutPct = heroDonutTotal > 0 ? Math.round((heroDonutData[0].value / heroDonutTotal) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Clinical Command Pulse Hero — Interactive Dark-Navy/Teal Command Center */}
      <section className="relative overflow-hidden rounded-3xl border border-teal-500/25 bg-gradient-to-br from-[#06101f] via-[#0a1b33] to-[#06212c] p-5 text-white shadow-xl sm:p-6">
        <div className="pointer-events-none absolute -top-24 -end-24 h-64 w-64 rounded-full bg-teal-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -start-24 h-64 w-64 rounded-full bg-sky-500/15 blur-3xl" />

        <div className="relative grid gap-6 xl:grid-cols-12">
          {/* Left: Command Summary + Interactive Chart */}
          <div className="flex flex-col justify-between xl:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-teal-300">
                  <Activity className="h-3.5 w-3.5" />
                  {isAr ? 'نبض العيادة الذكية المباشر' : 'Clinical Command Pulse'}
                </div>
                <h2 className="mt-1 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  {isAr ? profile.clinicNameAr : profile.clinicNameEn}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormQr('patient')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-100 backdrop-blur-xs transition hover:bg-sky-500/25"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  {isAr ? 'QR نموذج المريض' : 'Patient Form QR'}
                </button>
                <button
                  type="button"
                  onClick={() => setFormQr('doctor')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400/35 bg-teal-500/20 px-3 py-1.5 text-xs font-semibold text-teal-100 backdrop-blur-xs transition hover:bg-teal-500/30"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  {isAr ? 'QR نموذج الطبيب' : 'Doctor Form QR'}
                </button>
              </div>
            </div>

            {/* Key Live Clinical Insight Strip */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  {isAr ? 'الحالات المحمّلة' : 'Cases Loaded'}
                </div>
                <div className="mt-0.5 text-lg font-extrabold text-white tabular-nums">
                  {patients.length || localPatients.length}
                </div>
              </div>
              <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2">
                <div className="text-[10px] font-medium uppercase tracking-wider text-rose-200/80">
                  {isAr ? 'معدل العلامات الحمراء' : 'Red-Flag Rate'}
                </div>
                <div className="mt-0.5 text-lg font-extrabold text-rose-300 tabular-nums">
                  {totalRedFlagCount}{' '}
                  <span className="text-xs font-semibold text-rose-200/80">
                    ({patients.length ? `${redFlagPct.toFixed(0)}%` : '0%'})
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2">
                <div className="text-[10px] font-medium uppercase tracking-wider text-amber-200/80">
                  {isAr ? 'متابعات مفتوحة' : 'Open Follow-ups'}
                </div>
                <div className="mt-0.5 text-lg font-extrabold text-amber-200 tabular-nums">
                  {openFollowUps}
                  <span className="ms-1 text-[11px] font-medium text-amber-200/75">
                    / {pendingReports.length} SOAP
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-teal-400/20 bg-teal-500/10 px-3 py-2">
                <div className="text-[10px] font-medium uppercase tracking-wider text-teal-200/80">
                  {isAr ? 'أكثر تشخيص' : 'Top Diagnosis'}
                </div>
                <div className="mt-0.5 truncate text-xs font-bold text-teal-100" title={topDiagnosisEntry?.label || ''}>
                  {topDiagnosisEntry
                    ? `${topDiagnosisEntry.label} (${topDiagnosisEntry.cases})`
                    : `${medications.length} ${isAr ? 'دواء مرجعي' : 'drugs loaded'}`}
                </div>
              </div>
            </div>

            {/* Interactive Chart Controls */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap gap-1 rounded-xl border border-white/10 bg-slate-950/40 p-1">
                {(
                  [
                    ['trend', isAr ? 'الاتجاه الزمني' : 'Timeline'],
                    ['diagnosis', isAr ? 'أهم التشخيصات' : 'Top Diagnoses'],
                    ['age', isAr ? 'مخاطر الأعمار' : 'Age Risk'],
                    ['region', isAr ? 'المناطق التشريحية' : 'Regions'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    disabled={(patients.length === 0 && key !== 'trend') || (key === 'region' && !hasStructuredRegions)}
                    title={
                      key === 'region' && !hasStructuredRegions
                        ? isAr
                          ? 'غير متاح: لا يوجد عمود منظم للمنطقة التشريحية'
                          : 'Unavailable: no structured Anatomical_Region column in source sheet'
                        : undefined
                    }
                    onClick={() => setHeroMetric(key)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-35 ${
                      heroMetric === key
                        ? 'bg-teal-500 text-slate-950 shadow-xs'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {key === 'region' && !hasStructuredRegions ? `${label} (N/A)` : label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHeroRedOnly((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    heroRedOnly
                      ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                      : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-rose-400/50'
                  }`}
                >
                  {heroRedOnly
                    ? isAr ? 'العلامات الحمراء فقط ✓' : 'Red Flags Only ✓'
                    : isAr ? 'تصفية العلامات الحمراء' : 'Filter Red Flags'}
                </button>
                <div className="inline-flex rounded-lg border border-white/15 bg-slate-950/40 p-0.5 text-[11px]">
                  {(['area', 'bar'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setHeroChartType(t)}
                      className={`rounded-md px-2 py-0.5 font-semibold capitalize transition ${
                        heroChartType === t
                          ? 'bg-teal-500/25 text-teal-200'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t === 'area' ? (isAr ? 'مساحة' : 'Area') : (isAr ? 'أعمدة' : 'Bar')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-300">
              {!heroRedOnly && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.8)]" />
                  {heroPrimaryLabel}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.8)]" />
                {heroSecondaryLabel}
              </span>
              <span className="ms-auto inline-flex items-center gap-1 text-teal-300/90 tabular-nums">
                <Sparkles className="h-3 w-3" />
                {medications.length} {isAr ? 'دواء مصري مرجعي' : 'Egyptian Rx drugs'}
              </span>
            </div>

            <div className="mt-2 h-56 w-full sm:h-64">
              {heroMetric === 'region' && !hasStructuredRegions ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.02] px-6 text-center text-xs text-slate-300">
                  {isAr
                    ? 'بيانات المناطق التشريحية غير متاحة: لا يوجد عمود منظم في جدول الحالات (لا تُستنتج من الشكوى النصية).'
                    : 'Anatomical-region distribution is unavailable: no structured column exists in the audited source sheet.'}
                </div>
              ) : heroChartData.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-white/10 bg-white/[0.02] text-xs text-slate-400">
                  {isAr
                    ? `لا توجد فئات >= ${MIN_GROUP_SIZE} تطابق هذا العرض.`
                    : `No aggregate groups >= ${MIN_GROUP_SIZE} match this view.`}
                </div>
              ) : heroChartType === 'bar' ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={heroChartData} margin={{ top: 10, right: 12, left: -18, bottom: 4 }}>
                    <CartesianGrid stroke="rgba(148,163,184,0.14)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10.5, fill: '#cbd5e1' }}
                      axisLine={{ stroke: 'rgba(148,163,184,0.22)' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 10.5, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#071324',
                        border: '1px solid rgba(45,212,191,0.35)',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    {!heroRedOnly && (
                      <Bar dataKey="cases" name={heroPrimaryLabel} fill="#2dd4bf" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    )}
                    <Bar dataKey="redFlags" name={heroSecondaryLabel} fill="#fb7185" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={heroChartData} margin={{ top: 10, right: 12, left: -18, bottom: 4 }}>
                    <defs>
                      <linearGradient id="heroTealGlow" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.55} />
                        <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="heroRoseGlow" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(148,163,184,0.14)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10.5, fill: '#cbd5e1' }}
                      axisLine={{ stroke: 'rgba(148,163,184,0.22)' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 10.5, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#071324',
                        border: '1px solid rgba(45,212,191,0.35)',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    {!heroRedOnly && (
                      <Area
                        type="monotone"
                        dataKey="cases"
                        name={heroPrimaryLabel}
                        stroke="#2dd4bf"
                        strokeWidth={2.5}
                        fill="url(#heroTealGlow)"
                        animationDuration={700}
                        activeDot={{ r: 5, fill: '#5eead4', stroke: '#042f2e', strokeWidth: 2 }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="redFlags"
                      name={heroSecondaryLabel}
                      stroke="#fb7185"
                      strokeWidth={2}
                      fill="url(#heroRoseGlow)"
                      animationDuration={900}
                      activeDot={{ r: 4, fill: '#fda4af', stroke: '#4c0519', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Right: Glowing Live Donut + Mini Top Breakdown */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xs xl:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-100">
                {patients.length > 0
                  ? isAr ? 'توازن خطورة الحالات' : 'Case Safety Split'
                  : isAr ? 'حالة الإنجاز والاعتماد' : 'Workflow Readiness'}
              </div>
              <span className="font-mono text-[10px] text-teal-300 tabular-nums">
                {heroDonutTotal} {isAr ? 'سجل' : 'total'}
              </span>
            </div>

            <div className="relative mx-auto my-2 h-40 w-40">
              {heroDonutSuppressed ? (
                <div className="flex h-full flex-col items-center justify-center rounded-full border border-dashed border-white/20 bg-white/[0.03] px-3 text-center">
                  <span className="text-[11px] font-bold text-slate-200">{SUPPRESSED_LABEL}</span>
                  <span className="mt-0.5 text-[10px] text-slate-400">
                    {isAr ? 'الإجمالي' : 'Total'}: {heroDonutTotal}
                  </span>
                </div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={heroDonutTotal > 0 ? heroDonutData : [{ name: 'Empty', value: 1, color: '#1e293b' }]}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={72}
                        paddingAngle={heroDonutTotal > 0 ? 4 : 0}
                        stroke="none"
                        animationDuration={850}
                      >
                        {(heroDonutTotal > 0 ? heroDonutData : [{ name: 'Empty', value: 1, color: '#1e293b' }]).map((seg) => (
                          <Cell key={seg.name} fill={seg.color} />
                        ))}
                      </Pie>
                      {heroDonutTotal > 0 && (
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#071324',
                            border: '1px solid rgba(45,212,191,0.35)',
                            borderRadius: '0.75rem',
                            color: '#f8fafc',
                            fontSize: '12px',
                          }}
                        />
                      )}
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold text-white tabular-nums">
                      {heroDonutTotal > 0 ? `${heroDonutPct}%` : '—'}
                    </span>
                    <span className="text-[10px] text-slate-300">
                      {patients.length > 0
                        ? isAr ? 'غير طارئ' : 'Routine'
                        : isAr ? 'مكتمل' : 'Approved'}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="space-y-1.5 text-xs">
              {heroDonutSuppressed ? (
                <div className="rounded-lg bg-white/[0.04] px-3 py-2 text-[11px] text-slate-300">
                  {isAr
                    ? `تم إخفاء التفصيل لأن إحدى الفئات أقل من ${MIN_GROUP_SIZE}.`
                    : `Split hidden because a non-zero group has fewer than ${MIN_GROUP_SIZE} cases.`}
                </div>
              ) : (
                heroDonutData.map((d) => (
                  <div key={d.name} className="flex items-center justify-between rounded-lg bg-white/[0.04] px-3 py-1.5">
                    <span className="flex items-center gap-2 text-slate-200">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                      {d.name}
                    </span>
                    <span className="font-bold text-white tabular-nums">{d.value}</span>
                  </div>
                ))
              )}
              {leadingHeroDiagnoses.slice(0, 2).length > 0 && (
                <div className="mt-2 border-t border-white/10 pt-2">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-teal-300">
                    {isAr ? 'الأكثر شيوعًا' : 'Leading Diagnoses'}
                  </div>
                  {leadingHeroDiagnoses.slice(0, 2).map((dg) => (
                    <div key={dg.label} className="flex items-center justify-between py-0.5 text-[11px] text-slate-300">
                      <span className="truncate pe-2">{dg.label}</span>
                      <span className="shrink-0 font-semibold text-white tabular-nums">
                        {dg.cases}
                        {typeof dg.redFlags === 'number' && dg.redFlags > 0 && (
                          <span className="ms-1 text-rose-400">({dg.redFlags}!)</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-1 text-[10px] text-slate-400">
                {isAr
                  ? `الخصوصية: إخفاء الفئات الأقل من ${MIN_GROUP_SIZE} حالات.`
                  : `Privacy: groups & splits <${MIN_GROUP_SIZE} are suppressed.`}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Ramadan Mode Status Banner (shown only when enabled) */}
      {ramadanMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/90 px-4 py-3 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-100">
          <div className="flex items-start gap-2.5">
            <Moon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <div className="font-bold">
                {isAr ? 'وضع رمضان نشط في العيادة' : 'Ramadan Mode Active'} · {profile.ramadanHours}
              </div>
              <p className="mt-0.5 text-[11px] opacity-90">{profile.ramadanWorkflowNote}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate?.('prescriptions')}
            className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
          >
            {isAr ? 'فتح الروشتات' : 'Open Prescriptions'}
          </button>
        </div>
      )}

      {/* Quick Clinic Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-[#0d1829]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="me-1 text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            {isAr ? 'إجراءات سريعة' : 'Quick Actions'}
          </span>
          {(
            [
              { label: isAr ? 'تسجيل مريض' : 'Register Patient', view: 'patients' as DashboardView, icon: UserPlus },
              { label: isAr ? 'بدء استشارة' : 'Start Consultation', view: 'consultation' as DashboardView, icon: Stethoscope },
              { label: isAr ? 'كتابة روشتة' : 'Write Prescription', view: 'prescriptions' as DashboardView, icon: Pill },
              { label: isAr ? 'جدولة موعد' : 'Schedule Appointment', view: 'scheduling' as DashboardView, icon: CalendarDays },
              { label: isAr ? 'الأدوية المفضّلة' : 'Medication Favourites', view: 'favourites' as DashboardView, icon: FileText },
              { label: isAr ? 'إضافة متابعة' : 'Add Follow-up', view: 'followups' as DashboardView, icon: CalendarClock },
            ] as const
          )
            .filter((act) => canAccessView(activeRole, act.view))
            .map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.view}
                  type="button"
                  onClick={() => onNavigate?.(act.view)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500 dark:hover:bg-teal-950/40 dark:hover:text-teal-200"
              >
                <Icon className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                {act.label}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-medium capitalize text-slate-500 dark:text-slate-400">
          {isAr ? 'التخصص النشط:' : 'Specialty:'} <b className="text-slate-700 dark:text-slate-200">{specialty}</b>
        </span>
      </div>

      {/* 8 Derived Clinical KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={isAr ? 'إجمالي الحالات المسجلة' : 'Total Registered Cases'}
          value={patients.length}
          detail={patients.length ? casesTab : isAr ? 'قاعدة الحالات غير متاحة' : 'Cases sheet unavailable'}
          tone="blue"
          icon={<FolderKanban className="h-4 w-4" />}
          onClick={() => onNavigate?.('patients')}
        />
        <KpiCard
          label={isAr ? 'المرضى الفريدون النشطون' : 'Active Unique Patients'}
          value={activePatientIds}
          detail={isAr ? `${registryCounts.casesRows} حالات · ${doctorsCount} طبيب · ${registryCounts.reportsRows} SOAP` : `${registryCounts.casesRows} cases · ${doctorsCount} doctor · ${registryCounts.reportsRows} SOAP`}
          tone="teal"
          icon={<Users className="h-4 w-4" />}
          onClick={() => onNavigate?.('patients')}
        />
        <KpiCard
          label={isAr ? 'التقييمات المكتملة' : 'Completed Assessments'}
          value={doctorsCount}
          detail="Doctor_Responses"
          tone="teal"
          icon={<ClipboardCheck className="h-4 w-4" />}
          onClick={() => onNavigate?.('intake')}
        />
        <KpiCard
          label={isAr ? 'مراجعات سريرية معلّقة' : 'Pending Clinical Reviews'}
          value={pendingReports.length}
          detail={`${reviewedReportsCount}/${reports.length} ${isAr ? 'تمت مراجعتها' : 'reviewed'}`}
          tone="amber"
          progressPct={reports.length ? reviewPct : undefined}
          icon={<Clock className="h-4 w-4" />}
          onClick={canOpenReports ? () => onNavigate?.('reports') : undefined}
        />
        <KpiCard
          label={isAr ? 'تقارير SOAP المُنشأة' : 'Generated SOAP Reports'}
          value={reports.length}
          detail="SOAP_Reports"
          tone="slate"
          icon={<FileText className="h-4 w-4" />}
          onClick={canOpenReports ? () => onNavigate?.('reports') : undefined}
        />
        <KpiCard
          label={isAr ? 'حالات العلامات الحمراء' : 'Red-Flag Cases'}
          value={totalRedFlagCount}
          detail={patients.length ? `${redFlagPct.toFixed(1)}% ${isAr ? 'من الحالات' : 'of loaded cases'}` : '—'}
          tone="rose"
          progressPct={patients.length ? redFlagPct : undefined}
          icon={<AlertTriangle className="h-4 w-4" />}
          onClick={() => {
            setRedFlagFilter('Red Flag');
            setPage(0);
          }}
        />
        <KpiCard
          label={isAr ? 'المواعيد المجدولة' : 'Scheduled Appointments'}
          value={scheduledAppts}
          detail={isAr ? 'محليًا في هذا المتصفح' : 'Browser-local demo schedule'}
          tone="blue"
          icon={<CalendarDays className="h-4 w-4" />}
          onClick={() => onNavigate?.('scheduling')}
        />
        <KpiCard
          label={isAr ? 'المتابعات المتبقية' : 'Outstanding Follow-ups'}
          value={openFollowUps}
          detail={followUps.length ? `${Math.round(followUpPct)}% ${isAr ? 'مكتمل' : 'completed'}` : isAr ? 'محليًا في المتصفح' : 'Browser-local tracker'}
          tone="amber"
          progressPct={followUps.length ? followUpPct : undefined}
          icon={<CalendarClock className="h-4 w-4" />}
          onClick={() => onNavigate?.('followups')}
        />
      </div>

      {/* Browser-Local Egyptian Clinic Demo Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={isAr ? 'المرضى المحليون (تجريبي)' : 'Local Bilingual Patients'}
          value={localPatients.length}
          detail={isAr ? 'سجل محلي في المتصفح (عربي / إنجليزي)' : 'Browser-local demo registry (EN/AR)'}
          tone="teal"
          icon={<Users className="h-4 w-4" />}
          onClick={() => onNavigate?.('patients')}
        />
        {canOpenRx && (
          <KpiCard
            label={isAr ? 'الروشتات المسجلة (تجريبي)' : 'Prescriptions Drafted'}
            value={prescriptions.length}
            detail={
              isAr
                ? `${approvedRxCount} معتمدة · تخزين محلي`
                : `${approvedRxCount} approved · browser-local demo`
            }
            tone="blue"
            icon={<Pill className="h-4 w-4" />}
            onClick={() => onNavigate?.('prescriptions')}
          />
        )}
        {showRevenue && (
          <KpiCard
            label={isAr ? 'إيرادات تجريبية (ج.م)' : 'Demo Revenue (EGP)'}
            value={`${localDemoRevenueEgp.toLocaleString('en-US')} EGP`}
            detail={
              isAr
                ? 'مجموع رسوم المرضى المحليين التجريبيين فقط'
                : 'Sum of local demo patient fees only'
            }
            tone="teal"
            icon={<Wallet className="h-4 w-4" />}
            onClick={() => onNavigate?.('patients')}
          />
        )}
        <KpiCard
          label={isAr ? 'التخصص النشط' : 'Active Clinic Specialty'}
          value={specialty.charAt(0).toUpperCase() + specialty.slice(1)}
          detail={
            ramadanMode
              ? isAr ? 'وضع رمضان نشط' : 'Ramadan Mode ON'
              : isAr ? 'مواعيد العمل الاعتيادية' : 'Standard schedule'
          }
          tone="slate"
          icon={<Stethoscope className="h-4 w-4" />}
          onClick={() => onNavigate?.('settings')}
        />
      </div>

      {/* Looker Studio-style Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-[#0d1829]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Filters
          </span>
          <select
            aria-label="Filter by diagnosis"
            value={diagnosisFilter}
            onChange={(e) => {
              setDiagnosisFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
          >
            {diagnosisOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'All' ? 'All Diagnoses' : opt}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by sex"
            value={sexFilter}
            onChange={(e) => {
              setSexFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
          >
            {sexOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'All' ? 'All Sexes' : opt}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by red flag status"
            value={redFlagFilter}
            onChange={(e) => {
              setRedFlagFilter(e.target.value as 'All' | 'Red Flag' | 'Non-Red Flag');
              setPage(0);
            }}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="All">All Cases</option>
            <option value="Red Flag">Red Flag Only</option>
            <option value="Non-Red Flag">Non-Red Flag</option>
          </select>

          {severityOptions.length > 1 && (
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => {
                setSeverityFilter(e.target.value);
                setPage(0);
              }}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              {severityOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === 'All' ? 'All Severities' : opt}
                </option>
              ))}
            </select>
          )}

          {ageGroupFilter !== 'All' && (
            <button
              type="button"
              onClick={() => {
                setAgeGroupFilter('All');
                setPage(0);
              }}
              className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 transition hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200"
            >
              Age: {ageGroupFilter} ×
            </button>
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-lg border border-blue-200 dark:border-blue-900">
            <a
              href={PATIENT_FORM_URL}
              target="_blank"
              rel="noreferrer"
              className="bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300"
            >
              Patient Form ↗
            </a>
            <button
              type="button"
              onClick={() => setFormQr('patient')}
              title={isAr ? 'رمز QR لنموذج المريض' : 'Patient Form QR Code'}
              aria-label={isAr ? 'رمز QR لنموذج المريض' : 'Patient Form QR Code'}
              className="border-s border-blue-200 bg-blue-50 px-2 py-1.5 text-blue-700 transition hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300"
            >
              <QrCode className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="inline-flex overflow-hidden rounded-lg border border-teal-200 dark:border-teal-900">
            <a
              href={DOCTOR_FORM_URL}
              target="_blank"
              rel="noreferrer"
              className="bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 dark:bg-teal-950/40 dark:text-teal-300"
            >
              Doctor Form ↗ ({doctorsCount})
            </a>
            <button
              type="button"
              onClick={() => setFormQr('doctor')}
              title={isAr ? 'رمز QR لنموذج الطبيب' : 'Doctor Form QR Code'}
              aria-label={isAr ? 'رمز QR لنموذج الطبيب' : 'Doctor Form QR Code'}
              className="border-s border-teal-200 bg-teal-50 px-2 py-1.5 text-teal-800 transition hover:bg-teal-100 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-300"
            >
              <QrCode className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Looker Studio-style Analytics Report Canvas */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        {patients.length === 0 ? (
          <div className="p-10 text-center">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              No patient rows loaded from {casesTab}
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {casesWarning ||
                'Confirm the service account has access to the patient database spreadsheet and click Refresh data.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {/* Row 1: Scorecards + Diagnosis Bar Chart (Left) | Monthly Visit Date Area Chart (Right) */}
            <div className="grid gap-6 p-5 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-5">
                {/* Scorecards directly matching the screenshot */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-700 dark:bg-slate-800/80">
                    <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      Record Count
                    </div>
                    <div className="mt-1 text-4xl font-semibold tracking-tight text-blue-600 tabular-nums dark:text-blue-400">
                      {filteredPatients.length}
                    </div>
                    <div className="mt-1 text-xs font-medium text-blue-700 dark:text-blue-300">
                      Total Patients
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-700 dark:bg-slate-800/80">
                    <div className="text-xs font-medium text-red-600 dark:text-red-400">
                      Record Count
                    </div>
                    <div className="mt-1 text-4xl font-semibold tracking-tight text-red-600 tabular-nums dark:text-red-400">
                      {redFlagPatients.length}
                    </div>
                    <div className="mt-1 text-xs font-medium text-red-700 dark:text-red-300">
                      Red Flag Cases
                    </div>
                  </div>
                </div>

                {/* Horizontal Bar Chart: Diagnosis */}
                <div>
                  <div className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    <span className="inline-block h-2.5 w-3.5 rounded-[2px] bg-[#4285F4]" />
                    Record Count by Diagnosis (&lt;{MIN_GROUP_SIZE} suppressed)
                  </div>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={diagnosisData.slice(0, 8)}
                        layout="vertical"
                        margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tick={{ fontSize: 10, fill: '#64748b' }}
                          axisLine={{ stroke: '#cbd5e1' }}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={165}
                          tick={{ fontSize: 10.5, fill: '#475569' }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(val: string) =>
                            val.length > 30 ? `${val.slice(0, 29)}…` : val
                          }
                        />
                        <Tooltip
                          formatter={(value: unknown) => [String(value), 'Record Count']}
                          contentStyle={{
                            borderRadius: '0.5rem',
                            border: '1px solid #cbd5e1',
                            fontSize: '12px',
                          }}
                        />
                        <Bar
                          dataKey="count"
                          radius={[0, 3, 3, 0]}
                          barSize={18}
                        >
                          {diagnosisData.slice(0, 8).map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={entry.name === SUPPRESSED_LABEL ? '#94a3b8' : BLUE}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  {diagnosisResult.suppressedGroups > 0 && (
                    <p className="mt-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                      {diagnosisResult.suppressedGroups} diagnosis group(s) below {MIN_GROUP_SIZE} (
                      {diagnosisResult.suppressedCount} case(s)) combined into {SUPPRESSED_LABEL}.
                    </p>
                  )}
                </div>
              </div>

              {/* Monthly Trend Area Chart */}
              <div className="flex flex-col lg:col-span-7">
                <div className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span className="inline-block h-0.5 w-4 bg-[#4285F4]" />
                  Record Count by Visit Date (months &lt;{MIN_GROUP_SIZE} suppressed)
                </div>
                <div className="min-h-[280px] flex-1">
                  {monthlyData.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">
                      {monthlyResult.suppressedMonths > 0
                        ? `${monthlyResult.suppressedMonths} month(s) suppressed (${monthlyResult.suppressedCount} case(s) below ${MIN_GROUP_SIZE}).`
                        : 'No parseable Visit Date values found in filtered rows.'}
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={monthlyData}
                        margin={{ top: 10, right: 16, left: -20, bottom: 8 }}
                      >
                        <defs>
                          <linearGradient id="visitAreaFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={BLUE} stopOpacity={0.22} />
                            <stop offset="95%" stopColor={BLUE} stopOpacity={0.03} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="#e2e8f0" strokeDasharray="0" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 10.5, fill: '#64748b' }}
                          axisLine={{ stroke: '#cbd5e1' }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 10.5, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(value: unknown) => [String(value), 'Record Count']}
                          contentStyle={{
                            borderRadius: '0.5rem',
                            border: '1px solid #cbd5e1',
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="linear"
                          dataKey="count"
                          stroke={BLUE}
                          strokeWidth={1.75}
                          fill="url(#visitAreaFill)"
                          activeDot={{ r: 5, fill: BLUE }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
                {monthlyResult.suppressedMonths > 0 && monthlyData.length > 0 && (
                  <p className="mt-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                    {monthlyResult.suppressedMonths} month(s) with fewer than {MIN_GROUP_SIZE} cases (
                    {monthlyResult.suppressedCount} total) omitted for small-group suppression.
                  </p>
                )}
              </div>
            </div>

            {/* Row 2: Sex Pie Chart (Left) | Age Distribution Bar Chart (Right) */}
            <div className="grid gap-6 p-5 lg:grid-cols-12">
              <div className="flex items-center justify-center lg:col-span-5">
                {sexSummary.binarySuppressed ? (
                  <div className="flex h-64 w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 text-center dark:border-slate-700 dark:bg-slate-800/40">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Sex Distribution — {SUPPRESSED_LABEL}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                      Breakdown hidden because at least one non-zero group has fewer than {MIN_GROUP_SIZE}{' '}
                      cases (total: {sexSummary.suppressedCount}).
                    </p>
                  </div>
                ) : (
                  <div className="flex w-full flex-wrap items-center justify-center gap-4">
                    <div className="h-64 w-64 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={sexData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={108}
                            startAngle={90}
                            endAngle={-270}
                            labelLine={false}
                            label={({
                              cx,
                              cy,
                              midAngle,
                              innerRadius,
                              outerRadius,
                              percent,
                            }: {
                              cx?: number;
                              cy?: number;
                              midAngle?: number;
                              innerRadius?: number;
                              outerRadius?: number;
                              percent?: number;
                            }) => {
                              if (
                                cx === undefined ||
                                cy === undefined ||
                                midAngle === undefined ||
                                innerRadius === undefined ||
                                outerRadius === undefined ||
                                percent === undefined ||
                                percent < 0.05
                              ) {
                                return null;
                              }
                              const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
                              const rad = Math.PI / 180;
                              const x = cx + radius * Math.cos(-midAngle * rad);
                              const y = cy + radius * Math.sin(-midAngle * rad);
                              return (
                                <text
                                  x={x}
                                  y={y}
                                  fill="#0f172a"
                                  textAnchor="middle"
                                  dominantBaseline="central"
                                  fontSize={12}
                                  fontWeight={600}
                                >
                                  {`${(percent * 100).toFixed(1)}%`}
                                </text>
                              );
                            }}
                          >
                            {sexData.map((entry, idx) => {
                              const lower = entry.name.toLowerCase();
                              const fill =
                                entry.name === SUPPRESSED_LABEL
                                  ? '#94a3b8'
                                  : lower === 'female'
                                    ? BLUE
                                    : lower === 'male'
                                      ? ORANGE
                                      : idx % 2 === 0
                                        ? '#14b8a6'
                                        : '#64748b';
                              return <Cell key={entry.name} fill={fill} />;
                            })}
                          </Pie>
                          <Tooltip
                            formatter={(value: unknown, name: unknown) => {
                              const n = Number(value ?? 0);
                              const pct = filteredPatients.length
                                ? ((n / filteredPatients.length) * 100).toFixed(1)
                                : '0.0';
                              return [`${n} (${pct}%)`, String(name)];
                            }}
                            contentStyle={{
                              borderRadius: '0.5rem',
                              border: '1px solid #cbd5e1',
                              fontSize: '12px',
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-2">
                      {sexData.map((entry, idx) => {
                        const lower = entry.name.toLowerCase();
                        const dotClass =
                          entry.name === SUPPRESSED_LABEL
                            ? 'bg-slate-400'
                            : lower === 'female'
                              ? 'bg-[#4285F4]'
                              : lower === 'male'
                                ? 'bg-[#F59E0B]'
                                : idx % 2 === 0
                                  ? 'bg-teal-500'
                                  : 'bg-slate-500';
                        return (
                          <div key={entry.name} className="flex items-center gap-2 text-xs whitespace-nowrap">
                            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`} />
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {entry.name}
                            </span>
                            <span className="text-slate-400 tabular-nums">({entry.value})</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span>Record Count by Age {ageChartMode === 'groups' ? 'Group' : '(Exact)'}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#4285F4]" />
                        Non-red flag
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#EF4444]" />
                        Red flag
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-slate-400" />
                        {SUPPRESSED_LABEL} / split hidden
                      </span>
                    </div>
                    {ageSummary && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Mean {ageSummary.mean} yrs
                        </span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Median {ageSummary.median} yrs
                        </span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Range {ageSummary.min}–{ageSummary.max}
                        </span>
                        {ageChartMode === 'groups' && (
                          <span className="hidden text-slate-400 sm:inline">
                            · Click a bar to filter
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setAgeChartMode('groups')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition ${
                        ageChartMode === 'groups'
                          ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-300'
                          : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      Age groups
                    </button>
                    <button
                      type="button"
                      onClick={() => setAgeChartMode('exact')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition ${
                        ageChartMode === 'exact'
                          ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-300'
                          : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      Exact ages
                    </button>
                  </div>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={ageChartMode === 'groups' ? ageGroupData : exactAgeData}
                      margin={{ top: 20, right: 12, left: -18, bottom: 4 }}
                      onClick={(state) => {
                        if (ageChartMode !== 'groups' || !state?.activeLabel) return;
                        const clicked = String(state.activeLabel);
                        if (clicked === SUPPRESSED_LABEL) return;
                        setAgeGroupFilter((prev) => (prev === clicked ? 'All' : clicked));
                        setPage(0);
                      }}
                      className={ageChartMode === 'groups' ? 'cursor-pointer' : ''}
                    >
                      <defs>
                        <linearGradient id="ageBlueGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={BLUE} stopOpacity={1} />
                          <stop offset="100%" stopColor="#2563EB" stopOpacity={0.82} />
                        </linearGradient>
                        <linearGradient id="ageRedGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={RED} stopOpacity={1} />
                          <stop offset="100%" stopColor="#DC2626" stopOpacity={0.85} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: ageChartMode === 'groups' ? 11 : 9.5, fill: '#64748b' }}
                        axisLine={{ stroke: '#cbd5e1' }}
                        tickLine={false}
                        interval={ageChartMode === 'groups' ? 0 : 'preserveStartEnd'}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 10.5, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(66, 133, 244, 0.08)' }}
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const row = payload[0].payload as AgeChartRow;
                          const rfRate = row.total
                            ? ((row.redFlag / row.total) * 100).toFixed(0)
                            : '0';
                          return (
                            <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
                              <div className="font-bold text-slate-900 dark:text-white">
                                {row.isSuppressedBucket
                                  ? SUPPRESSED_LABEL
                                  : ageChartMode === 'groups'
                                    ? `Age ${row.label}`
                                    : `Age ${row.label} yrs`}
                              </div>
                              <div className="mt-1.5 space-y-1 text-[11px] tabular-nums">
                                <div className="flex items-center justify-between gap-4">
                                  <span className="text-slate-500 dark:text-slate-400">Total cases</span>
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {row.total} ({row.pct}%)
                                  </span>
                                </div>
                                {row.suppressedSplit ? (
                                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                    {row.isSuppressedBucket
                                      ? `Combined total of age groups with <${MIN_GROUP_SIZE} cases.`
                                      : `Risk split suppressed (<${MIN_GROUP_SIZE} in subgroup).`}
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-center justify-between gap-4">
                                      <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                        <span className="h-2 w-2 rounded-full bg-[#4285F4]" />
                                        Non-red flag
                                      </span>
                                      <span className="font-semibold text-blue-700 dark:text-blue-300">
                                        {row.nonRedFlag}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-4">
                                      <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                        <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
                                        Red flag
                                      </span>
                                      <span className="font-semibold text-red-600 dark:text-red-400">
                                        {row.redFlag} ({rfRate}%)
                                      </span>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey="nonRedFlag"
                        stackId="age"
                        fill="url(#ageBlueGrad)"
                        maxBarSize={ageChartMode === 'groups' ? 54 : 28}
                        radius={[0, 0, 0, 0]}
                      />
                      <Bar
                        dataKey="redFlag"
                        stackId="age"
                        fill="url(#ageRedGrad)"
                        maxBarSize={ageChartMode === 'groups' ? 54 : 28}
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="suppressed"
                        stackId="age"
                        fill="#94a3b8"
                        maxBarSize={ageChartMode === 'groups' ? 54 : 28}
                        radius={[6, 6, 0, 0]}
                      >
                        {ageChartMode === 'groups' && (
                          <LabelList
                            dataKey="total"
                            position="top"
                            fill="#475569"
                            fontSize={11}
                            fontWeight={600}
                            formatter={(v: unknown) => (Number(v) > 0 ? String(v) : '')}
                          />
                        )}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Row 3: Red Flag Cases Table (Exact columns from screenshot) */}
            <div className="p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>Red Flag Cases — Synthetic Demo QA ({searchedRedFlags.length})</span>
                    <span className="rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      Synthetic Only · Not Real Patients
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                    Row-level academic QA review records only — excluded from aggregate AI snapshots and never for patient care.
                  </p>
                </div>
                <input
                  value={tableSearch}
                  onChange={(e) => {
                    setTableSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search synthetic Patient ID, diagnosis, red flag…"
                  className="w-72 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-900"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-[#e8eef7] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                    <tr>
                      <th className="w-10 px-4 py-2.5 font-semibold">#</th>
                      <th className="whitespace-nowrap px-3 py-2.5 font-semibold">Patient ID</th>
                      <th className="px-3 py-2.5 font-semibold">Diagnosis</th>
                      <th className="px-3 py-2.5 font-semibold">Red Flag Details</th>
                      <th className="px-3 py-2.5 font-semibold">Recommended Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pageRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                        >
                          No red-flag cases match the current filters.
                        </td>
                      </tr>
                    ) : (
                      pageRows.map((row, idx) => (
                        <tr
                          key={`${row['Patient ID']}-${row._row}`}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-2.5 text-slate-400 tabular-nums">
                            {pageStart + idx + 1}.
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-slate-900 dark:text-white">
                            {clean(row['Patient ID'] || row.Case_ID)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                            {clean(row.Diagnosis)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 dark:text-slate-200">
                            {clean(row['Red Flag Details'] || row.Red_Flags)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                            {clean(row['Recommended Action'], 'Clinician review required')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>
                  Data Last Updated:{' '}
                  {syncedAt && !Number.isNaN(new Date(syncedAt).getTime())
                    ? new Date(syncedAt).toLocaleString()
                    : syncedAt || '—'}
                </span>
                <div className="flex items-center gap-3 tabular-nums">
                  <span>
                    {searchedRedFlags.length === 0
                      ? '0 - 0 / 0'
                      : `${pageStart + 1} - ${Math.min(
                          pageStart + PAGE_SIZE,
                          searchedRedFlags.length
                        )} / ${searchedRedFlags.length}`}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safePage === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className="rounded border border-slate-200 px-2 py-0.5 disabled:opacity-30 dark:border-slate-700"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages - 1}
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      className="rounded border border-slate-200 px-2 py-0.5 disabled:opacity-30 dark:border-slate-700"
                    >
                      ›
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Secondary Clinical Panels preserved from OrthoClinic Command Center */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="SOAP safety queue" sub={`${reports.length} live reports`}>
          {reports.length === 0 ? (
            <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
              No SOAP reports found in the SOAP_Reports tab yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {[
                ...flaggedReports,
                ...uncertainReports,
                ...pendingReports.filter(
                  (r) => !flaggedReports.includes(r) && !uncertainReports.includes(r)
                ),
              ]
                .slice(0, 4)
                .map((r) => {
                  const statusStr = clean(r.Red_Flag_Status, r.Review_Status).toLowerCase();
                  const pillLabel = statusStr.includes('flagged')
                    ? 'Urgent review'
                    : statusStr.includes('indeterminate')
                      ? 'Clarify'
                      : 'Pending';
                  return (
                    <button
                      key={r.Report_ID}
                      type="button"
                      onClick={() => onOpenReport(r.Report_ID)}
                      className="flex w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-teal-400 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700/40"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {clean(r.Case_ID)}
                        </div>
                        <p className="mt-0.5 break-words text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                          {excerpt(r.Patient_Summary, 80)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-1 text-[9px] font-bold ${tone(
                          clean(r.Red_Flag_Status, r.Review_Status)
                        )}`}
                      >
                        {pillLabel}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}
        </Panel>

        <Panel
          title="Cases by anatomical region"
          sub={
            hasStructuredRegions
              ? `Structured Anatomical_Region · <${MIN_GROUP_SIZE} suppressed`
              : 'Unavailable · no structured column'
          }
        >
          {hasStructuredRegions ? (
            <Bars items={regionCounts} limit={5} />
          ) : (
            <div className="space-y-2.5 text-xs leading-5 text-slate-600 dark:text-slate-300">
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/50">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  Unavailable in audited source schema
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  No structured <code>Anatomical_Region</code> column exists in the external cases
                  sheet. Values are intentionally not derived from free-text{' '}
                  <code>Main Complaint</code>.
                </p>
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Other unavailable KPI metrics
                </div>
                {UNAVAILABLE_KPI_METRICS.filter((m) => m.key !== 'anatomicalRegion').map((m) => (
                  <div
                    key={m.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] dark:border-slate-700"
                  >
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {isAr ? m.labelAr : m.labelEn}
                    </span>
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      {isAr ? 'غير متاح' : 'Unavailable'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>

        <Panel title="AI data consultation" sub="Server-side Gemini · aggregate data only">
          <p className="mb-2.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
            Ask about counts, diagnosis patterns, age groups, sex split, trends or red-flag totals.
            Only aggregate counts are sent.
          </p>
          <textarea
            value={consultQuestion}
            onChange={(e) => setConsultQuestion(e.target.value)}
            rows={2}
            placeholder="Which diagnosis has the most cases and how many red flags?"
            className="w-full resize-y rounded-xl border border-slate-300 bg-white p-2.5 text-xs leading-5 outline-none focus:border-teal-600 dark:border-slate-600 dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={askConsult}
            disabled={consultLoading || !consultQuestion.trim()}
            className="mt-2.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-teal-800 disabled:opacity-40 dark:bg-teal-800"
          >
            {consultLoading ? 'Generating…' : 'Ask AI about clinic data'}
          </button>
          {consultError && (
            <p
              role="alert"
              className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-[11px] leading-5 text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
            >
              {consultError}
            </p>
          )}
          {consultAnswer && (
            <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50 p-3 dark:border-teal-900 dark:bg-teal-950/30">
              <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-teal-800 dark:text-teal-200">
                AI-generated answer · verify before use
              </div>
              <p className="whitespace-pre-wrap break-words text-xs leading-5 text-slate-800 dark:text-slate-100">
                {consultAnswer}
              </p>
              <p className="mt-2 border-t border-teal-200 pt-2 text-[10px] leading-4 text-slate-600 dark:border-teal-900 dark:text-slate-300">
                {consultLimitations}
              </p>
            </div>
          )}
        </Panel>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        <b>Academic demonstration:</b> all {patients.length} live case-log entries loaded from
        Google Sheets are synthetic. They are not real patients, prevalence estimates, clinical
        outcomes or a basis for patient-care decisions.
      </div>

      <QrCodeModal
        open={formQr !== null}
        title={
          formQr === 'doctor'
            ? isAr ? 'نموذج تقييم الطبيب (Google Form)' : 'Doctor Assessment Google Form'
            : isAr ? 'نموذج تسجيل المريض (Google Form)' : 'Patient Intake Google Form'
        }
        referenceId={formQr === 'doctor' ? 'DOCTOR-FORM' : 'PATIENT-FORM'}
        value={formQr === 'doctor' ? DOCTOR_FORM_URL : PATIENT_FORM_URL}
        subtitle={
          formQr === 'doctor'
            ? isAr ? 'امسح الرمز لفتح نموذج تقييم الطبيب' : 'Scan to open the Doctor Assessment Form'
            : isAr ? 'امسح الرمز لفتح نموذج تسجيل المريض' : 'Scan to open the Patient Intake Form'
        }
        onClose={() => setFormQr(null)}
      />
    </div>
  );
}
