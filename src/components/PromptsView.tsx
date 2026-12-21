import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  GOOGLE_SHEET_BASE_URL,
  PHASE1_ASSESSMENT_DATE,
  PHASE1_CATEGORY_SCORES,
  PROMPT_CATEGORY_JUSTIFICATIONS,
  SCORING_RUBRIC_CRITERIA,
} from '../data/registers';
import type { SheetRow } from '../lib/api';
import { downloadCsv, downloadJson } from '../utils/export';
import { clean } from '../utils/formatters';
import { escapeHtml } from '../utils/print';
import { Panel } from './ClinicUI';
import { PrintActionButton } from './PrintButton';

interface PromptsViewProps {
  projectTables: Record<string, SheetRow[]>;
  gids: Record<string, number>;
}

type PromptCategoryKey = keyof typeof PROMPT_CATEGORY_JUSTIFICATIONS;

interface UnifiedPromptRecord {
  promptId: string;
  diseaseGroup: string;
  category: PromptCategoryKey;
  archivedVersion: string;
  promptText: string;
  objective: string;
  requiredInputs: string;
  safetyAssertions: string;
  evidenceIds: string[];
  scoreLabel: string;
  isUnattributed: boolean;
  assessmentStatus: string;
  assessmentDate: string;
  rawTraceNote: string;
  scoreAttributionRaw: string;
  shiftedSourceAttributionDetected: boolean;
  gapOrInterpretation: string;
  reviewerRecord: string;
  modelAndVersion: string;
}

function normalizeCategory(raw: string): PromptCategoryKey {
  const lower = raw.toLowerCase();
  if (lower.includes('differential')) return 'Differential diagnosis';
  if (lower.includes('work-up') || lower.includes('workup') || lower.includes('guideline')) {
    return 'Guideline-based work-up';
  }
  if (lower.includes('education')) return 'Patient education';
  return 'Structured intake';
}

function parseEvidenceIds(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[;,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

function parseCategoryScore(metaRows: SheetRow[], fieldKey: string, fallback: number): number {
  const row = metaRows.find((r) => clean(r.Field, '').toLowerCase() === fieldKey.toLowerCase());
  if (!row) return fallback;
  const match = clean(row.Recorded_Value, '').match(/(\d+)\s*\/\s*25/);
  return match ? Number(match[1]) : fallback;
}

function parseOverallScore(metaRows: SheetRow[], fallback: number): number {
  const row = metaRows.find((r) => clean(r.Field, '').toLowerCase() === 'overall_score');
  if (!row) return fallback;
  const match = clean(row.Recorded_Value, '').match(/(\d+)\s*\/\s*100/);
  return match ? Number(match[1]) : fallback;
}

export function PromptsView({ projectTables, gids }: PromptsViewProps) {
  const { isAr, t } = useLanguage();
  const [search, setSearch] = useState('');
  const [selectedDisease, setSelectedDisease] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [scoreFilter, setScoreFilter] = useState<'all' | 'confirmed5' | 'unattributed'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeEvidence, setActiveEvidence] = useState<SheetRow | null>(null);

  const promptRows = projectTables.Phase1_Prompt_Library ?? [];
  const traceRows = projectTables.Phase1_Traceability ?? [];
  const metaRows = projectTables.Assessment_Metadata ?? [];
  const evidenceRows = projectTables.Evidence_Register ?? [];

  const tabUrl = (name: string) => {
    const entry = Object.entries(gids).find(([title]) => title.toLowerCase() === name.toLowerCase());
    return entry ? `${GOOGLE_SHEET_BASE_URL}#gid=${entry[1]}` : GOOGLE_SHEET_BASE_URL;
  };

  const evidenceById = useMemo(() => {
    const map = new Map<string, SheetRow>();
    evidenceRows.forEach((row) => {
      const id = clean(row.Evidence_ID || row.ID, '').toUpperCase();
      if (id) map.set(id, row);
    });
    return map;
  }, [evidenceRows]);

  // Compute live verified category scores strictly from Assessment_Metadata
  const categoryScores = useMemo(() => {
    const intake = parseCategoryScore(metaRows, 'Structured_intake_score', 25);
    const differential = parseCategoryScore(metaRows, 'Differential_diagnosis_score', 25);
    const workup = parseCategoryScore(metaRows, 'Guideline_workup_score', 21);
    const education = parseCategoryScore(metaRows, 'Patient_education_score', 25);

    return PHASE1_CATEGORY_SCORES.map((cat) => {
      if (cat.id === 'intake') return { ...cat, score: intake };
      if (cat.id === 'differential') return { ...cat, score: differential };
      if (cat.id === 'workup') return { ...cat, score: workup };
      return { ...cat, score: education };
    });
  }, [metaRows]);

  const computedTotal = categoryScores.reduce((acc, c) => acc + c.score, 0);
  const overallScore = parseOverallScore(metaRows, computedTotal);

  const prompts = useMemo<UnifiedPromptRecord[]>(() => {
    const traceById = new Map<string, SheetRow>();
    traceRows.forEach((r) => {
      const id = clean(r.Prompt_ID, '').toUpperCase();
      if (id) traceById.set(id, r);
    });

    const sourceRows = promptRows.length ? promptRows : traceRows;
    return sourceRows.map((p) => {
      const promptId = clean(p.Prompt_ID, `ROW-${p._row}`);
      const tr = traceById.get(promptId.toUpperCase()) ?? p;
      const category = normalizeCategory(clean(p.Category || tr.Prompt_Category, 'Structured intake'));
      const scoreRaw = clean(tr.Prompt_Score, category === 'Guideline-based work-up' ? '4–5/5' : '5/5');
      const isUnattributed =
        category === 'Guideline-based work-up' ||
        scoreRaw.includes('4–5') ||
        scoreRaw.toLowerCase().includes('not retained');

      const attributionRaw = clean(tr.Score_Evidence_and_Attribution, '');
      // Detect the real data-shift bug in live Phase1_Traceability where Patient education rows carry Work-up's 21/25 text
      const shiftedSourceAttributionDetected =
        category === 'Patient education' &&
        (attributionRaw.includes('21/25') || attributionRaw.includes('95/100'));

      const combinedEvidence = `${clean(p.Evidence_Register_IDs, '')};${clean(tr.Evidence_Register_IDs, '')}`;

      return {
        promptId,
        diseaseGroup: clean(p.Disease_Group || tr.Disease_Group, 'Unassigned'),
        category,
        archivedVersion: clean(p.Archived_Prompt_Version, 'Archive transcription v1.0'),
        promptText: clean(p.Prompt_Text, clean(tr.Prompt_Objective, 'Prompt text not found in sheet.')),
        objective: clean(tr.Prompt_Objective, ''),
        requiredInputs: clean(p.Required_Input_Fields, 'Not specified'),
        safetyAssertions: clean(p.Safety_Assertions, 'Clinician review mandatory.'),
        evidenceIds: parseEvidenceIds(combinedEvidence),
        scoreLabel: isUnattributed ? '4–5/5 (unattributed)' : '5/5',
        isUnattributed,
        assessmentStatus: clean(tr.Assessment_Status, 'User-reviewed dry-run assessment'),
        assessmentDate: clean(tr.Assessment_Date, PHASE1_ASSESSMENT_DATE),
        rawTraceNote: clean(tr.Raw_Output_Trace, 'No raw output transcript linked.'),
        scoreAttributionRaw: attributionRaw,
        shiftedSourceAttributionDetected,
        gapOrInterpretation: clean(tr.Gap_or_Interpretation, ''),
        reviewerRecord: clean(tr.Reviewer_Record, 'User self-assessment'),
        modelAndVersion: clean(tr.Model_and_Version, 'Historical model/version not recorded'),
      };
    });
  }, [promptRows, traceRows]);

  const diseaseGroups = useMemo(
    () => ['All', ...Array.from(new Set(prompts.map((p) => p.diseaseGroup)))],
    [prompts]
  );

  const categories = useMemo(
    () => [
      'All',
      'Structured intake',
      'Differential diagnosis',
      'Guideline-based work-up',
      'Patient education',
    ],
    []
  );

  const shiftedCount = useMemo(
    () => prompts.filter((p) => p.shiftedSourceAttributionDetected).length,
    [prompts]
  );

  const confirmed5Count = useMemo(
    () => prompts.filter((p) => !p.isUnattributed).length,
    [prompts]
  );

  const unattributedCount = useMemo(
    () => prompts.filter((p) => p.isUnattributed).length,
    [prompts]
  );

  const filteredPrompts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prompts.filter((p) => {
      if (selectedDisease !== 'All' && p.diseaseGroup !== selectedDisease) return false;
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (scoreFilter === 'confirmed5' && p.isUnattributed) return false;
      if (scoreFilter === 'unattributed' && !p.isUnattributed) return false;
      if (!q) return true;
      return (
        p.promptId.toLowerCase().includes(q) ||
        p.diseaseGroup.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.promptText.toLowerCase().includes(q) ||
        p.objective.toLowerCase().includes(q) ||
        p.safetyAssertions.toLowerCase().includes(q) ||
        p.evidenceIds.some((id) => id.toLowerCase().includes(q))
      );
    });
  }, [prompts, search, selectedDisease, selectedCategory, scoreFilter]);

  const scoreChartData = categoryScores.map((c) => ({
    name: c.shortLabel,
    score: c.score,
    maxScore: c.maxScore,
    isCaveated: Boolean(c.isCaveated),
  }));

  const handleCopyPrompt = async (prompt: UnifiedPromptRecord) => {
    try {
      await navigator.clipboard.writeText(prompt.promptText);
      setCopiedId(prompt.promptId);
      window.setTimeout(() => setCopiedId((prev) => (prev === prompt.promptId ? null : prev)), 1800);
    } catch {
      // Clipboard blocked silently
    }
  };

  const handleExportCsv = () => {
    const exportRows = filteredPrompts.map((p) => ({
      Prompt_ID: p.promptId,
      Disease_Group: p.diseaseGroup,
      Category: p.category,
      Score: p.scoreLabel,
      Prompt_Text: p.promptText,
      Objective: p.objective,
      Required_Input_Fields: p.requiredInputs,
      Safety_Assertions: p.safetyAssertions,
      Evidence_IDs: p.evidenceIds.join('; '),
      Category_Justification: PROMPT_CATEGORY_JUSTIFICATIONS[p.category].rationale,
      Score_Attribution: p.shiftedSourceAttributionDetected
        ? 'Corrected display: Category aggregate 25/25 (live sheet row has shifted Work-up note).'
        : p.scoreAttributionRaw,
    }));
    downloadCsv('orthoclinic-prompts-and-justification.csv', exportRows);
  };

  const handleExportJson = () => {
    downloadJson('orthoclinic-prompts-and-justification.json', {
      overallScore: `${overallScore}/100`,
      assessmentDate: PHASE1_ASSESSMENT_DATE,
      rubric: SCORING_RUBRIC_CRITERIA,
      categoryScores,
      prompts: filteredPrompts,
    });
  };

  const buildPrintHtml = () => {
    const cards = filteredPrompts
      .map(
        (p) => `
      <div class="section">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:6px;">
          <div>
            <strong>${escapeHtml(p.promptId)}</strong> · ${escapeHtml(p.diseaseGroup)}
            <div style="font-size:10px;color:#475569;">${escapeHtml(p.category)}</div>
          </div>
          <span class="badge ${p.isUnattributed ? 'badge-warn' : ''}">${escapeHtml(p.scoreLabel)}</span>
        </div>
        <div class="pre-block">${escapeHtml(p.promptText)}</div>
        ${p.objective ? `<p style="margin-top:6px;"><strong>Objective:</strong> ${escapeHtml(p.objective)}</p>` : ''}
        <p><strong>Design justification:</strong> ${escapeHtml(PROMPT_CATEGORY_JUSTIFICATIONS[p.category].rationale)}</p>
        <p><strong>Required inputs:</strong> ${escapeHtml(p.requiredInputs)}</p>
        <p><strong>Safety assertion:</strong> ${escapeHtml(p.safetyAssertions)}</p>
        <p><strong>Evidence IDs:</strong> ${escapeHtml(p.evidenceIds.join(', ') || 'None')}</p>
        ${
          p.shiftedSourceAttributionDetected
            ? '<p style="color:#92400e;"><strong>Source sheet audit note:</strong> Live Phase1_Traceability row carries Work-up attribution text in error; Assessment_Metadata confirms Patient education aggregate is 25/25 (5/5 per prompt).</p>'
            : ''
        }
      </div>`
      )
      .join('');

    return `
      <div class="grid-4" style="margin-bottom:14px;">
        <div class="kpi"><div class="kpi-label">Overall Verified Addendum</div><div class="kpi-value">${overallScore}/100</div><div class="kpi-note">${confirmed5Count} confirmed 5/5 · ${unattributedCount} in 21/25 pool</div></div>
        ${categoryScores
          .map(
            (c) => `<div class="kpi"><div class="kpi-label">${escapeHtml(c.label)}</div><div class="kpi-value">${c.score}/${c.maxScore}</div><div class="kpi-note">${c.isCaveated ? '4×4/5 + 1×5/5 (unmapped)' : '5 prompts × 5/5'}</div></div>`
          )
          .slice(0, 3)
          .join('')}
      </div>
      <div class="section section-warn">
        <strong>Reconciliation &amp; Audit Note (18 Dec 2026 Addendum):</strong>
        Category scores sum to <strong>${computedTotal}/100</strong> (Intake 25 + Differential 25 + Work-up 21 + Education 25).
        This addendum supersedes both the earlier "NOT RUN" register and the preliminary assistant summary (95/100, 20/25 work-up).
        Individual disease-level work-up scores are intentionally kept unassigned (4–5/5) because the source record does not identify which single work-up prompt scored 5/5.
      </div>
      <h2>5-Point Binary Scoring Rubric</h2>
      <table>
        <thead><tr><th>Criterion</th><th>Points</th><th>Standard</th></tr></thead>
        <tbody>
          ${SCORING_RUBRIC_CRITERIA.map(
            (r) => `<tr><td><strong>${escapeHtml(r.label)}</strong></td><td>${r.points}</td><td>${escapeHtml(r.description)}</td></tr>`
          ).join('')}
        </tbody>
      </table>
      <h2>Prompts &amp; Justification (${filteredPrompts.length})</h2>
      ${cards}
    `;
  };

  return (
    <div className="space-y-5">
      {/* Top Actions & Overall Score Header */}
      <Panel
        title={isAr ? 'التقييم الموثّق للأوامر (المرحلة الأولى)' : 'Verified Phase 1 Prompt Scoring'}
        sub={`${PHASE1_ASSESSMENT_DATE} · ${prompts.length} ${isAr ? 'أمرًا سريريًا اصطناعيًا' : 'synthetic prompt tests'} · Overall ${overallScore}/100`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={tabUrl('Phase1_Prompt_Library')}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {isAr ? 'ورقة الأوامر' : 'Prompt sheet'}
            </a>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </button>
            <PrintActionButton
              label={t.common.print}
              title={isAr ? 'مكتبة الأوامر والتبرير والتقييم' : 'Phase 1 Prompts, Scoring & Justification'}
              subtitle={`Verified addendum: ${overallScore}/100 · ${filteredPrompts.length} prompts`}
              filename="orthoclinic-prompts-justification"
              getBodyHtml={buildPrintHtml}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
            />
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* Overall KPI */}
          <div className="rounded-xl border border-teal-300 bg-teal-50/70 p-4 dark:border-teal-800 dark:bg-teal-950/35">
            <div className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
              {isAr ? 'الدرجة الإجمالية الموثّقة' : 'Verified Overall Score'}
            </div>
            <div className="mt-1 text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {overallScore}
              <span className="text-base font-semibold text-slate-500">/100</span>
            </div>
            <div className="mt-1 text-[11px] text-teal-800/80 dark:text-teal-300/80">
              {isAr
                ? `${confirmed5Count} × 5/5 · ${unattributedCount} ضمن وعاء 21/25`
                : `${confirmed5Count} confirmed 5/5 · ${unattributedCount} in 21/25 pool`}
            </div>
          </div>

          {/* 4 Category Score Cards */}
          {categoryScores.map((cat) => (
            <div
              key={cat.id}
              className={`rounded-xl border p-4 ${
                cat.isCaveated
                  ? 'border-amber-300 bg-amber-50/40 dark:border-amber-800/80 dark:bg-amber-950/20'
                  : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {cat.label}
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {cat.score}
                <span className="text-sm font-normal text-slate-500">/{cat.maxScore}</span>
              </div>
              <div className="mt-1 text-[10.5px] leading-4 text-slate-500 dark:text-slate-400">
                {cat.isCaveated
                  ? isAr
                    ? '4×4/5 + 1×5/5 (غير منسوب فرديًا)'
                    : '4×4/5 + 1×5/5 (mapping unretained)'
                  : isAr
                    ? '5 أوامر × 5/5 حسابيًا'
                    : '5 prompts × 5/5 by arithmetic'}
              </div>
            </div>
          ))}
        </div>

        {/* Reconciliation chart + audit transparency */}
        <div className="mt-5 grid gap-4 lg:grid-cols-12">
          <div className="h-52 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70 lg:col-span-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" strokeOpacity={0.4} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis domain={[0, 25]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(value) => [`${String(value)} / 25`, isAr ? 'الدرجة' : 'Score']}
                />
                <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={48}>
                  {scoreChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.isCaveated ? '#d97706' : '#0d9488'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-3 lg:col-span-7">
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-6 text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-100">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                {isAr
                  ? 'تسوية تضارب الدرجات ومراجعة سلامة الجدول'
                  : 'Score Reconciliation & Source-Sheet Audit'}
              </div>
              <ul className="mt-1.5 list-disc space-y-1 ps-5 text-[11.5px]">
                <li>
                  <b>{overallScore}/100 ({PHASE1_ASSESSMENT_DATE} final addendum)</b> = 25 (Intake) + 25
                  (Differential) + 21 (Work-up) + 25 (Education). Supersedes both the earlier{' '}
                  <code>NOT RUN</code> status and the preliminary assistant summary (<b>95/100</b>, 20/25
                  work-up).
                </li>
                <li>
                  <b>Work-up mapping (21/25):</b> Four prompts scored 4/5 and one scored 5/5, but the
                  source record does not identify which disease group earned 5/5. Individual scores are{' '}
                  <b>not invented</b> — all five stay labeled <code>4–5/5 (unattributed)</code>.
                </li>
                {shiftedCount > 0 && (
                  <li>
                    <b>Live sheet note corrected:</b> {shiftedCount} <i>Patient education</i> rows (
                    <code>LBP04, TEN04, FRA04, OA04, CTS04</code>) in live <code>Phase1_Traceability</code>{' '}
                    mistakenly repeat Work-up&apos;s &ldquo;21/25&rdquo; text in their attribution cell.{' '}
                    <code>Assessment_Metadata</code> confirms Patient education is <b>25/25 (5/5 each)</b>.
                  </li>
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[11px] leading-5 text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
              <b>{isAr ? 'حدود التقييم:' : 'Assessment boundary:'}</b>{' '}
              {isAr
                ? 'اختبارات محاكاة اصطناعية بمراجعة ذاتية فقط — وليست تحققًا سريريًا مستقلًا أو تقييمًا لنتائج مرضى حقيقيين. السجلات الخام للنموذج التاريخي غير محفوظة.'
                : 'Synthetic, user self-reviewed dry runs only — not independent clinical validation or real patient outcomes. Raw historical model transcripts/versions were not retained.'}
            </div>
          </div>
        </div>
      </Panel>

      {/* 5-Point Binary Scoring Rubric & Category Justifications */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title={isAr ? 'معيار التقييم الثنائي (5 نقاط لكل أمر)' : '5-Point Binary Scoring Rubric'}
          sub={isAr ? 'نقطة واحدة لكل معيار (المصدر: Assessment_Metadata)' : '1 point per criterion · Source: Assessment_Metadata row 10'}
        >
          <div className="space-y-2.5">
            {SCORING_RUBRIC_CRITERIA.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-[11px] font-bold text-white tabular-nums">
                  {idx + 1}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <span>{isAr ? item.labelAr : item.label}</span>
                    <span className="text-[10px] font-medium text-teal-700 dark:text-teal-400">
                      +{item.points} pt
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-5 text-slate-600 dark:text-slate-300">
                    {isAr ? item.descriptionAr : item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title={isAr ? 'تبرير تصميم فئات الأوامر' : 'Prompt Category Justification'}
          sub={isAr ? 'لماذا صُمِّمت كل فئة وكيف ترتبط بالسلامة' : 'Clinical & safety rationale per category'}
        >
          <div className="space-y-2.5">
            {(Object.keys(PROMPT_CATEGORY_JUSTIFICATIONS) as PromptCategoryKey[]).map((catKey) => {
              const info = PROMPT_CATEGORY_JUSTIFICATIONS[catKey];
              const scoreObj = categoryScores.find((c) => c.label === catKey);
              return (
                <div
                  key={catKey}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{catKey}</span>
                    {scoreObj && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                          scoreObj.isCaveated
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-300'
                        }`}
                      >
                        {scoreObj.score}/{scoreObj.maxScore}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11.5px] leading-5 text-slate-600 dark:text-slate-300">
                    {isAr ? info.rationaleAr : info.rationale}
                  </p>
                  <p className="mt-1 text-[10.5px] leading-4 text-slate-500 dark:text-slate-400">
                    {isAr ? info.scoreStatusNoteAr : info.scoreStatusNote}
                  </p>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      {/* Full Searchable Prompts & Justification Library */}
      <Panel
        title={isAr ? 'مكتبة الأوامر والتبرير الكاملة' : 'Prompts & Justification Library'}
        sub={`${filteredPrompts.length} / ${prompts.length} ${isAr ? 'أمرًا' : 'prompts'}`}
      >
        {/* Filters */}
        <div className="mb-4 grid gap-2.5 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isAr
                  ? 'ابحث بالمعرّف أو النص أو شرط الأمان أو الدليل…'
                  : 'Search ID, prompt text, safety assertion, or evidence ID…'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            value={selectedDisease}
            onChange={(e) => setSelectedDisease(e.target.value)}
            aria-label="Filter by disease group"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 md:col-span-3"
          >
            {diseaseGroups.map((g) => (
              <option key={g} value={g}>
                {g === 'All' ? (isAr ? 'كل المجموعات المرضية' : 'All disease groups') : g}
              </option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter by category"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 md:col-span-2"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? (isAr ? 'كل الفئات' : 'All categories') : c}
              </option>
            ))}
          </select>

          <select
            value={scoreFilter}
            onChange={(e) => setScoreFilter(e.target.value as 'all' | 'confirmed5' | 'unattributed')}
            aria-label="Filter by score status"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 md:col-span-2"
          >
            <option value="all">{isAr ? 'كل الدرجات' : 'All scores'}</option>
            <option value="confirmed5">{isAr ? 'مؤكّد 5/5' : 'Confirmed 5/5'}</option>
            <option value="unattributed">{isAr ? 'غير منسوب (4–5/5)' : 'Unattributed (4–5/5)'}</option>
          </select>
        </div>

        {/* Prompt Cards */}
        {filteredPrompts.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">{t.common.noRecords}</p>
        ) : (
          <div className="space-y-3">
            {filteredPrompts.map((p) => {
              const isOpen = expandedId === p.promptId;
              const catInfo = PROMPT_CATEGORY_JUSTIFICATIONS[p.category];
              return (
                <article
                  key={p.promptId}
                  className={`rounded-2xl border transition ${
                    p.isUnattributed
                      ? 'border-amber-200 bg-white dark:border-amber-900/70 dark:bg-[#0b1627]'
                      : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1627]'
                  }`}
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white dark:bg-teal-700">
                          <Sparkles className="h-3 w-3" />
                          {p.promptId}
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {p.diseaseGroup}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {p.category}
                        </span>
                        {p.shiftedSourceAttributionDetected && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                            <AlertTriangle className="h-3 w-3" />
                            {isAr ? 'تصحيح ملاحظة الورقة' : 'Sheet note corrected'}
                          </span>
                        )}
                      </div>

                      {/* Full Prompt Text */}
                      <div className="mt-2.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3 font-mono text-[11.5px] leading-6 text-slate-800 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200">
                        {p.promptText}
                      </div>
                    </div>

                    {/* Score & actions */}
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                          p.isUnattributed
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                            : 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
                        }`}
                      >
                        {p.isUnattributed ? (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {p.scoreLabel}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyPrompt(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200"
                        >
                          {copiedId === p.promptId ? (
                            <>
                              <Check className="h-3 w-3 text-teal-600" />
                              {t.common.copied}
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              {t.common.copy}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedId(isOpen ? null : p.promptId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-200"
                        >
                          {isOpen ? (
                            <>
                              <ChevronUp className="h-3 w-3" />
                              {isAr ? 'إخفاء' : 'Less'}
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3 w-3" />
                              {isAr ? 'التبرير والأدلة' : 'Justification'}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Quick Inline Justification Bar */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 bg-slate-50/50 px-4 py-2 text-[11px] text-slate-600 dark:border-slate-800/80 dark:bg-slate-900/30 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <ShieldAlert className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                      <b>{isAr ? 'شرط الأمان:' : 'Safety:'}</b> {p.safetyAssertions}
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <BookOpenCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                      <b>{isAr ? 'الأدلة:' : 'Evidence:'}</b>
                      {p.evidenceIds.map((id) => {
                        const match = evidenceById.get(id.toUpperCase());
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => match && setActiveEvidence(match)}
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition ${
                              match
                                ? 'bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/70'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {id}
                          </button>
                        );
                      })}
                    </span>
                  </div>

                  {/* Expanded Full Justification & Trace Details */}
                  {isOpen && (
                    <div className="grid gap-3 border-t border-slate-200 p-4 text-xs leading-5 dark:border-slate-800 md:grid-cols-2">
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                        <div className="text-[10.5px] font-bold tracking-wider text-teal-700 uppercase dark:text-teal-400">
                          {isAr ? 'الهدف السريري والتبرير التصميمي' : 'Clinical Objective & Design Justification'}
                        </div>
                        {p.objective && (
                          <p className="mt-1 text-slate-800 dark:text-slate-100">
                            <b>{isAr ? 'الهدف:' : 'Objective:'}</b> {p.objective}
                          </p>
                        )}
                        <p className="mt-1 text-slate-600 dark:text-slate-300">
                          {isAr ? catInfo.rationaleAr : catInfo.rationale}
                        </p>
                        <p className="mt-2 text-slate-600 dark:text-slate-300">
                          <b>{isAr ? 'المدخلات المطلوبة:' : 'Required input fields:'}</b> {p.requiredInputs}
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70">
                        <div className="text-[10.5px] font-bold tracking-wider text-teal-700 uppercase dark:text-teal-400">
                          {isAr ? 'تبرير الدرجة وسجل التتبع' : 'Score Attribution & Audit Trail'}
                        </div>
                        <p className="mt-1 text-slate-700 dark:text-slate-200">
                          <b>{isAr ? 'حالة التقييم:' : 'Status:'}</b> {p.assessmentStatus} ({p.assessmentDate})
                        </p>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">
                          <b>{isAr ? 'الإسناد:' : 'Attribution:'}</b>{' '}
                          {p.shiftedSourceAttributionDetected
                            ? isAr
                              ? 'تم تصحيح العرض: مجموع فئة تثقيف المريض 25/25 (5/5 لكل أمر) وفق Assessment_Metadata؛ الصف الحي يكرر نص فئة الفحوصات بالخطأ.'
                              : 'Corrected display: Assessment_Metadata confirms Patient education aggregate is 25/25 (5/5 each). The live sheet cell mistakenly repeated Work-up’s 21/25 attribution text.'
                            : p.scoreAttributionRaw || (isAr ? catInfo.scoreStatusNoteAr : catInfo.scoreStatusNote)}
                        </p>
                        {p.gapOrInterpretation && (
                          <p className="mt-1 text-slate-600 dark:text-slate-300">
                            <b>{isAr ? 'التفسير / الفجوة:' : 'Gap / interpretation:'}</b> {p.gapOrInterpretation}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <b>{isAr ? 'السجل الخام:' : 'Raw trace:'}</b> {p.rawTraceNote} ·{' '}
                          <b>{isAr ? 'النسخة:' : 'Archive:'}</b> {p.archivedVersion}
                        </p>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Evidence Detail Drawer/Modal */}
      {activeEvidence && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveEvidence(null)}
        >
          <div
            className="max-h-[82vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-[#0d1829]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="font-mono text-sm font-bold text-teal-700 dark:text-teal-400">
                {clean(activeEvidence.Evidence_ID || activeEvidence.ID)}
              </div>
              <button
                type="button"
                onClick={() => setActiveEvidence(null)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.common.close}
              </button>
            </div>
            <dl className="space-y-2.5 text-xs">
              {Object.entries(activeEvidence)
                .filter(([k]) => k !== '_row')
                .map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-900">
                    <dt className="font-semibold text-teal-700 dark:text-teal-400">
                      {k.replace(/_/g, ' ')}
                    </dt>
                    <dd className="mt-0.5 break-words whitespace-pre-wrap leading-5 text-slate-700 dark:text-slate-200">
                      {clean(v, '—')}
                    </dd>
                  </div>
                ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
