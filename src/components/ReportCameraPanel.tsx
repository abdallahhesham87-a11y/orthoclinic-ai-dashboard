import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  FileScan,
  Loader2,
  Paperclip,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace, type PatientReportAttachment } from '../context/WorkspaceContext';
import {
  analyzeReportImage,
  type AnalyzeReportImageOutput,
  type ReportImageCategory,
} from '../lib/api';
import { normalizePatientId } from '../utils/localPatientSafety';
import { escapeHtml } from '../utils/print';
import { PrintActionButton } from './PrintButton';

interface ReportCameraPanelProps {
  caseId: string;
  clinicianName?: string;
}

const MAX_DIM = 1600;
const JPEG_QUALITY = 0.82;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

async function compressImageToJpeg(source: HTMLVideoElement | ImageBitmap): Promise<{
  base64: string;
  mimeType: 'image/jpeg';
  dataUrl: string;
  approxBytes: number;
}> {
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  if (!srcW || !srcH) {
    throw new Error('Could not read image dimensions.');
  }
  const scale = Math.min(1, MAX_DIM / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas compression is unavailable in this browser.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(source, 0, 0, outW, outH);

  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const approxBytes = Math.round((base64.length * 3) / 4);
  return { base64, mimeType: 'image/jpeg', dataUrl, approxBytes };
}

function buildAttachmentPrintHtml(att: PatientReportAttachment): string {
  const rowsHtml = att.keyFindings.length
    ? `<table>
        <thead><tr><th>Parameter</th><th>Value</th><th>Reference</th><th>Status</th><th>Note</th></tr></thead>
        <tbody>${att.keyFindings
          .map(
            (f) => `<tr>
              <td>${escapeHtml(f.parameter)}</td>
              <td>${escapeHtml(f.value)}</td>
              <td>${escapeHtml(f.referenceRange || '—')}</td>
              <td>${escapeHtml(f.status)}</td>
              <td>${escapeHtml(f.note || '—')}</td>
            </tr>`
          )
          .join('')}</tbody>
      </table>`
    : '<p>No structured table rows extracted.</p>';

  return `
    <div class="section section-warn">
      <strong>HOLD — AI-Extracted Summary · Clinician Verification Mandatory</strong><br/>
      Patient identity preserved locally via Case ID only; no patient name/email/ID was sent to AI.
    </div>
    <div class="section">
      <p><strong>Case ID:</strong> ${escapeHtml(att.caseId)}</p>
      <p><strong>Attachment ID:</strong> ${escapeHtml(att.id)}</p>
      <p><strong>Document Type:</strong> ${escapeHtml(att.reportType)} · <strong>Title:</strong> ${escapeHtml(att.documentTitle)}</p>
      <p><strong>Source:</strong> ${escapeHtml(att.sourceLabel)} · <strong>Attached At:</strong> ${escapeHtml(att.attachedAt)}</p>
    </div>
    <div class="section">
      <h3>Extracted Summary</h3>
      <div class="pre-block">${escapeHtml(att.summary)}</div>
    </div>
    <div class="section">
      <h3>Key Findings</h3>
      ${rowsHtml}
    </div>
    ${
      att.abnormalFlags.length
        ? `<div class="section section-warn"><h3>Abnormal Flags</h3><ul>${att.abnormalFlags
            .map((fl) => `<li>${escapeHtml(fl)}</li>`)
            .join('')}</ul></div>`
        : ''
    }
    <div class="section section-muted">
      <h3>Image Quality &amp; Limitations</h3>
      <p>${escapeHtml(att.imageQualityNote)}</p>
      <p>${escapeHtml(att.limitations)}</p>
      <p style="font-size:10px;">${escapeHtml(att.safetyNotice)}</p>
    </div>
  `;
}

export function ReportCameraPanel({ caseId, clinicianName = '' }: ReportCameraPanelProps) {
  const { isAr, lang } = useLanguage();
  const { attachments, addAttachment, deleteAttachment } = useWorkspace();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [category, setCategory] = useState<ReportImageCategory>('auto');
  const [cameraActive, setCameraActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [capturedBase64, setCapturedBase64] = useState<string>('');
  const [capturedMime, setCapturedMime] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [sourceLabel, setSourceLabel] = useState<string>('');

  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalyzeReportImageOutput | null>(null);
  const [attachedOk, setAttachedOk] = useState(false);
  const [error, setError] = useState('');

  const normalizedCase = normalizePatientId(caseId);
  const patientAttachments = useMemo(
    () => attachments.filter((a) => normalizePatientId(a.caseId) === normalizedCase),
    [attachments, normalizedCase]
  );

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setError('');
    setAnalysis(null);
    setAttachedOk(false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError(
        isAr
          ? 'الكاميرا المباشرة غير مدعومة في هذا المتصفح. استخدم زر رفع صورة التقرير.'
          : 'Live camera preview is unavailable in this browser. Use the Upload Photo option instead.'
      );
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setError(
        isAr
          ? 'تعذر فتح الكاميرا (تم رفض الإذن أو لا توجد كاميرا). استخدم خيار رفع صورة.'
          : 'Could not open camera (permission denied or no camera available). Use Upload Photo instead.'
      );
    }
  };

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video) return;
    setError('');
    try {
      const compressed = await compressImageToJpeg(video);
      if (compressed.approxBytes > MAX_UPLOAD_BYTES) {
        setError(
          isAr ? 'حجم الصورة يتجاوز 5 ميجابايت.' : 'Captured image exceeds the 5 MB limit.'
        );
        return;
      }
      setPreviewUrl(compressed.dataUrl);
      setCapturedBase64(compressed.base64);
      setCapturedMime(compressed.mimeType);
      setSourceLabel(isAr ? 'التقاط كاميرا' : 'Camera capture');
      setAnalysis(null);
      setAttachedOk(false);
      stopCamera();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not capture frame from camera.');
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setAnalysis(null);
    setAttachedOk(false);
    stopCamera();

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError(
        isAr
          ? 'صيغة غير مدعومة. يرجى اختيار صورة JPEG أو PNG أو WebP.'
          : 'Unsupported file format. Please choose a JPEG, PNG, or WebP image.'
      );
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const compressed = await compressImageToJpeg(bitmap);
      bitmap.close();
      if (compressed.approxBytes > MAX_UPLOAD_BYTES) {
        setError(
          isAr ? 'الصورة لا تزال أكبر من 5 ميجابايت بعد الضغط.' : 'Image still exceeds 5 MB after compression.'
        );
        return;
      }
      setPreviewUrl(compressed.dataUrl);
      setCapturedBase64(compressed.base64);
      setCapturedMime(compressed.mimeType);
      setSourceLabel(file.name.slice(0, 60));
    } catch {
      setError(
        isAr ? 'تعذرت قراءة وضغط صورة التقرير.' : 'Could not read and compress the selected image.'
      );
    }
  };

  const handleAnalyze = async () => {
    if (!capturedBase64) return;
    setError('');
    setAnalyzing(true);
    setAttachedOk(false);
    try {
      // Strictly NO patient name, email, phone, or Case ID is sent to Gemini!
      const result = await analyzeReportImage({
        imageBase64: capturedBase64,
        mimeType: capturedMime,
        reportCategory: category,
        language: lang === 'ar' ? 'ar' : 'en',
      });
      setAnalysis(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر تحليل صورة التقرير بالذكاء الاصطناعي.'
            : 'Could not analyze the report image.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAttachToReport = () => {
    if (!analysis) return;
    addAttachment({
      caseId,
      reportType: analysis.reportType,
      documentTitle: analysis.documentTitle,
      sourceLabel: sourceLabel || (isAr ? 'صورة تقرير' : 'Report scan'),
      summary: analysis.summary,
      keyFindings: analysis.keyFindings,
      abnormalFlags: analysis.abnormalFlags,
      suggestedQuestionsForClinician: analysis.suggestedQuestionsForClinician,
      imageQualityNote: analysis.imageQualityNote,
      limitations: analysis.limitations,
      safetyNotice: analysis.safetyNotice,
      attachedBy: clinicianName || 'Demo Clinician',
    });
    setAttachedOk(true);
    setPreviewUrl('');
    setCapturedBase64('');
  };

  const clearSelection = () => {
    stopCamera();
    setPreviewUrl('');
    setCapturedBase64('');
    setAnalysis(null);
    setAttachedOk(false);
    setError('');
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/30">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
            <FileScan className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            {isAr
              ? 'كاميرا الذكاء الاصطناعي للتحاليل والأشعة'
              : 'AI Report Camera — Bloodwork & Radiology'}
            <span className="text-[11px] font-normal text-slate-500">
              ({patientAttachments.length})
            </span>
          </h4>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {isAr
              ? 'يحفظ هوية المريض محليًا عبر رقم الحالة فقط، ولا يرسل الاسم أو البريد أو الرقم القومي للذكاء الاصطناعي.'
              : 'Preserves patient identity locally via Case ID only. Patient names, IDs, and contacts are never sent to AI.'}
          </p>
        </div>
        <select
          aria-label={isAr ? 'نوع التقرير' : 'Report category'}
          value={category}
          onChange={(e) => setCategory(e.target.value as ReportImageCategory)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="auto">{isAr ? 'كشف تلقائي' : 'Auto-detect'}</option>
          <option value="bloodwork">{isAr ? 'تحاليل دم / مختبر' : 'Bloodwork / Lab'}</option>
          <option value="radiology">{isAr ? 'أشعة / تصوير طبي' : 'Radiology / Imaging'}</option>
        </select>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-teal-200/80 bg-teal-50/70 px-3 py-2 text-[11px] text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/30 dark:text-teal-200">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          {isAr
            ? 'تذكير بالخصوصية: قم بقص أو تغطية اسم المريض ورقم الهاتف والهوية قبل التصوير. يُربط الملخص تلقائيًا بالحالة محليًا دون تخزين الصورة الخام.'
            : 'Privacy reminder: Crop or cover patient name, ID, and phone before scanning. Only the structured summary is attached locally to this Case ID (raw photo is not stored).'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!cameraActive ? (
          <button
            type="button"
            onClick={() => void startCamera()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
          >
            <Camera className="h-3.5 w-3.5" />
            {isAr ? 'فتح الكاميرا' : 'Open Camera'}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void handleCaptureFrame()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <Camera className="h-3.5 w-3.5" />
              {isAr ? 'التقاط الصورة' : 'Capture Photo'}
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
              {isAr ? 'إيقاف الكاميرا' : 'Stop Camera'}
            </button>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <Upload className="h-3.5 w-3.5" />
          {isAr ? 'رفع صورة تقرير' : 'Upload Report Photo'}
        </button>

        {(previewUrl || analysis) && (
          <button
            type="button"
            onClick={clearSelection}
            className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            {isAr ? 'مسح' : 'Clear'}
          </button>
        )}
      </div>

      {cameraActive && (
        <div className="overflow-hidden rounded-xl border border-slate-300 bg-black dark:border-slate-700">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="max-h-72 w-full object-contain"
          />
        </div>
      )}

      {previewUrl && (
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-950/40">
          <img
            src={previewUrl}
            alt="De-identified report preview"
            className="max-h-64 w-full rounded-lg border border-slate-200 object-contain dark:border-slate-800"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              {sourceLabel} · {isAr ? 'مضغوطة إلى JPEG آمن' : 'Compressed JPEG ready'}
            </span>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => void handleAnalyze()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {analyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileScan className="h-3.5 w-3.5" />
              )}
              {analyzing
                ? isAr
                  ? 'جارٍ التحليل…'
                  : 'Analyzing…'
                : isAr
                  ? 'تحليل التقرير بالذكاء الاصطناعي'
                  : 'Analyze Report with AI'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
        >
          {error}
        </div>
      )}

      {attachedOk && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            {isAr
              ? `تم إرفاق الملخص بتقرير الحالة ${caseId} محليًا.`
              : `Summary attached locally to patient report (${caseId}).`}
          </span>
        </div>
      )}

      {analysis && !attachedOk && (
        <div className="space-y-3 rounded-xl border border-indigo-200 bg-white p-3.5 text-xs dark:border-indigo-900/60 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                {analysis.reportType}
              </span>
              <h5 className="mt-1 font-bold text-slate-900 dark:text-white">
                {analysis.documentTitle}
              </h5>
            </div>
            <button
              type="button"
              onClick={handleAttachToReport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-teal-700"
            >
              <Paperclip className="h-3.5 w-3.5" />
              {isAr ? 'إرفاق الملخص بتقرير المريض' : 'Attach Summary to Patient Report'}
            </button>
          </div>

          <p className="whitespace-pre-wrap leading-5 text-slate-700 dark:text-slate-200">
            {analysis.summary}
          </p>

          {analysis.keyFindings.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 text-start text-slate-500 dark:border-slate-700">
                    <th className="py-1.5 pe-2 text-start font-semibold">{isAr ? 'المؤشر' : 'Parameter'}</th>
                    <th className="py-1.5 pe-2 text-start font-semibold">{isAr ? 'القيمة' : 'Value'}</th>
                    <th className="py-1.5 pe-2 text-start font-semibold">{isAr ? 'المعدل' : 'Reference'}</th>
                    <th className="py-1.5 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analysis.keyFindings.map((f, idx) => (
                    <tr key={`${f.parameter}-${idx}`}>
                      <td className="py-1.5 pe-2 font-medium text-slate-800 dark:text-slate-200">{f.parameter}</td>
                      <td className="py-1.5 pe-2 font-mono">{f.value}</td>
                      <td className="py-1.5 pe-2 text-slate-500">{f.referenceRange || '—'}</td>
                      <td className="py-1.5">{f.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {analysis.abnormalFlags.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <b>{isAr ? 'تنبيهات غير طبيعية للمراجعة:' : 'Abnormal flags for review:'}</b>{' '}
              {analysis.abnormalFlags.join(' · ')}
            </div>
          )}

          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            <b>{isAr ? 'جودة الصورة:' : 'Image quality:'}</b> {analysis.imageQualityNote} ·{' '}
            {analysis.safetyNotice}
          </p>
        </div>
      )}

      {patientAttachments.length > 0 && (
        <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
            {isAr ? 'الملخصات المرفقة بهذه الحالة' : 'Attached AI Report Summaries'}
          </div>
          {patientAttachments.map((att) => (
            <div
              key={att.id}
              className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-950/40"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {att.reportType}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {att.documentTitle}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{att.id}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[11px] leading-5 text-slate-600 dark:text-slate-300">
                    {att.summary}
                  </p>
                  {att.abnormalFlags.length > 0 && (
                    <p className="mt-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                      {isAr ? 'علامات للمراجعة:' : 'Flags:'} {att.abnormalFlags.join(' · ')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <PrintActionButton
                    label={isAr ? 'طباعة' : 'Print'}
                    title={`AI Report Summary (HOLD) — ${att.caseId}`}
                    subtitle={`${att.id} · ${att.reportType} · ${att.documentTitle}`}
                    filename={`report-summary-${att.caseId}-${att.id}`}
                    getBodyHtml={() => buildAttachmentPrintHtml(att)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => deleteAttachment(att.id)}
                    aria-label={isAr ? 'حذف المرفق' : 'Delete attachment'}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:border-rose-400 dark:border-slate-700 dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400">
                {new Date(att.attachedAt).toLocaleString()} · {att.sourceLabel} ·{' '}
                {isAr ? 'مرتبط محليًا بالهوية' : 'Identity linked locally'}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
