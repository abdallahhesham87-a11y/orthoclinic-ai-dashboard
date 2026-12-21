import { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ShieldAlert, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { escapeHtml, snapshotElementForPrint } from '../utils/print';
import { PrintActionButton } from './PrintButton';

interface QrCodeModalProps {
  open: boolean;
  title: string;
  referenceId: string;
  value: string;
  subtitle?: string;
  onClose: () => void;
}

export function QrCodeModal({
  open,
  title,
  referenceId,
  value,
  subtitle,
  onClose,
}: QrCodeModalProps) {
  const { isAr } = useLanguage();
  const qrBoxRef = useRef<HTMLDivElement>(null);
  if (!open) return null;

  const getQrPrintHtml = () => {
    const svgMarkup = snapshotElementForPrint(qrBoxRef.current);
    return `
      <div class="qr-wrap">${svgMarkup}</div>
      <div class="section section-muted">
        <strong>${escapeHtml(title)}</strong><br/>
        ${subtitle ? `<span>${escapeHtml(subtitle)}</span><br/>` : ''}
        <code>Reference ID: ${escapeHtml(referenceId)}</code>
      </div>
      <div class="section section-warn">
        ${escapeHtml(
          isAr
            ? 'يحتوي هذا الرمز على معرّف مرجعي اصطناعي فقط. يُمنع ترميز بيانات المرضى الشخصية أو السريرية الحساسة دون نظام مصادقة وتشفير.'
            : 'Encodes a non-confidential synthetic reference ID only. Never expose real PHI, diagnoses, or identifiable records in public QR codes without authentication.'
        )}
      </div>
    `;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0d1829]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
              {isAr ? 'رمز QR تجريبي غير سري' : 'Synthetic QR Reference'}
            </div>
            <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          ref={qrBoxRef}
          className="mt-5 flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-5"
        >
          <QRCodeSVG value={value} size={184} level="M" includeMargin />
          <div className="mt-3 font-mono text-xs font-semibold text-slate-800">{referenceId}</div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-5 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {isAr
              ? 'يحتوي هذا الرمز على معرّف مرجعي اصطناعي فقط. يُمنع ترميز بيانات المرضى الشخصية أو السريرية الحساسة دون نظام مصادقة وتشفير.'
              : 'Encodes a non-confidential synthetic reference ID only. Never expose real PHI, diagnoses, or identifiable records in public QR codes without authentication.'}
          </span>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <PrintActionButton
            label={isAr ? 'طباعة' : 'Print'}
            title={`QR Pass — ${referenceId}`}
            subtitle={title}
            filename={`qr-${referenceId}`}
            getBodyHtml={getQrPrintHtml}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 dark:bg-teal-700 dark:hover:bg-teal-600"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
