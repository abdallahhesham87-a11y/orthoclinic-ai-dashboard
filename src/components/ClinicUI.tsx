import React, { useEffect, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { excerpt, readable } from '../utils/formatters';

export const DONUT_PALETTE = ['#0d9488', '#334155', '#14b8a6', '#64748b', '#94a3b8'];

export function AnimatedNumber({ value, duration = 500 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(value);
      return;
    }

    const start = display;
    const diff = value - start;
    if (diff === 0) return;

    const startTime = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(start + diff * eased));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  return <span className="tabular-nums">{display}</span>;
}

export function CircularProgress({
  percent,
  size = 48,
  stroke = 4.5,
  color = '#0d9488',
  label,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={label || `${Math.round(clamped)}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-200 dark:text-slate-700/80"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className="absolute text-[10px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}

export function KpiCard({
  label,
  value,
  detail,
  icon,
  tone = 'teal',
  progressPct,
  onClick,
}: {
  label: string;
  value: number | string;
  detail: string;
  icon: React.ReactNode;
  tone?: 'teal' | 'blue' | 'rose' | 'amber' | 'slate';
  progressPct?: number;
  onClick?: () => void;
}) {
  const iconTone =
    tone === 'rose'
      ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300'
      : tone === 'amber'
        ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300'
        : tone === 'blue'
          ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300'
          : tone === 'slate'
            ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            : 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300';

  const ringColor =
    tone === 'rose'
      ? '#e11d48'
      : tone === 'amber'
        ? '#d97706'
        : tone === 'blue'
          ? '#2563eb'
          : tone === 'slate'
            ? '#64748b'
            : '#0d9488';

  const Wrapper: React.ElementType = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-start transition duration-200 dark:border-slate-800 dark:bg-[#0d1829] ${
        onClick
          ? 'cursor-pointer hover:border-teal-400 hover:shadow-sm dark:hover:border-teal-600/80'
          : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconTone}`}>
          {icon}
        </div>
        {progressPct !== undefined && (
          <CircularProgress percent={progressPct} size={40} stroke={3.5} color={ringColor} />
        )}
      </div>

      <div className="mt-3">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
        <div className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
          {typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
        </div>
        <div className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">{detail}</div>
      </div>
    </Wrapper>
  );
}

export function Panel({
  title,
  sub,
  action,
  children,
  className = '',
}: {
  title: string;
  sub?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1829] ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {sub && (
            <div className="mb-1 text-[11px] font-medium text-teal-700 dark:text-teal-400">
              {sub}
            </div>
          )}
          <h3 className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
            {title}
          </h3>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function Metric({
  label,
  value,
  detail,
  accent = 'teal',
}: {
  label: string;
  value: number | string;
  detail: string;
  accent?: 'teal' | 'rose' | 'navy';
}) {
  const numColor =
    accent === 'rose'
      ? 'text-rose-600 dark:text-rose-400'
      : accent === 'navy'
        ? 'text-slate-900 dark:text-slate-100'
        : 'text-teal-700 dark:text-teal-300';
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0d1829]">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`mt-2 text-3xl font-bold tracking-tight tabular-nums ${numColor}`}>
        {typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
      </div>
      <div className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{detail}</div>
    </div>
  );
}

export function Bars({ items, limit = 5 }: { items: [string, number][]; limit?: number }) {
  const max = Math.max(1, ...items.map((x) => x[1]));
  if (!items.length) {
    return (
      <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">
        No records yet. Submit a patient registration to populate this panel.
      </p>
    );
  }
  return (
    <div className="space-y-3.5">
      {items.slice(0, limit).map(([name, n]) => (
        <div key={name}>
          <div className="mb-1.5 flex items-center justify-between gap-4 text-xs">
            <span className="min-w-0 break-words font-medium text-slate-700 dark:text-slate-200">
              {name}
            </span>
            <b className="shrink-0 tabular-nums text-slate-900 dark:text-white">{n}</b>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-teal-600 transition-all duration-500 dark:bg-teal-500"
              style={{ width: `${(n / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Donut({ items }: { items: [string, number][] }) {
  const top = items.slice(0, 5);
  const total = items.reduce((sum, x) => sum + x[1], 0);
  const chartData = top.map(([name, value]) => ({ name, value }));

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div
        aria-label="Case distribution donut chart"
        role="img"
        className="relative h-40 w-40 shrink-0"
      >
        {total > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={72}
                paddingAngle={2}
                stroke="none"
              >
                {chartData.map((entry, idx) => (
                  <Cell key={entry.name} fill={DONUT_PALETTE[idx % DONUT_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: unknown) => {
                  const n = Number(value ?? 0);
                  const pct = total ? Math.round((n / total) * 100) : 0;
                  return [`${n} (${pct}%)`, 'Cases'];
                }}
                contentStyle={{
                  borderRadius: '0.75rem',
                  border: '1px solid #cbd5e1',
                  fontSize: '12px',
                  padding: '6px 10px',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-full bg-slate-200 dark:bg-slate-800" />
        )}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <b className="text-2xl text-slate-900 tabular-nums dark:text-white">{total}</b>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">cases</span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {top.map(([name, n], i) => (
          <div key={name} className="flex items-center gap-2 text-xs">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: DONUT_PALETTE[i % DONUT_PALETTE.length] }}
            />
            <span className="min-w-0 flex-1 break-words text-slate-600 dark:text-slate-300">
              {name}
            </span>
            <b className="tabular-nums text-slate-900 dark:text-white">{n}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Note({
  title,
  body,
  limit = 220,
}: {
  title: string;
  body: unknown;
  limit?: number;
}) {
  const full = readable(body);
  const long = full.length > limit;
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0d1829]">
      <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">{title}</h4>
      <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200">
        {long ? excerpt(full, limit) : full}
      </p>
      {long && (
        <details className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <summary className="cursor-pointer text-xs font-semibold text-teal-700 hover:text-teal-800 dark:text-teal-300">
            Read full clinical note
          </summary>
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200">
            {full}
          </p>
        </details>
      )}
    </section>
  );
}
