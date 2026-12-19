import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { excerpt, readable } from '../utils/formatters';

export const DONUT_PALETTE = ['#0f766e', '#334155', '#0d9488', '#64748b', '#99a3b3'];

export function Panel({
  title,
  sub,
  children,
  className = '',
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 ${className}`}
    >
      {sub && (
        <div className="mb-2 text-[10px] font-bold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">
          {sub}
        </div>
      )}
      <h3 className="mb-4 text-base font-semibold tracking-tight text-slate-900 dark:text-white">
        {title}
      </h3>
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
  const bar =
    accent === 'rose' ? 'bg-rose-500' : accent === 'navy' ? 'bg-slate-700' : 'bg-teal-600';
  return (
    <div
      data-sk-anchor={`metric-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
      className="relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800"
    >
      <div className={`absolute inset-y-0 left-0 w-1 ${bar}`} />
      <div className="pl-2">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
        <div className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums dark:text-white">
          {value}
        </div>
        <div className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{detail}</div>
      </div>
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
    <div className="space-y-4">
      {items.slice(0, limit).map(([name, n]) => (
        <div key={name}>
          <div className="mb-2 flex items-center justify-between gap-4 text-sm">
            <span className="min-w-0 break-words text-slate-700 dark:text-slate-200">{name}</span>
            <b className="shrink-0 tabular-nums text-slate-900 dark:text-white">{n}</b>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
            <div
              className="h-full rounded-full bg-teal-600 transition-all duration-300"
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
                  <Cell
                    key={entry.name}
                    fill={DONUT_PALETTE[idx % DONUT_PALETTE.length]}
                  />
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
          <div className="h-full w-full rounded-full bg-slate-200 dark:bg-slate-700" />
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
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
      <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">{title}</h4>
      <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200">
        {long ? excerpt(full, limit) : full}
      </p>
      {long && (
        <details className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-700">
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
