import { useState } from 'react';
import type {
  ActivityPoint,
  PercentilePoint,
  ProviderSeriesPoint,
  UptimeBucket,
} from '../types/catalog';
import { formatTokensCompact } from '../lib/format';

const SERIES_COLORS = ['#22D3EE', '#38BDF8', '#A78BFA', '#FB923C', '#34D399'];

function shortTimestamp(raw: string): string {
  const parts = raw.split(' ');
  const datePart = parts[0] ?? raw;
  const timePart = parts[1]?.slice(0, 5) ?? '';
  const md = datePart.slice(5);
  return timePart ? `${md} ${timePart}` : md;
}

interface PercentileLineChartProps {
  title: string;
  subtitle?: string;
  data: PercentilePoint[];
  unit: string;
}

export function PercentileLineChart({
  title,
  subtitle,
  data,
  unit,
}: PercentileLineChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length < 2) {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#0D111A]">
        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
        <div className="mt-6 text-center font-mono text-[11px] text-zinc-400">
          No telemetry points available yet.
        </div>
      </div>
    );
  }

  const W = 560;
  const H = 170;
  const PAD_L = 44;
  const PAD_R = 12;
  const PAD_T = 12;
  const PAD_B = 24;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const keys = [
    { key: 'p50', label: 'P50', color: '#22D3EE' },
    { key: 'p75', label: 'P75', color: '#38BDF8' },
    { key: 'p90', label: 'P90', color: '#A78BFA' },
    { key: 'p99', label: 'P99', color: '#FB923C' },
  ] as const;

  let maxVal = 0;
  for (const pt of data) {
    for (const k of keys) {
      const v = pt[k.key];
      if (typeof v === 'number' && v > maxVal) maxVal = v;
    }
  }
  maxVal = maxVal > 0 ? maxVal * 1.1 : 1;

  const xAt = (idx: number) => PAD_L + (idx / Math.max(1, data.length - 1)) * plotW;
  const yAt = (val: number) => PAD_T + plotH - (val / maxVal) * plotH;

  const active = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1];
  const formatVal = (v: number | null) => {
    if (v === null) return '—';
    if (unit === 'ms') return v >= 1000 ? `${(v / 1000).toFixed(2)}s` : `${Math.round(v)}ms`;
    return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${unit}`;
  };

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#0D111A]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
          {subtitle && (
            <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{subtitle}</div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] tabular-nums">
          {keys.map((k) => (
            <span key={k.key} className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: k.color }} />
              {k.label}: <span className="text-zinc-900 dark:text-white">{formatVal(active?.[k.key] ?? null)}</span>
            </span>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 w-full overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0, 0.5, 1].map((t) => {
          const y = PAD_T + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-zinc-200 dark:text-zinc-800"
                strokeWidth="1"
              />
              <text
                x={PAD_L - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-zinc-400 font-mono text-[9px]"
              >
                {formatVal(maxVal * t)}
              </text>
            </g>
          );
        })}

        {keys.map((k) => {
          const coords: string[] = [];
          data.forEach((pt, idx) => {
            const v = pt[k.key];
            if (typeof v === 'number') {
              coords.push(`${xAt(idx).toFixed(1)},${yAt(v).toFixed(1)}`);
            }
          });
          if (coords.length < 2) return null;
          return (
            <polyline
              key={k.key}
              fill="none"
              stroke={k.color}
              strokeWidth={k.key === 'p50' ? 2 : 1.3}
              strokeOpacity={k.key === 'p50' ? 1 : 0.72}
              points={coords.join(' ')}
            />
          );
        })}

        {hoverIdx !== null && (
          <line
            x1={xAt(hoverIdx)}
            x2={xAt(hoverIdx)}
            y1={PAD_T}
            y2={PAD_T + plotH}
            stroke="currentColor"
            className="text-zinc-400 dark:text-zinc-600"
            strokeDasharray="2 2"
          />
        )}

        {data.map((pt, idx) => {
          const sliceW = plotW / Math.max(1, data.length - 1);
          return (
            <rect
              key={pt.x}
              x={xAt(idx) - sliceW / 2}
              y={PAD_T}
              width={sliceW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          );
        })}

        <text x={PAD_L} y={H - 5} className="fill-zinc-400 font-mono text-[9px]">
          {shortTimestamp(data[0].x)}
        </text>
        <text x={W - PAD_R} y={H - 5} textAnchor="end" className="fill-zinc-400 font-mono text-[9px]">
          {active ? shortTimestamp(active.x) : shortTimestamp(data[data.length - 1].x)}
        </text>
      </svg>
    </div>
  );
}

interface ActivityBarChartProps {
  data: ActivityPoint[];
}

export function ActivityBarChart({ data }: ActivityBarChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white p-6 text-center font-mono text-xs text-zinc-400 dark:border-zinc-800 dark:bg-[#0D111A]">
        No historical activity telemetry returned for this model.
      </div>
    );
  }

  const maxTokens = Math.max(
    1,
    ...data.map((d) => d.promptTokens + d.completionTokens),
  );
  const active = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1];

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#0D111A]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Daily Token Activity
          </div>
          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {active.date.slice(0, 10)} · Prompt {formatTokensCompact(active.promptTokens)} · Output{' '}
            {formatTokensCompact(active.completionTokens)} · Cached{' '}
            {formatTokensCompact(active.cachedTokens)} · {active.count.toLocaleString()} reqs
          </div>
        </div>
        <div className="flex items-center gap-3 font-mono text-[10px] text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-zinc-400 dark:bg-zinc-600" />
            Prompt
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-[var(--brand)]" />
            Completion
          </span>
        </div>
      </div>

      <div
        className="mt-4 flex h-44 items-end gap-1"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {data.map((d, idx) => {
          const total = d.promptTokens + d.completionTokens;
          const totalPct = Math.max(3, (total / maxTokens) * 100);
          const compPct = total > 0 ? (d.completionTokens / total) * 100 : 0;
          const isHovered = hoverIdx === idx;
          return (
            <button
              key={d.date}
              type="button"
              onMouseEnter={() => setHoverIdx(idx)}
              className="group relative flex h-full flex-1 flex-col justify-end focus:outline-none"
              aria-label={`${d.date.slice(0, 10)}: ${formatTokensCompact(total)} tokens`}
            >
              <div
                className={`flex w-full flex-col justify-end overflow-hidden rounded-t-[2px] transition-opacity ${
                  hoverIdx !== null && !isHovered ? 'opacity-45' : 'opacity-100'
                }`}
                style={{ height: `${totalPct}%` }}
              >
                <div
                  className="w-full bg-[var(--brand)]"
                  style={{ height: `${Math.max(compPct, d.completionTokens > 0 ? 4 : 0)}%` }}
                />
                <div className="w-full flex-1 bg-zinc-400 dark:bg-zinc-700" />
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex justify-between font-mono text-[10px] text-zinc-400">
        <span>{data[0].date.slice(0, 10)}</span>
        <span>{data[data.length - 1].date.slice(0, 10)}</span>
      </div>
    </div>
  );
}

interface UptimeStripChartProps {
  buckets: UptimeBucket[];
  recentAvailability: number | null;
  recentWithoutRouting: number | null;
}

export function UptimeStripChart({
  buckets,
  recentAvailability,
  recentWithoutRouting,
}: UptimeStripChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const shown = buckets.slice(-96);
  const active = hoverIdx !== null ? shown[hoverIdx] : null;

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#0D111A]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Recent Availability (10-min buckets)
          </div>
          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {active
              ? `${shortTimestamp(active.timestamp)} · Routed ${active.availability?.toFixed(2) ?? '—'}% · Raw ${active.availabilityWithoutRouting?.toFixed(2) ?? '—'}%`
              : `With routing: ${recentAvailability !== null ? `${recentAvailability.toFixed(2)}%` : '—'} · Without routing: ${recentWithoutRouting !== null ? `${recentWithoutRouting.toFixed(2)}%` : '—'}`}
          </div>
        </div>
        {recentAvailability !== null && (
          <span className="rounded bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
            {recentAvailability.toFixed(2)}%
          </span>
        )}
      </div>

      {shown.length > 0 ? (
        <div
          className="mt-3 flex h-8 items-stretch gap-[2px]"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {shown.map((b, idx) => {
            const val = b.availability;
            const color =
              val === null
                ? 'bg-zinc-200 dark:bg-zinc-800'
                : val >= 99
                  ? 'bg-emerald-500'
                  : val >= 95
                    ? 'bg-amber-400'
                    : 'bg-rose-500';
            return (
              <div
                key={b.timestamp}
                onMouseEnter={() => setHoverIdx(idx)}
                className={`flex-1 rounded-[1px] transition-opacity ${color} ${
                  hoverIdx !== null && hoverIdx !== idx ? 'opacity-50' : 'opacity-100'
                }`}
              />
            );
          })}
        </div>
      ) : (
        <div className="mt-3 font-mono text-[11px] text-zinc-400">No uptime buckets available.</div>
      )}
    </div>
  );
}

interface ProviderRateChartProps {
  title: string;
  data: ProviderSeriesPoint[];
  providerNames: Record<string, string>;
  unit?: string;
}

export function ProviderRateChart({
  title,
  data,
  providerNames,
  unit = '%',
}: ProviderRateChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const seriesKeys = Array.from(
    new Set(data.flatMap((d) => Object.keys(d.values))),
  ).slice(0, 5);

  if (data.length < 2 || seriesKeys.length === 0) {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#0D111A]">
        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
        <div className="mt-6 text-center font-mono text-[11px] text-zinc-400">
          No per-provider rate series available yet.
        </div>
      </div>
    );
  }

  const W = 560;
  const H = 155;
  const PAD_L = 40;
  const PAD_R = 12;
  const PAD_T = 12;
  const PAD_B = 22;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  let maxVal = 0;
  for (const pt of data) {
    for (const k of seriesKeys) {
      const v = pt.values[k];
      if (typeof v === 'number' && v > maxVal) maxVal = v;
    }
  }
  maxVal = maxVal > 0 ? Math.min(100, maxVal * 1.15) : 10;

  const xAt = (idx: number) => PAD_L + (idx / Math.max(1, data.length - 1)) * plotW;
  const yAt = (val: number) => PAD_T + plotH - (val / maxVal) * plotH;
  const active = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1];

  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#0D111A]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] tabular-nums">
          {seriesKeys.map((k, idx) => {
            const label = providerNames[k] ?? k.slice(0, 8);
            const val = active?.values[k];
            return (
              <span key={k} className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                />
                {label}:{' '}
                <span className="text-zinc-900 dark:text-white">
                  {typeof val === 'number' ? `${val.toFixed(1)}${unit}` : '—'}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 w-full overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0, 0.5, 1].map((t) => {
          const y = PAD_T + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={PAD_L}
                x2={W - PAD_R}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-zinc-200 dark:text-zinc-800"
              />
              <text
                x={PAD_L - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-zinc-400 font-mono text-[9px]"
              >
                {(maxVal * t).toFixed(0)}
                {unit}
              </text>
            </g>
          );
        })}

        {seriesKeys.map((k, sIdx) => {
          const coords: string[] = [];
          data.forEach((pt, idx) => {
            const v = pt.values[k];
            if (typeof v === 'number') {
              coords.push(`${xAt(idx).toFixed(1)},${yAt(v).toFixed(1)}`);
            }
          });
          if (coords.length < 2) return null;
          return (
            <polyline
              key={k}
              fill="none"
              stroke={SERIES_COLORS[sIdx % SERIES_COLORS.length]}
              strokeWidth={1.8}
              points={coords.join(' ')}
            />
          );
        })}

        {data.map((pt, idx) => {
          const sliceW = plotW / Math.max(1, data.length - 1);
          return (
            <rect
              key={pt.x}
              x={xAt(idx) - sliceW / 2}
              y={PAD_T}
              width={sliceW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
            />
          );
        })}

        <text x={PAD_L} y={H - 5} className="fill-zinc-400 font-mono text-[9px]">
          {shortTimestamp(data[0].x)}
        </text>
        <text x={W - PAD_R} y={H - 5} textAnchor="end" className="fill-zinc-400 font-mono text-[9px]">
          {active ? shortTimestamp(active.x) : shortTimestamp(data[data.length - 1].x)}
        </text>
      </svg>
    </div>
  );
}
