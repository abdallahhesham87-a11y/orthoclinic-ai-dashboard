export interface PrintableDocumentOptions {
  title: string;
  subtitle?: string;
  bodyHtml: string;
  dir?: 'ltr' | 'rtl';
  footerNote?: string;
  generatedAt?: string;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPrintableDocument({
  title,
  subtitle,
  bodyHtml,
  dir = 'ltr',
  footerNote = 'OrthoClinic AI · Synthetic demonstration prototype. Not for real patient care. Clinician verification mandatory.',
  generatedAt,
}: PrintableDocumentOptions): string {
  const stamp = generatedAt || new Date().toLocaleString(dir === 'rtl' ? 'ar-EG' : 'en-GB');
  const lang = dir === 'rtl' ? 'ar' : 'en';

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — OrthoClinic AI</title>
  <style>
    @page {
      size: A4;
      margin: 14mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: ${dir === 'rtl' ? '"Noto Naskh Arabic", "Segoe UI", Tahoma, Arial, sans-serif' : '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'};
      font-size: 12px;
      line-height: 1.55;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc {
      max-width: 960px;
      margin: 0 auto;
      padding: 20px 24px 28px;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #0d9488;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .brand {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #0f766e;
    }
    .doc-title {
      margin: 4px 0 2px;
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.25;
    }
    .doc-subtitle {
      margin: 0;
      font-size: 11px;
      color: #475569;
    }
    .doc-meta {
      text-align: ${dir === 'rtl' ? 'left' : 'right'};
      font-size: 10px;
      color: #64748b;
      white-space: nowrap;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 10px;
      font-weight: 700;
      background: #f0fdfa;
      color: #0f766e;
      border: 1px solid #99f6e4;
      margin-inline-end: 4px;
    }
    .badge-warn {
      background: #fffbeb;
      color: #92400e;
      border-color: #fde68a;
    }
    .badge-danger {
      background: #fff1f2;
      color: #9f1239;
      border-color: #fecdd3;
    }
    .section {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px 14px;
      margin-bottom: 12px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .section-muted {
      background: #f8fafc;
    }
    .section-warn {
      background: #fffbeb;
      border-color: #fcd34d;
    }
    .section h2, .section h3, .section h4 {
      margin: 0 0 6px;
      color: #0f172a;
      font-size: 13px;
      font-weight: 700;
    }
    .section p {
      margin: 0 0 6px;
    }
    .section p:last-child {
      margin-bottom: 0;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .grid-4 {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px;
    }
    .kpi {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px;
      background: #f8fafc;
    }
    .kpi-label {
      font-size: 10px;
      color: #475569;
    }
    .kpi-value {
      font-size: 18px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
    }
    .kpi-note {
      font-size: 9.5px;
      color: #64748b;
      margin-top: 2px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 12px;
      font-size: 11px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: ${dir === 'rtl' ? 'right' : 'left'};
      vertical-align: top;
      word-break: break-word;
    }
    th {
      background: #f1f5f9;
      font-weight: 700;
      color: #0f172a;
    }
    pre, code {
      font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10.5px;
    }
    .pre-block {
      white-space: pre-wrap;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 10px;
      margin-top: 4px;
    }
    ul {
      margin: 4px 0 0;
      padding-inline-start: 18px;
    }
    li {
      margin-bottom: 3px;
    }
    .qr-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 18px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      margin: 12px auto;
      max-width: 320px;
    }
    .doc-footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 9.5px;
      color: #64748b;
    }
    .print-toolbar {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding: 10px 24px;
      background: #f1f5f9;
      border-bottom: 1px solid #cbd5e1;
    }
    .print-toolbar button {
      background: #0f766e;
      color: #fff;
      border: 0;
      border-radius: 6px;
      padding: 6px 14px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    @media print {
      .print-toolbar {
        display: none !important;
      }
      .doc {
        padding: 0;
        max-width: none;
      }
    }
  </style>
</head>
<body>
  <div class="doc">
    <div class="doc-header">
      <div>
        <div class="brand">OrthoClinic AI · Clinical Intelligence Prototype</div>
        <h1 class="doc-title">${escapeHtml(title)}</h1>
        ${subtitle ? `<p class="doc-subtitle">${escapeHtml(subtitle)}</p>` : ''}
      </div>
      <div class="doc-meta">
        <div>${escapeHtml(stamp)}</div>
        <div>Synthetic / Academic Record</div>
      </div>
    </div>
    ${bodyHtml}
    <div class="doc-footer">
      <span>${escapeHtml(footerNote)}</span>
      <span>${escapeHtml(title)}</span>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Extract a rendered DOM element into clean printable HTML while preserving
 * SVG diagrams (such as QR codes) and stripping interactive/print-hidden controls.
 */
export function snapshotElementForPrint(element: HTMLElement | null): string {
  if (!element) return '<p>No printable content available.</p>';
  const clone = element.cloneNode(true) as HTMLElement;

  // Strip buttons, inputs that are controls, and print:hidden blocks
  clone.querySelectorAll('.print\\:hidden, button[aria-label="Close"], .no-print').forEach((el) => {
    el.remove();
  });

  // Convert text inputs/checkboxes/textareas inside forms into readable static text
  clone.querySelectorAll('input').forEach((input) => {
    const span = document.createElement('span');
    if (input.type === 'checkbox') {
      span.textContent = input.checked ? '☑ ' : '☐ ';
      span.style.fontWeight = '700';
      span.style.color = input.checked ? '#0f766e' : '#64748b';
    } else {
      span.textContent = input.value || '—';
      span.style.fontWeight = '600';
    }
    input.replaceWith(span);
  });

  clone.querySelectorAll('textarea').forEach((ta) => {
    const div = document.createElement('div');
    div.className = 'pre-block';
    div.textContent = ta.value || '—';
    ta.replaceWith(div);
  });

  clone.querySelectorAll('select').forEach((sel) => {
    const span = document.createElement('span');
    span.textContent = sel.options[sel.selectedIndex]?.text || sel.value || '—';
    span.style.fontWeight = '600';
    sel.replaceWith(span);
  });

  return clone.innerHTML;
}

export function downloadPrintableHtml(filename: string, html: string): void {
  const safeName = filename.toLowerCase().endsWith('.html') ? filename : `${filename}.html`;
  // Inject a small native Print button visible only when opened directly in a browser tab
  const withStandaloneBar = html.replace(
    '<body>',
    '<body><div class="print-toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>'
  );
  const blob = new Blob([withStandaloneBar], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Trigger print safely on an existing iframe element without ever using window.open.
 * Returns true if invoking print succeeded, false if the browser/sandbox blocked it.
 */
export function triggerIframePrint(iframe: HTMLIFrameElement | null): boolean {
  if (!iframe?.contentWindow) return false;
  try {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    return true;
  } catch {
    return false;
  }
}

export function safeSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'orthoclinic-report'
  );
}
