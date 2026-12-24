/**
 * Groups rows by FULL diagnosis string so distinct diagnoses that share the
 * same truncated prefix never collide in a single bar/entry.
 */
export function buildDiagnosisGroups<T>(
  items: ReadonlyArray<T>,
  getDiagnosis: (item: T) => string,
  isRedFlag: (item: T) => boolean,
  maxLabelLength = 20
): Array<{ fullName: string; label: string; cases: number; redFlags: number }> {
  const byFull = new Map<string, { fullName: string; cases: number; redFlags: number }>();

  for (const item of items) {
    const fullName = getDiagnosis(item).trim() || 'Unspecified';
    const existing = byFull.get(fullName);
    if (existing) {
      existing.cases += 1;
      if (isRedFlag(item)) existing.redFlags += 1;
    } else {
      byFull.set(fullName, {
        fullName,
        cases: 1,
        redFlags: isRedFlag(item) ? 1 : 0,
      });
    }
  }

  // First pass: truncate labels; detect any shortened label collisions across distinct full names
  const rows = Array.from(byFull.values());
  const shortCounts = new Map<string, number>();
  for (const r of rows) {
    const short = r.fullName.length > maxLabelLength ? `${r.fullName.slice(0, maxLabelLength - 1)}…` : r.fullName;
    shortCounts.set(short, (shortCounts.get(short) ?? 0) + 1);
  }

  return rows.map((r) => {
    const short = r.fullName.length > maxLabelLength ? `${r.fullName.slice(0, maxLabelLength - 1)}…` : r.fullName;
    // Keep full diagnosis label when truncation would collide with another diagnosis
    const label = (shortCounts.get(short) ?? 0) > 1 ? r.fullName : short;
    return {
      fullName: r.fullName,
      label,
      cases: r.cases,
      redFlags: r.redFlags,
    };
  });
}
