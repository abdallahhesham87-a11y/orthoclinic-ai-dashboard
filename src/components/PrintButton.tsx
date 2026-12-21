import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Info, Printer, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  buildPrintableDocument,
  downloadPrintableHtml,
  safeSlug,
  triggerIframePrint,
} from '../utils/print';

interface PrintPreviewModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  filename?: string;
  bodyHtml: string;
  onClose: () => void;
}

export function PrintPreviewModal({
  open,
  title,
  subtitle,
  filename,
  bodyHtml,
  onClose,
}: PrintPreviewModalProps) {
  const { dir, isAr } = useLanguage();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [printStatus, setPrintStatus] = useState<'idle' | 'sent' | 'blocked'>('idle');

  const html = useMemo(
    () =>
      buildPrintableDocument({
        title,
        subtitle,
        bodyHtml,
        dir,
      }),
    [title, subtitle, bodyHtml, dir]
  );

  useEffect(() => {
    if (!open) return;
    setPrintStatus('idle');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const handlePrintNow = () => {
    const ok = triggerIframePrint(iframeRef.current);
    setPrintStatus(ok ? 'sent' : 'blocked');
  };

  const handleDownload = () => {
    downloadPrintableHtml(filename || safeSlug(title), html);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-5 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0d1829]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5">
          <div className="min-w-0">
            <div className="text-[10px] font-bold tracking-wider text-teal-700 uppercase dark:text-teal-400">
              {isAr ? 'معاينة الطباعة / حفظ PDF' : 'Print & PDF Preview'}
            </div>
            <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintNow}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
            >
              <Printer className="h-3.5 w-3.5" />
              {isAr ? 'طباعة الآن' : 'Print now'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              {isAr ? 'تنزيل نسخة للطباعة (.html)' : 'Download printable copy'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Helpful sandbox fallback notice */}
        <div
          className={`flex items-start gap-2 border-b px-4 py-2 text-[11px] leading-5 sm:px-5 ${
            printStatus === 'blocked'
              ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200'
              : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300'
          }`}
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
          <span>
            {printStatus === 'sent'
              ? isAr
                ? 'تم إرسال أمر الطباعة. إذا لم تظهر نافذة الطباعة داخل هذه النافذة المدمجة، اضغط «تنزيل نسخة للطباعة» ثم افتح الملف واضغط Ctrl+P / حفظ كـ PDF.'
                : 'Print command sent. If your browser blocks printing inside an embedded preview frame, click "Download printable copy", open the file, and press Ctrl+P / Save as PDF.'
              : printStatus === 'blocked'
                ? isAr
                  ? 'حظر المتصفح الطباعة المباشرة داخل هذا الإطار. استخدم زر «تنزيل نسخة للطباعة» ثم افتح الملف واضغط Ctrl+P أو احفظه بصيغة PDF.'
                  : 'Your browser blocked direct in-frame printing. Use "Download printable copy" to open the formatted report in a browser tab and print or save as PDF.'
                : isAr
                  ? 'تعمل أزرار «طباعة الآن» و«تنزيل نسخة للطباعة» بدون نوافذ منبثقة. النسخة القابلة للتنزيل تحفظ التقرير بتنسيق A4 نظيف مع زر طباعة مدمج.'
                  : 'Click "Print now" or "Download printable copy" for a clean A4 document formatted for printing or Save as PDF (works even when embedded previews restrict print dialogs).'}
          </span>
        </div>

        {/* Rendered light-theme preview */}
        <div className="min-h-0 flex-1 bg-slate-200 p-3 dark:bg-slate-950 sm:p-4">
          <iframe
            ref={iframeRef}
            title={title}
            srcDoc={html}
            sandbox="allow-modals allow-same-origin"
            className="h-full w-full rounded-xl border border-slate-300 bg-white shadow-inner"
          />
        </div>
      </div>
    </div>,
    document.body
  );
}

interface PrintActionButtonProps {
  label: string;
  title: string;
  subtitle?: string;
  filename?: string;
  getBodyHtml: () => string;
  className?: string;
  showIcon?: boolean;
}

export function PrintActionButton({
  label,
  title,
  subtitle,
  filename,
  getBodyHtml,
  className = '',
  showIcon = true,
}: PrintActionButtonProps) {
  const [open, setOpen] = useState(false);
  const [html, setHtml] = useState('');

  const handleOpen = () => {
    setHtml(getBodyHtml());
    setOpen(true);
  };

  return (
    <>
      <button type="button" onClick={handleOpen} className={className}>
        {showIcon && <Printer className="h-3.5 w-3.5 shrink-0" />}
        <span>{label}</span>
      </button>
      <PrintPreviewModal
        open={open}
        title={title}
        subtitle={subtitle}
        filename={filename}
        bodyHtml={html}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
