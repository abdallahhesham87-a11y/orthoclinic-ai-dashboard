export const MIN_GROUP_SIZE = 3;
export const SUPPRESSED_LABEL = 'Suppressed (<3)';

/**
 * Canonical age bands aligned with KPI_Definitions row 6:
 * 18–29, 30–44, 45–59, and 60+ (plus Under 18 / Not recorded only if present).
 */
export const AGE_GROUP_ORDER = [
  'Under 18',
  '18–29',
  '30–44',
  '45–59',
  '60+',
  'Not recorded',
] as const;

export type AgeGroupLabel = (typeof AGE_GROUP_ORDER)[number];

export function getAgeGroup(rawAge: unknown): AgeGroupLabel {
  const s = String(rawAge ?? '').trim();
  if (!s) return 'Not recorded';
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return 'Not recorded';
  if (n < 18) return 'Under 18';
  if (n <= 29) return '18–29';
  if (n <= 44) return '30–44';
  if (n <= 59) return '45–59';
  return '60+';
}

export interface GroupedSuppressionResult<T> {
  items: T[];
  suppressedCount: number;
  suppressedGroups: number;
}

/**
 * Suppresses small aggregate groups (< minSize) by combining them into a single
 * "Suppressed (<3)" bucket when any non-zero group falls below the threshold.
 */
export function suppressSmallTupleCounts(
  entries: [string, number][],
  minSize: number = MIN_GROUP_SIZE
): GroupedSuppressionResult<[string, number]> {
  const visible: [string, number][] = [];
  let suppressedCount = 0;
  let suppressedGroups = 0;

  for (const [label, count] of entries) {
    if (count >= minSize) {
      visible.push([label, count]);
    } else if (count > 0) {
      suppressedCount += count;
      suppressedGroups += 1;
    }
  }

  const items: [string, number][] = [...visible];
  if (suppressedCount > 0) {
    items.push([SUPPRESSED_LABEL, suppressedCount]);
  }
  items.sort((a, b) => b[1] - a[1]);

  return { items, suppressedCount, suppressedGroups };
}

export function suppressSmallNamedCounts(
  entries: { name: string; count: number }[],
  minSize: number = MIN_GROUP_SIZE
): GroupedSuppressionResult<{ name: string; count: number }> {
  const res = suppressSmallTupleCounts(
    entries.map((e) => [e.name, e.count]),
    minSize
  );
  return {
    items: res.items.map(([name, count]) => ({ name, count })),
    suppressedCount: res.suppressedCount,
    suppressedGroups: res.suppressedGroups,
  };
}

export function suppressSmallPieSlices<T extends { name: string; value: number; color?: string }>(
  entries: T[],
  minSize: number = MIN_GROUP_SIZE
): GroupedSuppressionResult<{ name: string; value: number; color?: string }> {
  const visible: { name: string; value: number; color?: string }[] = [];
  let suppressedCount = 0;
  let suppressedGroups = 0;

  for (const entry of entries) {
    if (entry.value >= minSize) {
      visible.push({ name: entry.name, value: entry.value, color: entry.color });
    } else if (entry.value > 0) {
      suppressedCount += entry.value;
      suppressedGroups += 1;
    }
  }

  const items = [...visible];
  if (suppressedCount > 0) {
    items.push({ name: SUPPRESSED_LABEL, value: suppressedCount, color: '#94a3b8' });
  }

  return { items, suppressedCount, suppressedGroups };
}

/**
 * Returns true if any non-zero count in a binary or small breakdown is below minSize.
 * Used to avoid exposing small cells via complement subtraction from the known total.
 */
export function hasSmallNonZeroGroup(
  counts: number[],
  minSize: number = MIN_GROUP_SIZE
): boolean {
  return counts.some((n) => n > 0 && n < minSize);
}

/**
 * Returns true if at least one row contains a non-empty structured value for key.
 * Never infers missing fields from unstructured free text.
 */
export function hasStructuredField(
  rows: Record<string, unknown>[],
  key: string
): boolean {
  return rows.some((r) => String(r[key] ?? '').trim() !== '');
}

export const UNAVAILABLE_KPI_METRICS = [
  {
    key: 'anatomicalRegion',
    labelEn: 'Anatomical Region',
    labelAr: 'المنطقة التشريحية',
    reasonEn: 'No structured Anatomical_Region column in audited external cases sheet (not derived from Main Complaint).',
    reasonAr: 'لا يوجد عمود منظم للمنطقة التشريحية في جدول الحالات (لا يُستنتج من الشكوى النصية).',
  },
  {
    key: 'painScore',
    labelEn: 'Mean Pain Score',
    labelAr: 'متوسط درجة الألم',
    reasonEn: 'No numeric Pain Score column in audited external cases sheet.',
    reasonAr: 'لا يوجد عمود رقمي لدرجة الألم في جدول الحالات.',
  },
  {
    key: 'traumaFlag',
    labelEn: 'Trauma Case Count',
    labelAr: 'عدد حالات الإصابات (Trauma)',
    reasonEn: 'No separate structured Trauma Flag column in audited external cases sheet.',
    reasonAr: 'لا يوجد عمود منظم منفصل لحالات الإصابات في جدول الحالات.',
  },
] as const;

/**
 * Explicit structured red-flag status check.
 * Matches ONLY explicit structured status values and never infers red flags
 * from free-text narratives.
 */
export function isExplicitRedFlagStatus(value: unknown): boolean {
  const norm = String(value ?? "").trim().toUpperCase();
  return norm === "YES" || norm === "TRUE" || norm === "FLAGGED" || norm === "URGENT";
}

/**
 * Checks ONLY explicit structured red-flag status columns on a case or doctor
 * row. Never inspects free-text Red Flag Details / Red_Flags narrative columns.
 */
export function isExplicitRedFlagRow(row: Record<string, unknown>): boolean {
  const candidates = [
    row["Red Flag Status"],
    row.Red_Flag_Status,
    row["Are there red flags requiring escalation?"],
  ];
  for (const raw of candidates) {
    const trimmed = String(raw ?? "").trim();
    if (!trimmed) continue;
    const upper = trimmed.toUpperCase();
    if (
      upper === "NO" ||
      upper.startsWith("NO ") ||
      upper === "FALSE" ||
      upper === "CLEAR" ||
      upper === "NONE" ||
      upper === "INDETERMINATE"
    ) {
      return false;
    }
    return isExplicitRedFlagStatus(trimmed);
  }
  return false;
}

/**
 * Explicit structured check for SOAP_Reports.Red_Flag_Status values such as
 * "FLAGGED — ...", "URGENT", or "NO RED FLAG DOCUMENTED".
 */
export function isExplicitSoapRedFlagStatus(value: unknown): boolean {
  const norm = String(value ?? "").trim().toLowerCase();
  if (
    !norm ||
    norm === "no" ||
    norm.startsWith("no ") ||
    norm.startsWith("no red flag") ||
    norm === "false" ||
    norm === "clear" ||
    norm === "none" ||
    norm.includes("indeterminate")
  ) {
    return false;
  }
  return (
    norm === "flagged" ||
    norm.startsWith("flagged ") ||
    norm.startsWith("flagged—") ||
    norm.startsWith("flagged-") ||
    norm === "urgent" ||
    norm.startsWith("urgent ") ||
    norm.startsWith("urgent—") ||
    norm.startsWith("urgent-") ||
    norm === "yes" ||
    norm === "true"
  );
}
