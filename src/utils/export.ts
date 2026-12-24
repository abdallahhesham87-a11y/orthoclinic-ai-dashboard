export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Neutralizes spreadsheet formula injection by prefixing cells that begin with
 * =, +, -, @, tab, or carriage return (even after leading whitespace) with a
 * single quote, and properly RFC-4180 quotes values containing delimiters.
 */
export function csvCell(val: unknown): string {
  const raw = String(val ?? '');
  const needsFormulaGuard =
    /^[=+\-@\t\r]/.test(raw) || /^[ \n]*[=+\-@\t\r]/.test(raw);
  const flattened = raw.replace(/[\r\n]+/g, ' ');
  const safe = needsFormulaGuard ? `'${flattened}` : flattened;
  if (safe.includes(',') || safe.includes('"') || safe.includes(';') || needsFormulaGuard) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>): void {
  if (!rows.length) return;
  const headers = Array.from(
    new Set(rows.flatMap((r) => Object.keys(r).filter((k) => k !== '_row')))
  );
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => headers.map((h) => csvCell(r[h])).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
