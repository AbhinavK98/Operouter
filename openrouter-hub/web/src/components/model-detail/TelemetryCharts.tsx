import { useId, useMemo, useState } from 'react';
import type {
  HourlyUptimeBucket,
  PercentileKey,
  PercentilePoint,
  ProviderSeriesPoint,
  UptimeBucket,
} from '../../types/catalog';
import { formatTokensCompact } from '../../lib/format';

export const PERCENTILE_KEYS: PercentileKey[] = ['p50', 'p75', 'p90', 'p95', 'p99'];

export const THROUGHPUT_COLORS: Record<PercentileKey, string> = {
  p50: '#93C5FD',
  p75: '#60A5FA',
  p90: '#3B82F6',
  p95: '#2563EB',
  p99: '#1D4ED8',
};

export const LATENCY_COLORS: Record<PercentileKey, string> = {
  p50: '#22C55E',
  p75: '#EAB308',
  p90: '#F97316',
  p95: '#EF4444',
  p99: '#B91C1C',
};

export const PROVIDER_PALETTE = [
  '#3B82F6',
  '#10B981',
  '#A855F7',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#84CC16',
  '#F97316',
];

function parseUtcTimestamp(raw: string): Date {
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? new Date(raw) : d;
}

export function formatShortAxisDate(raw: string, includeTime = true): string {
  const d = parseUtcTimestamp(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const datePart = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (!includeTime) return datePart;
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart}, ${timePart}`;
}

export function formatDayLabel(raw: string): string {
  const d = parseUtcTimestamp(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(5, 10);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function isUtcToday(raw: string): boolean {
  const d = parseUtcTimestamp(raw);
  const now = new Date();
  return (
    d.getUTCFullYear() === now.getUTCFullYear() &&
    d.getUTCMonth() === now.getUTCMonth() &&
    d.getUTCDate() === now.getUTCDate()
  );
}

function buildLinePath(points: Array<{ x: number; y: number | null }>): string {
  let d = '';
  let penDown = false;
  for (const pt of points) {
    if (pt.y === null || !Number.isFinite(pt.y)) {
      penDown = false;
      continue;
    }
    d += `${penDown ? 'L' : 'M'}${pt.x.toFixed(1)},${pt.y.toFixed(1)} `;
    penDown = true;
  }
  return d.trim();
}

export interface PercentileLineChartProps {
  data: PercentilePoint[];
  colors: Record<PercentileKey, string>;
  formatValue: (v: number) => string;
  unitLabel?: string;
  height?: number;
  showAxes?: boolean;
  hiddenKeys?: Set<PercentileKey>;
}

export function PercentileLineChart({
  data,
  colors,
  formatValue,
  unitLabel,
  height = 148,
  showAxes = false,
  hiddenKeys,
}: PercentileLineChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = showAxes ? 720 : 320;
  const padL = showAxes ? 52 : 6;
  const padR = showAxes ? 16 : 6;
  const padT = showAxes ? 16 : 8;
  const padB = showAxes ? 28 : 8;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const { maxVal, yTicks } = useMemo(() => {
    let max = 0;
    for (const pt of data) {
      for (const k of PERCENTILE_KEYS) {
        if (hiddenKeys?.has(k)) continue;
        const v = pt[k];
        if (typeof v === 'number' && Number.isFinite(v) && v > max) max = v;
      }
    }
    const safeMax = max <= 0 ? 1 : max * 1.12;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => safeMax * f);
    return { maxVal: safeMax, yTicks: ticks };
  }, [data, hiddenKeys]);

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-md border border-dashed border-zinc-200 text-xs text-zinc-400 dark:border-zinc-800 dark:text-zinc-500"
        style={{ height }}
      >
        No telemetry data
      </div>
    );
  }

  const xOf = (i: number) =>
    data.length <= 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW;
  const yOf = (v: number | null) =>
    v === null || !Number.isFinite(v) ? null : padT + innerH - (v / maxVal) * innerH;

  const activePoint = hoverIdx !== null ? data[hoverIdx] : null;
  const activeX = hoverIdx !== null ? xOf(hoverIdx) : 0;
  const xTickIndices =
    data.length <= 2
      ? [0, data.length - 1]
      : [0, Math.floor(data.length * 0.25), Math.floor(data.length * 0.5), Math.floor(data.length * 0.75), data.length - 1];

  return (
    <div className="relative select-none">
      {showAxes && unitLabel && (
        <div className="mb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          {unitLabel}
        </div>
      )}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const clamped = Math.max(0, Math.min(innerW, relX - padL));
          const idx = Math.round((clamped / innerW) * (data.length - 1));
          setHoverIdx(Math.max(0, Math.min(data.length - 1, idx)));
        }}
      >
        {/* Subtle horizontal gridlines */}
        {yTicks.map((tick, idx) => {
          const y = padT + innerH - (tick / maxVal) * innerH;
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={padL + innerW}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={showAxes ? 0.08 : 0.05}
                strokeWidth={1}
              />
              {showAxes && (
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
                >
                  {tick >= 1000 ? `${(tick / 1000).toFixed(1)}k` : Math.round(tick)}
                </text>
              )}
            </g>
          );
        })}

        {/* Series paths (draw P99 behind P50) */}
        {[...PERCENTILE_KEYS].reverse().map((key) => {
          if (hiddenKeys?.has(key)) return null;
          const d = buildLinePath(data.map((pt, i) => ({ x: xOf(i), y: yOf(pt[key]) })));
          if (!d) return null;
          return (
            <path
              key={key}
              d={d}
              fill="none"
              stroke={colors[key]}
              strokeWidth={key === 'p50' ? 1.9 : 1.35}
              strokeLinejoin="round"
              strokeLinecap="round"
              opacity={key === 'p50' ? 1 : 0.85}
            />
          );
        })}

        {/* Hover crosshair */}
        {hoverIdx !== null && (
          <g>
            <line
              x1={activeX}
              x2={activeX}
              y1={padT}
              y2={padT + innerH}
              stroke="currentColor"
              strokeOpacity={0.22}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            {PERCENTILE_KEYS.map((key) => {
              if (hiddenKeys?.has(key)) return null;
              const y = yOf(data[hoverIdx][key]);
              if (y === null) return null;
              return (
                <circle
                  key={key}
                  cx={activeX}
                  cy={y}
                  r={3}
                  fill={colors[key]}
                  stroke="#09090B"
                  strokeWidth={1}
                />
              );
            })}
          </g>
        )}

        {/* X-axis ticks */}
        {showAxes &&
          Array.from(new Set(xTickIndices)).map((i) => (
            <text
              key={i}
              x={xOf(i)}
              y={height - 6}
              textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
              className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
            >
              {formatShortAxisDate(data[i].x, true)}
            </text>
          ))}
      </svg>

      {activePoint && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 z-20 min-w-[155px] rounded-md border border-zinc-200 bg-white/95 p-2.5 text-[11px] shadow-lg backdrop-blur dark:border-zinc-700 dark:bg-[#111215]/95"
          style={
            hoverIdx > data.length * 0.55
              ? { left: 8 }
              : { right: 8 }
          }
        >
          <div className="mb-1.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            {formatShortAxisDate(activePoint.x, true)}
          </div>
          <div className="space-y-1">
            {PERCENTILE_KEYS.map((key) => {
              if (hiddenKeys?.has(key)) return null;
              const v = activePoint[key];
              return (
                <div key={key} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: colors[key] }}
                    />
                    {key.toUpperCase()}
                  </span>
                  <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                    {v === null ? '—' : formatValue(v)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export interface ProviderLineSeries {
  id: string;
  label: string;
  color: string;
}

export interface ProviderLineChartProps {
  data: ProviderSeriesPoint[];
  series: ProviderLineSeries[];
  formatValue: (v: number) => string;
  unitLabel?: string;
  height?: number;
  showAxes?: boolean;
  hiddenIds?: Set<string>;
}

export function ProviderLineChart({
  data,
  series,
  formatValue,
  unitLabel,
  height = 148,
  showAxes = false,
  hiddenIds,
}: ProviderLineChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = showAxes ? 720 : 320;
  const padL = showAxes ? 52 : 6;
  const padR = showAxes ? 16 : 6;
  const padT = showAxes ? 16 : 8;
  const padB = showAxes ? 28 : 8;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const { maxVal, yTicks } = useMemo(() => {
    let max = 0;
    for (const pt of data) {
      for (const s of series) {
        if (hiddenIds?.has(s.id)) continue;
        const v = pt.values[s.id];
        if (typeof v === 'number' && Number.isFinite(v) && v > max) max = v;
      }
    }
    const safeMax = max <= 0 ? 10 : Math.min(100, Math.max(max * 1.15, 0.1));
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => safeMax * f);
    return { maxVal: safeMax, yTicks: ticks };
  }, [data, series, hiddenIds]);

  if (data.length === 0 || series.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-md border border-dashed border-zinc-200 text-xs text-zinc-400 dark:border-zinc-800 dark:text-zinc-500"
        style={{ height }}
      >
        No telemetry data
      </div>
    );
  }

  const xOf = (i: number) =>
    data.length <= 1 ? padL + innerW / 2 : padL + (i / (data.length - 1)) * innerW;
  const yOf = (v: number | undefined) =>
    typeof v !== 'number' || !Number.isFinite(v) ? null : padT + innerH - (v / maxVal) * innerH;

  const activePoint = hoverIdx !== null ? data[hoverIdx] : null;
  const activeX = hoverIdx !== null ? xOf(hoverIdx) : 0;
  const xTickIndices =
    data.length <= 2
      ? [0, data.length - 1]
      : [0, Math.floor(data.length * 0.25), Math.floor(data.length * 0.5), Math.floor(data.length * 0.75), data.length - 1];

  return (
    <div className="relative select-none">
      {showAxes && unitLabel && (
        <div className="mb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          {unitLabel}
        </div>
      )}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const clamped = Math.max(0, Math.min(innerW, relX - padL));
          const idx = Math.round((clamped / innerW) * (data.length - 1));
          setHoverIdx(Math.max(0, Math.min(data.length - 1, idx)));
        }}
      >
        {yTicks.map((tick, idx) => {
          const y = padT + innerH - (tick / maxVal) * innerH;
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={padL + innerW}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={showAxes ? 0.08 : 0.05}
                strokeWidth={1}
              />
              {showAxes && (
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
                >
                  {tick < 1 ? tick.toFixed(2) : tick < 10 ? tick.toFixed(1) : Math.round(tick)}%
                </text>
              )}
            </g>
          );
        })}

        {series.map((s) => {
          if (hiddenIds?.has(s.id)) return null;
          const d = buildLinePath(data.map((pt, i) => ({ x: xOf(i), y: yOf(pt.values[s.id]) })));
          if (!d) return null;
          return (
            <path
              key={s.id}
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth={1.7}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        })}

        {hoverIdx !== null && (
          <g>
            <line
              x1={activeX}
              x2={activeX}
              y1={padT}
              y2={padT + innerH}
              stroke="currentColor"
              strokeOpacity={0.22}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            {series.map((s) => {
              if (hiddenIds?.has(s.id)) return null;
              const y = yOf(data[hoverIdx].values[s.id]);
              if (y === null) return null;
              return (
                <circle
                  key={s.id}
                  cx={activeX}
                  cy={y}
                  r={3}
                  fill={s.color}
                  stroke="#09090B"
                  strokeWidth={1}
                />
              );
            })}
          </g>
        )}

        {showAxes &&
          Array.from(new Set(xTickIndices)).map((i) => (
            <text
              key={i}
              x={xOf(i)}
              y={height - 6}
              textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
              className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
            >
              {formatShortAxisDate(data[i].x, true)}
            </text>
          ))}
      </svg>

      {activePoint && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 z-20 min-w-[165px] rounded-md border border-zinc-200 bg-white/95 p-2.5 text-[11px] shadow-lg backdrop-blur dark:border-zinc-700 dark:bg-[#111215]/95"
          style={hoverIdx > data.length * 0.55 ? { left: 8 } : { right: 8 }}
        >
          <div className="mb-1.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            {formatShortAxisDate(activePoint.x, true)}
          </div>
          <div className="space-y-1">
            {series.map((s) => {
              if (hiddenIds?.has(s.id)) return null;
              const v = activePoint.values[s.id];
              return (
                <div key={s.id} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 truncate text-zinc-600 dark:text-zinc-300">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="truncate">{s.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                    {typeof v === 'number' ? formatValue(v) : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function AvailabilityBlockBar({
  buckets,
  mode = 'availability',
  compact = false,
}: {
  buckets: HourlyUptimeBucket[];
  mode?: 'availability' | 'uptime';
  compact?: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const displayBuckets = compact ? buckets.slice(-16) : buckets;

  if (displayBuckets.length === 0) {
    return (
      <div className={compact ? 'text-xs text-zinc-400' : 'py-4 text-xs text-zinc-400'}>
        No hourly uptime telemetry
      </div>
    );
  }

  const getColor = (val: number | null) => {
    if (val === null) return 'bg-zinc-200 dark:bg-zinc-800/90';
    if (val >= 99) return 'bg-emerald-500';
    if (val >= 97) return 'bg-emerald-400';
    if (val >= 95) return 'bg-amber-400';
    return 'bg-rose-500';
  };

  const first = parseUtcTimestamp(displayBuckets[0].timestamp);
  const last = parseUtcTimestamp(displayBuckets[displayBuckets.length - 1].timestamp);
  const mid1 = parseUtcTimestamp(
    displayBuckets[Math.floor(displayBuckets.length / 3)]?.timestamp ?? displayBuckets[0].timestamp,
  );
  const mid2 = parseUtcTimestamp(
    displayBuckets[Math.floor((displayBuckets.length * 2) / 3)]?.timestamp ??
      displayBuckets[displayBuckets.length - 1].timestamp,
  );

  const active = hoverIdx !== null ? displayBuckets[hoverIdx] : null;
  const activeVal = active ? (mode === 'uptime' ? active.uptime : active.availability) : null;

  return (
    <div className="relative">
      <div
        className={`flex items-stretch ${compact ? 'h-3.5 gap-[2px]' : 'h-7 gap-[2.5px]'}`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {displayBuckets.map((b, idx) => {
          const val = mode === 'uptime' ? b.uptime : b.availability;
          return (
            <div
              key={`${b.timestamp}-${idx}`}
              onMouseEnter={() => setHoverIdx(idx)}
              className={`flex-1 rounded-[2px] transition-opacity ${getColor(val)} ${
                hoverIdx !== null && hoverIdx !== idx ? 'opacity-55' : 'opacity-100'
              }`}
              title={
                compact
                  ? `${formatShortAxisDate(b.timestamp, true)}: ${val === null ? 'No data' : `${val.toFixed(2)}%`}`
                  : undefined
              }
            />
          );
        })}
      </div>

      {!compact && (
        <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
          <span>{first.toLocaleDateString('en-US', { weekday: 'short' })}</span>
          <span>{mid1.toLocaleDateString('en-US', { weekday: 'short' })}</span>
          <span>{mid2.toLocaleDateString('en-US', { weekday: 'short' })}</span>
          <span>{last ? 'Now' : ''}</span>
        </div>
      )}

      {!compact && active && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute -top-11 z-20 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-[11px] shadow-md dark:border-zinc-700 dark:bg-[#111215]"
          style={{
            left: `${Math.min(82, Math.max(4, (hoverIdx / Math.max(1, displayBuckets.length - 1)) * 100))}%`,
            transform: 'translateX(-50%)',
          }}
        >
          <span className="text-zinc-500 dark:text-zinc-400">
            {formatShortAxisDate(active.timestamp, true)}:{' '}
          </span>
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
            {activeVal === null ? 'No data' : `${activeVal.toFixed(2)}%`}
          </span>
        </div>
      )}
    </div>
  );
}

export function AvailabilityLineChart({
  buckets,
  height = 220,
}: {
  buckets: UptimeBucket[];
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 820;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const { minY, yTicks } = useMemo(() => {
    let minVal = 100;
    for (const b of buckets) {
      if (typeof b.availability === 'number' && b.availability < minVal) {
        minVal = b.availability;
      }
    }
    const floored = minVal >= 90 ? 90 : Math.max(0, Math.floor((minVal - 2) / 5) * 5);
    const ticks = [
      floored,
      floored + (100 - floored) * 0.3,
      floored + (100 - floored) * 0.6,
      floored + (100 - floored) * 0.9,
      100,
    ].map((t) => Math.round(t));
    return { minY: floored, yTicks: Array.from(new Set(ticks)) };
  }, [buckets]);

  if (buckets.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-md border border-dashed border-zinc-200 text-xs text-zinc-400 dark:border-zinc-800 dark:text-zinc-500"
        style={{ height }}
      >
        No 24-hour bucket telemetry available
      </div>
    );
  }

  const range = Math.max(1, 100 - minY);
  const xOf = (i: number) =>
    buckets.length <= 1 ? padL + innerW / 2 : padL + (i / (buckets.length - 1)) * innerW;
  const yOf = (v: number | null) =>
    v === null || !Number.isFinite(v)
      ? null
      : padT + innerH - ((Math.max(minY, Math.min(100, v)) - minY) / range) * innerH;

  const path = buildLinePath(buckets.map((b, i) => ({ x: xOf(i), y: yOf(b.availability) })));
  const xTickIndices = Array.from(
    new Set([
      0,
      Math.floor(buckets.length * 0.2),
      Math.floor(buckets.length * 0.4),
      Math.floor(buckets.length * 0.6),
      Math.floor(buckets.length * 0.8),
      buckets.length - 1,
    ]),
  );
  const active = hoverIdx !== null ? buckets[hoverIdx] : null;

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const clamped = Math.max(0, Math.min(innerW, relX - padL));
          const idx = Math.round((clamped / innerW) * (buckets.length - 1));
          setHoverIdx(Math.max(0, Math.min(buckets.length - 1, idx)));
        }}
      >
        {yTicks.map((tick) => {
          const y = padT + innerH - ((tick - minY) / range) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                x2={padL + innerW}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.07}
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        <path
          d={path}
          fill="none"
          stroke="#3CB371"
          strokeWidth={1.8}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {hoverIdx !== null && (
          <g>
            <line
              x1={xOf(hoverIdx)}
              x2={xOf(hoverIdx)}
              y1={padT}
              y2={padT + innerH}
              stroke="currentColor"
              strokeOpacity={0.22}
              strokeDasharray="3 3"
            />
            {yOf(buckets[hoverIdx].availability) !== null && (
              <circle
                cx={xOf(hoverIdx)}
                cy={yOf(buckets[hoverIdx].availability) ?? 0}
                r={3.5}
                fill="#3CB371"
                stroke="#09090B"
                strokeWidth={1.2}
              />
            )}
          </g>
        )}

        {xTickIndices.map((i) => (
          <text
            key={i}
            x={xOf(i)}
            y={height - 6}
            textAnchor={i === 0 ? 'start' : i === buckets.length - 1 ? 'end' : 'middle'}
            className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
          >
            {formatShortAxisDate(buckets[i].timestamp, true)}
          </text>
        ))}
      </svg>

      {active && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 z-20 rounded-md border border-zinc-200 bg-white/95 p-2.5 text-[11px] shadow-lg backdrop-blur dark:border-zinc-700 dark:bg-[#111215]/95"
          style={hoverIdx > buckets.length * 0.55 ? { left: 56 } : { right: 16 }}
        >
          <div className="mb-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            {formatShortAxisDate(active.timestamp, true)}
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-zinc-600 dark:text-zinc-300">Availability</span>
            <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {active.availability === null ? '—' : `${active.availability.toFixed(2)}%`}
            </span>
          </div>
          {active.availabilityWithoutRouting !== null && (
            <div className="mt-0.5 flex items-center justify-between gap-4">
              <span className="text-zinc-500 dark:text-zinc-400">No failover</span>
              <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                {active.availabilityWithoutRouting.toFixed(2)}%
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface StackedSeriesDef {
  key: string;
  label: string;
  color: string;
}

export interface StackedBarDatum {
  date: string;
  values: Record<string, number>;
}

export function StackedBarChart({
  data,
  series,
  hiddenKeys,
  valueFormatter = formatTokensCompact,
  height = 240,
  projectPartialToday = true,
}: {
  data: StackedBarDatum[];
  series: StackedSeriesDef[];
  hiddenKeys?: Set<string>;
  valueFormatter?: (v: number) => string;
  height?: number;
  projectPartialToday?: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const patternId = useId().replace(/:/g, '');

  const visibleSeries = series.filter((s) => !hiddenKeys?.has(s.key));
  const width = 560;
  const padL = 52;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const nowFraction = useMemo(() => {
    const now = new Date();
    const secs = now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds();
    return Math.max(0.15, Math.min(0.95, secs / 86_400));
  }, []);

  const { bars, maxVal, yTicks } = useMemo(() => {
    const computed = data.map((d) => {
      const actualTotal = visibleSeries.reduce((sum, s) => sum + Math.max(0, d.values[s.key] ?? 0), 0);
      const isToday = projectPartialToday && isUtcToday(d.date);
      const projectedTotal = isToday ? actualTotal / nowFraction : actualTotal;
      return {
        date: d.date,
        values: d.values,
        actualTotal,
        projectedExtra: Math.max(0, projectedTotal - actualTotal),
        totalWithProj: projectedTotal,
        isToday,
      };
    });
    const peak = Math.max(1, ...computed.map((b) => b.totalWithProj));
    const safeMax = peak * 1.1;
    const ticks = [0.25, 0.5, 0.75, 1].map((f) => safeMax * f);
    return { bars: computed, maxVal: safeMax, yTicks: ticks };
  }, [data, visibleSeries, projectPartialToday, nowFraction]);

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-md border border-dashed border-zinc-200 text-xs text-zinc-400 dark:border-zinc-800 dark:text-zinc-500"
        style={{ height }}
      >
        No activity data yet
      </div>
    );
  }

  const slotW = innerW / Math.max(1, bars.length);
  const barW = Math.min(48, Math.max(12, slotW * 0.42));
  const active = hoverIdx !== null ? bars[hoverIdx] : null;

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <pattern
            id={`hatch-${patternId}`}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="8" height="8" fill="#52525B" fillOpacity="0.28" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#A1A1AA" strokeOpacity="0.45" strokeWidth="2.5" />
          </pattern>
        </defs>

        {yTicks.map((tick, idx) => {
          const y = padT + innerH - (tick / maxVal) * innerH;
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={padL + innerW}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.07}
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
              >
                {valueFormatter(tick)}
              </text>
            </g>
          );
        })}

        {/* Baseline */}
        <line
          x1={padL}
          x2={padL + innerW}
          y1={padT + innerH}
          y2={padT + innerH}
          stroke="currentColor"
          strokeOpacity={0.14}
        />

        {bars.map((bar, i) => {
          const cx = padL + slotW * i + slotW / 2;
          const bx = cx - barW / 2;
          let yCursor = padT + innerH;
          const isDimmed = hoverIdx !== null && hoverIdx !== i;

          return (
            <g
              key={bar.date}
              onMouseEnter={() => setHoverIdx(i)}
              className="cursor-pointer"
              opacity={isDimmed ? 0.45 : 1}
            >
              {/* Invisible hover column */}
              <rect
                x={padL + slotW * i}
                y={padT}
                width={slotW}
                height={innerH}
                fill="transparent"
              />
              {visibleSeries.map((s) => {
                const v = Math.max(0, bar.values[s.key] ?? 0);
                if (v <= 0) return null;
                const h = Math.max(1, (v / maxVal) * innerH);
                yCursor -= h;
                return (
                  <rect
                    key={s.key}
                    x={bx}
                    y={yCursor}
                    width={barW}
                    height={h}
                    fill={s.color}
                    rx={1}
                  />
                );
              })}

              {bar.isToday && bar.projectedExtra > 0 && (
                <rect
                  x={bx}
                  y={yCursor - (bar.projectedExtra / maxVal) * innerH}
                  width={barW}
                  height={Math.max(2, (bar.projectedExtra / maxVal) * innerH)}
                  fill={`url(#hatch-${patternId})`}
                  rx={1}
                />
              )}

              {(bars.length <= 8 || i % Math.ceil(bars.length / 8) === 0 || i === bars.length - 1) && (
                <text
                  x={cx}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
                >
                  {formatDayLabel(bar.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {active && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 z-20 min-w-[165px] rounded-md border border-zinc-200 bg-white/95 p-2.5 text-[11px] shadow-lg backdrop-blur dark:border-zinc-700 dark:bg-[#111215]/95"
          style={hoverIdx > bars.length / 2 ? { left: 56 } : { right: 16 }}
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            <span>{formatDayLabel(active.date)}</span>
            {active.isToday && <span>UTC partial</span>}
          </div>
          <div className="space-y-1">
            {[...visibleSeries].reverse().map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                  <span
                    className="h-2 w-2 rounded-sm"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.label}
                </span>
                <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                  {valueFormatter(Math.max(0, active.values[s.key] ?? 0))}
                </span>
              </div>
            ))}
            <div className="mt-1 flex items-center justify-between gap-3 border-t border-zinc-200 pt-1 dark:border-zinc-800">
              <span className="font-medium text-zinc-700 dark:text-zinc-200">Total</span>
              <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {valueFormatter(active.actualTotal)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
