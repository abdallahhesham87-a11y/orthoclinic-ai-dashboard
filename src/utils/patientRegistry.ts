import { normalizePatientId } from './localPatientSafety.ts';
import { isExplicitRedFlagRow, isExplicitSoapRedFlagStatus } from './privacy.ts';

export type RegistryRow = Record<string, string | number | undefined> & { _row?: number };

export type PatientSourceLabel = 'Cases DB' | 'Doctor Form' | 'SOAP Report';

export interface DuplicateRecordGroup {
  normalizedId: string;
  displayId: string;
  source: PatientSourceLabel;
  count: number;
  rowNumbers: number[];
  reportIds: string[];
  rawIds: string[];
  hasCasingMismatch: boolean;
}

export interface UnifiedPatientEntry {
  id: string;
  normalizedId: string;
  source: PatientSourceLabel;
  sources: PatientSourceLabel[];
  diagnosis: string;
  region: string;
  age: string;
  sex: string;
  visitDate: string;
  redFlag: boolean;
  redFlagDetails: string;
  complaint: string;
  action: string;
  linkedCaseRows: RegistryRow[];
  linkedDoctorRows: RegistryRow[];
  linkedReports: RegistryRow[];
  hasDuplicateRecord: boolean;
  duplicateReasons: string[];
}

export interface RegistryCounts {
  totalUnique: number;
  casesRows: number;
  casesUnique: number;
  doctorsRows: number;
  doctorsUnique: number;
  reportsRows: number;
  reportsUniqueCases: number;
  casesOnly: number;
  doctorsOnly: number;
  reportsOnly: number;
  overlapCount: number;
}

export interface UnifiedPatientRegistry {
  unified: UnifiedPatientEntry[];
  counts: RegistryCounts;
  duplicates: {
    cases: DuplicateRecordGroup[];
    doctors: DuplicateRecordGroup[];
    reports: DuplicateRecordGroup[];
    all: DuplicateRecordGroup[];
    casingConflicts: Array<{ normalizedId: string; rawIds: string[] }>;
  };
}

function cleanStr(value: unknown, fallback = 'Not documented'): string {
  const s = String(value ?? '').trim();
  return s || fallback;
}

function recordRowId(
  map: Map<string, { displayId: string; rowNumbers: number[]; reportIds: string[]; rawIds: Set<string>; count: number }>,
  rawId: string,
  rowNum: number | undefined,
  reportId?: string
): void {
  const norm = normalizePatientId(rawId);
  if (!norm) return;
  const existing = map.get(norm);
  if (existing) {
    existing.count += 1;
    if (typeof rowNum === 'number') existing.rowNumbers.push(rowNum);
    if (reportId) existing.reportIds.push(reportId);
    existing.rawIds.add(rawId);
  } else {
    map.set(norm, {
      displayId: rawId,
      rowNumbers: typeof rowNum === 'number' ? [rowNum] : [],
      reportIds: reportId ? [reportId] : [],
      rawIds: new Set([rawId]),
      count: 1,
    });
  }
}

function extractDuplicates(
  map: Map<string, { displayId: string; rowNumbers: number[]; reportIds: string[]; rawIds: Set<string>; count: number }>,
  source: PatientSourceLabel
): DuplicateRecordGroup[] {
  const out: DuplicateRecordGroup[] = [];
  for (const [normalizedId, entry] of map.entries()) {
    if (entry.count > 1) {
      const rawIds = Array.from(entry.rawIds);
      out.push({
        normalizedId,
        displayId: entry.displayId,
        source,
        count: entry.count,
        rowNumbers: entry.rowNumbers,
        reportIds: entry.reportIds,
        rawIds,
        hasCasingMismatch: rawIds.length > 1,
      });
    }
  }
  return out.sort((a, b) => a.displayId.localeCompare(b.displayId));
}

export function buildUnifiedPatientRegistry(
  patients: RegistryRow[],
  doctors: RegistryRow[],
  reports: RegistryRow[]
): UnifiedPatientRegistry {
  const byNorm = new Map<string, UnifiedPatientEntry>();
  const caseSeen = new Map<string, { displayId: string; rowNumbers: number[]; reportIds: string[]; rawIds: Set<string>; count: number }>();
  const doctorSeen = new Map<string, { displayId: string; rowNumbers: number[]; reportIds: string[]; rawIds: Set<string>; count: number }>();
  const reportSeen = new Map<string, { displayId: string; rowNumbers: number[]; reportIds: string[]; rawIds: Set<string>; count: number }>();
  const allRawIds = new Map<string, Set<string>>();

  const trackRaw = (norm: string, raw: string) => {
    if (!norm || !raw) return;
    if (!allRawIds.has(norm)) allRawIds.set(norm, new Set());
    allRawIds.get(norm)!.add(raw);
  };

  for (const p of patients) {
    const id = cleanStr(p['Patient ID'] || p.Case_ID, `ROW-${p._row ?? 0}`);
    const norm = normalizePatientId(id);
    if (!norm) continue;
    recordRowId(caseSeen, id, p._row);
    trackRaw(norm, id);

    const existing = byNorm.get(norm);
    if (!existing) {
      byNorm.set(norm, {
        id,
        normalizedId: norm,
        source: 'Cases DB',
        sources: ['Cases DB'],
        diagnosis: cleanStr(p.Diagnosis || p.Primary_Diagnosis, 'Unspecified'),
        region: cleanStr(p.Anatomical_Region, 'Not recorded'),
        age: cleanStr(p.Age, '—'),
        sex: cleanStr(p.Sex, '—'),
        visitDate: cleanStr(p['Visit Date'] || p.Encounter_Date || p.Visit_Date, '—'),
        redFlag: isExplicitRedFlagRow(p),
        redFlagDetails: cleanStr(p['Red Flag Details'] || p.Red_Flags, 'None documented'),
        complaint: cleanStr(p['Main Complaint'] || p.Chief_Complaint, 'See source sheet'),
        action: cleanStr(p['Recommended Action'], 'Clinician review required'),
        linkedCaseRows: [p],
        linkedDoctorRows: [],
        linkedReports: [],
        hasDuplicateRecord: false,
        duplicateReasons: [],
      });
    } else {
      existing.linkedCaseRows.push(p);
      if (!existing.sources.includes('Cases DB')) existing.sources.push('Cases DB');
      if (isExplicitRedFlagRow(p)) existing.redFlag = true;
    }
  }

  for (const d of doctors) {
    const id = cleanStr(d.Case_ID || d['Case ID'] || d.Patient_ID, '');
    const norm = normalizePatientId(id);
    if (!norm) continue;
    recordRowId(doctorSeen, id, d._row);
    trackRaw(norm, id);

    const existing = byNorm.get(norm);
    if (!existing) {
      byNorm.set(norm, {
        id,
        normalizedId: norm,
        source: 'Doctor Form',
        sources: ['Doctor Form'],
        diagnosis: cleanStr(
          d['Primary working diagnosis'] ||
            d.Working_Diagnosis ||
            d['Working Diagnosis'] ||
            d.Suspected_Diagnosis ||
            d.Diagnosis,
          'Submitted via Doctor Form'
        ),
        region: cleanStr(d.Anatomical_Region || d.Region, 'Not recorded'),
        age: cleanStr(d.Age, '—'),
        sex: cleanStr(d.Sex, '—'),
        visitDate: cleanStr(d['Encounter date'] || d.Encounter_Date || d.Assessment_Date || d.Timestamp, '—'),
        redFlag: isExplicitRedFlagRow(d),
        redFlagDetails: cleanStr(
          d['Are there red flags requiring escalation?'] || d.Red_Flags || d['Red Flag Assessment'],
          'Verify in Doctor_Responses'
        ),
        complaint: cleanStr(d.Chief_Complaint || d['Main Complaint'], 'See Doctor_Responses sheet'),
        action: cleanStr(d['Referral or escalation plan'] || d.Referral_Plan, 'Review form submission'),
        linkedCaseRows: [],
        linkedDoctorRows: [d],
        linkedReports: [],
        hasDuplicateRecord: false,
        duplicateReasons: [],
      });
    } else {
      existing.linkedDoctorRows.push(d);
      if (!existing.sources.includes('Doctor Form')) existing.sources.push('Doctor Form');
      if (isExplicitRedFlagRow(d)) existing.redFlag = true;
    }
  }

  for (const r of reports) {
    const id = cleanStr(r.Case_ID, '');
    const norm = normalizePatientId(id);
    if (!norm) continue;
    const reportId = cleanStr(r.Report_ID, typeof r._row === 'number' ? `ROW-${r._row}` : '');
    recordRowId(reportSeen, id, r._row, reportId || undefined);
    trackRaw(norm, id);

    const existing = byNorm.get(norm);
    if (!existing) {
      byNorm.set(norm, {
        id,
        normalizedId: norm,
        source: 'SOAP Report',
        sources: ['SOAP Report'],
        diagnosis: cleanStr(r.Patient_Summary, 'SOAP case').slice(0, 80),
        region: 'See SOAP report',
        age: '—',
        sex: '—',
        visitDate: cleanStr(r.Generated_At, '—'),
        redFlag: isExplicitSoapRedFlagStatus(r.Red_Flag_Status),
        redFlagDetails: cleanStr(r.Red_Flag_Status, 'Check SOAP safety status'),
        complaint: 'See linked SOAP draft',
        action: cleanStr(r.Review_Status, 'Pending doctor review'),
        linkedCaseRows: [],
        linkedDoctorRows: [],
        linkedReports: [r],
        hasDuplicateRecord: false,
        duplicateReasons: [],
      });
    } else {
      existing.linkedReports.push(r);
      if (!existing.sources.includes('SOAP Report')) existing.sources.push('SOAP Report');
      if (isExplicitSoapRedFlagStatus(r.Red_Flag_Status)) existing.redFlag = true;
    }
  }

  const casesDuplicates = extractDuplicates(caseSeen, 'Cases DB');
  const doctorDuplicates = extractDuplicates(doctorSeen, 'Doctor Form');
  const reportDuplicates = extractDuplicates(reportSeen, 'SOAP Report');
  const allDuplicates = [...casesDuplicates, ...doctorDuplicates, ...reportDuplicates];

  const casingConflicts: Array<{ normalizedId: string; rawIds: string[] }> = [];
  for (const [normalizedId, set] of allRawIds.entries()) {
    if (set.size > 1) {
      casingConflicts.push({ normalizedId, rawIds: Array.from(set).sort() });
    }
  }

  // Annotate unified entries with duplicate reasons so rows never look clean when duplicated
  for (const entry of byNorm.values()) {
    const reasons: string[] = [];
    if (entry.linkedCaseRows.length > 1) {
      reasons.push(`${entry.linkedCaseRows.length} Cases DB rows`);
    }
    if (entry.linkedDoctorRows.length > 1) {
      reasons.push(`${entry.linkedDoctorRows.length} Doctor Form rows`);
    }
    if (entry.linkedReports.length > 1) {
      const rids = entry.linkedReports
        .map((r) => cleanStr(r.Report_ID, ''))
        .filter(Boolean)
        .join(', ');
      reasons.push(
        rids
          ? `${entry.linkedReports.length} SOAP reports (${rids})`
          : `${entry.linkedReports.length} SOAP reports`
      );
    }
    const casing = casingConflicts.find((c) => c.normalizedId === entry.normalizedId);
    if (casing) {
      reasons.push(`ID spelling mismatch (${casing.rawIds.join(' / ')})`);
    }
    if (reasons.length > 0) {
      entry.hasDuplicateRecord = true;
      entry.duplicateReasons = reasons;
    }
  }

  const unified = Array.from(byNorm.values());
  const casesOnly = unified.filter(
    (e) => e.sources.length === 1 && e.sources[0] === 'Cases DB'
  ).length;
  const doctorsOnly = unified.filter(
    (e) => e.sources.length === 1 && e.sources[0] === 'Doctor Form'
  ).length;
  const reportsOnly = unified.filter(
    (e) => e.sources.length === 1 && e.sources[0] === 'SOAP Report'
  ).length;
  const overlapCount = unified.filter((e) => e.sources.length > 1).length;

  return {
    unified,
    counts: {
      totalUnique: unified.length,
      casesRows: patients.length,
      casesUnique: caseSeen.size,
      doctorsRows: doctors.length,
      doctorsUnique: doctorSeen.size,
      reportsRows: reports.length,
      reportsUniqueCases: reportSeen.size,
      casesOnly,
      doctorsOnly,
      reportsOnly,
      overlapCount,
    },
    duplicates: {
      cases: casesDuplicates,
      doctors: doctorDuplicates,
      reports: reportDuplicates,
      all: allDuplicates,
      casingConflicts,
    },
  };
}
