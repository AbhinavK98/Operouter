import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CatalogModel } from '../../types/catalog';
import { formatPricePerMillion } from '../../lib/format';

export interface ScatterPoint {
  model: CatalogModel;
  price: number;
  score: number;
  color: string;
}

const PROVIDER_COLORS: Record<string, string> = {
  openai: '#10B981',
  anthropic: '#F59E0B',
  google: '#38BDF8',
  deepseek: '#3B82F6',
  'x-ai': '#E4E4E7',
  meta: '#60A5FA',
  'meta-llama': '#60A5FA',
  mistralai: '#F97316',
  qwen: '#A855F7',
  'z-ai': '#EC4899',
  nvidia: '#84CC16',
  moonshotai: '#14B8A6',
};

const FALLBACK_COLORS = ['#60A5FA', '#34D399', '#A855F7', '#F59E0B', '#EC4899', '#38BDF8', '#F97316'];

export function getProviderDotColor(provider: string): string {
  const clean = provider.toLowerCase();
  if (PROVIDER_COLORS[clean]) return PROVIDER_COLORS[clean];
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

function stripProvider(name: string): string {
  const idx = name.indexOf(':');
  return idx !== -1 ? name.slice(idx + 1).trim() : name.trim();
}

export function BenchmarkScatterChart({
  models,
  metricKey,
  metricLabel,
  showPareto,
  height = 290,
}: {
  models: CatalogModel[];
  metricKey: string;
  metricLabel: string;
  showPareto: boolean;
  height?: number;
}) {
  const navigate = useNavigate();
  const [hovered, setHovered] = useState<ScatterPoint | null>(null);

  const points = useMemo<ScatterPoint[]>(() => {
    const out: ScatterPoint[] = [];
    for (const m of models) {
      const score = m.benchmarks?.aa?.[metricKey];
      if (typeof score !== 'number' || !Number.isFinite(score)) continue;
      const price = m.pricing.promptPerMillion;
      if (!Number.isFinite(price) || price < 0) continue;
      out.push({
        model: m,
        price,
        score,
        color: getProviderDotColor(m.provider),
      });
    }
    return out
      .sort((a, b) => b.score - a.score)
      .slice(0, 35);
  }, [models, metricKey]);

  const width = 760;
  const padL = 52;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const { maxPrice, minScore, maxScore, xTicks, yTicks, paretoPoints } = useMemo(() => {
    if (points.length === 0) {
      return {
        maxPrice: 1,
        minScore: 0,
        maxScore: 100,
        xTicks: [0, 0.5, 1],
        yTicks: [0, 50, 100],
        paretoPoints: [] as ScatterPoint[],
      };
    }
    const prices = points.map((p) => p.price);
    const scores = points.map((p) => p.score);
    // Cap outlier pricing gracefully at p95*1.15 or max if compact
    const sortedP = [...prices].sort((a, b) => a - b);
    const maxP = Math.max(0.5, Math.min(Math.max(...prices) * 1.08, (sortedP[Math.floor(sortedP.length * 0.96)] ?? 1) * 1.25));
    const lo = Math.max(0, Math.floor((Math.min(...scores) - 4) / 10) * 10);
    const hi = Math.min(100, Math.ceil((Math.max(...scores) + 4) / 10) * 10);
    const safeHi = hi <= lo ? lo + 10 : hi;

    // Compute upper-left Pareto frontier (higher score, lower price)
    const byPriceAsc = [...points]
      .filter((p) => p.price <= maxP)
      .sort((a, b) => (a.price === b.price ? b.score - a.score : a.price - b.price));
    const frontier: ScatterPoint[] = [];
    let bestScore = -Infinity;
    for (const pt of byPriceAsc) {
      if (pt.score > bestScore) {
        frontier.push(pt);
        bestScore = pt.score;
      }
    }

    return {
      maxPrice: maxP,
      minScore: lo,
      maxScore: safeHi,
      xTicks: [0, 0.25, 0.5, 0.75, 1].map((f) => maxP * f),
      yTicks: [0, 0.25, 0.5, 0.75, 1].map((f) => lo + (safeHi - lo) * f),
      paretoPoints: frontier,
    };
  }, [points]);

  if (points.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-zinc-200 text-xs text-zinc-400 dark:border-white/10"
        style={{ height }}
      >
        No benchmark scores returned for {metricLabel} yet.
      </div>
    );
  }

  const xOf = (price: number) => padL + (Math.min(maxPrice, Math.max(0, price)) / maxPrice) * innerW;
  const yOf = (score: number) =>
    padT + innerH - ((score - minScore) / Math.max(1, maxScore - minScore)) * innerH;

  const paretoPath = paretoPoints
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${xOf(pt.price).toFixed(1)},${yOf(pt.score).toFixed(1)}`)
    .join(' ');

  return (
    <div className="relative select-none">
      <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
        <span>{metricLabel}</span>
        <span className="font-mono text-[10px]">
          TOP {points.filter((p) => p.price <= maxPrice).length} PLOTTED · CLICK ANY DOT TO OPEN MODEL
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setHovered(null)}
      >
        {yTicks.map((tick, idx) => {
          const y = yOf(tick);
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={padL + innerW}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.08}
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
              >
                {Math.round(tick)}
              </text>
            </g>
          );
        })}

        {xTicks.map((tick, idx) => {
          const x = xOf(tick);
          return (
            <g key={idx}>
              <line
                x1={x}
                x2={x}
                y1={padT}
                y2={padT + innerH}
                stroke="currentColor"
                strokeOpacity={0.06}
                strokeDasharray="3 3"
              />
              <text
                x={x}
                y={height - 10}
                textAnchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
                className="fill-zinc-500 font-mono text-[10px] dark:fill-zinc-400"
              >
                ${tick.toFixed(tick >= 1 ? 2 : 2)}
              </text>
            </g>
          );
        })}

        <text
          x={padL + innerW}
          y={padT + innerH - 6}
          textAnchor="end"
          className="fill-zinc-400 font-mono text-[10px]"
        >
          $/1M input tokens
        </text>

        {/* Pareto frontier line */}
        {showPareto && paretoPoints.length >= 2 && (
          <path
            d={paretoPath}
            fill="none"
            stroke="var(--brand)"
            strokeWidth={1.8}
            strokeDasharray="5 4"
            opacity={0.9}
          />
        )}

        {/* Dots */}
        {points
          .filter((p) => p.price <= maxPrice)
          .map((pt) => {
            const cx = xOf(pt.price);
            const cy = yOf(pt.score);
            const isHovered = hovered?.model.id === pt.model.id;
            const onPareto = showPareto && paretoPoints.some((fp) => fp.model.id === pt.model.id);
            return (
              <g
                key={pt.model.id}
                className="cursor-pointer"
                onMouseEnter={() => setHovered(pt)}
                onClick={() => navigate(`/models/${pt.model.id}`)}
              >
                {(isHovered || onPareto) && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 9 : 7}
                    fill="none"
                    stroke="var(--brand)"
                    strokeWidth={isHovered ? 1.8 : 1}
                    opacity={isHovered ? 1 : 0.65}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 5.5 : 4.2}
                  fill={pt.color}
                  stroke="#09090B"
                  strokeWidth={1}
                  opacity={hovered && !isHovered ? 0.35 : 0.95}
                />
              </g>
            );
          })}
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute top-7 z-20 min-w-[190px] rounded-lg border border-zinc-200 bg-white/95 p-3 text-xs shadow-xl backdrop-blur dark:border-white/15 dark:bg-[#111418]/95"
          style={hovered.price > maxPrice * 0.55 ? { left: 56 } : { right: 20 }}
        >
          <div className="font-semibold text-zinc-900 dark:text-white">
            {stripProvider(hovered.model.name)}
          </div>
          <div className="font-mono text-[10px] text-zinc-500">{hovered.model.id}</div>
          <div className="mt-2 flex items-center justify-between gap-4 border-t border-zinc-200 pt-2 dark:border-white/10">
            <span className="text-zinc-500 dark:text-zinc-400">{metricLabel}</span>
            <span className="font-mono font-semibold tabular-nums text-[var(--brand)]">
              {hovered.score}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-zinc-500 dark:text-zinc-400">Input price</span>
            <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
              {formatPricePerMillion(hovered.price)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
