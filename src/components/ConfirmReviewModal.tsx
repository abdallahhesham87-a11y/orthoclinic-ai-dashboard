import { SHEET } from '../data/registers';

interface ConfirmReviewModalProps {
  open: boolean;
  caseId: string;
  reportId: string;
  rowNumber: number;
  reviewerName: string;
  saving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmReviewModal({
  open,
  caseId,
  reportId,
  rowNumber,
  reviewerName,
  saving,
  onCancel,
  onConfirm,
}: ConfirmReviewModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-review-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">
          CONFIRM GOOGLE SHEETS UPDATE
        </div>
        <h3
          id="confirm-review-title"
          className="mt-2 text-lg font-semibold text-slate-900 dark:text-white"
        >
          Record synthetic demo review for {caseId}?
        </h3>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
          This action will update row <b>{rowNumber}</b> of the <b>SOAP_Reports</b> worksheet in
          Google Sheets.
        </p>

        <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
          <div>
            <b>Spreadsheet ID:</b> <span className="break-all font-mono">{SHEET}</span>
          </div>
          <div>
            <b>Report ID:</b> {reportId} ({caseId})
          </div>
          <div>
            <b>Range 1:</b> <code>&apos;SOAP_Reports&apos;!L{rowNumber}:N{rowNumber}</code> →
            Review Status: <code>DEMO REVIEWED — SYNTHETIC ONLY</code>, Reviewer:{' '}
            <b>{reviewerName}</b>, ISO timestamp
          </div>
          <div>
            <b>Range 2:</b> <code>&apos;SOAP_Reports&apos;!R{rowNumber}:R{rowNumber}</code> →
            Release Status: <code>HOLD — DEMONSTRATION ONLY; NOT FOR PATIENT RELEASE</code>
          </div>
        </div>

        <p className="mt-3 text-xs leading-5 text-amber-800 dark:text-amber-200">
          This records an academic demonstration review only. It does not authorize patient release.
        </p>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={saving}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-800"
          >
            {saving ? 'Updating sheet…' : 'Confirm & update Google Sheet'}
          </button>
        </div>
      </div>
    </div>
  );
}
