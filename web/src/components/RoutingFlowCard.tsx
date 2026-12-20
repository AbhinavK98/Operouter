import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import type { CatalogModel } from '../types/catalog';
import { formatPricePerMillion } from '../lib/format';

interface RoutingTarget {
  id: string;
  modelId: string;
  shortName: string;
  glyph: 'lambda' | 'slash' | 'spark' | 'wave';
  accent: string;
  weightPct: number;
  pricePerMillion: number;
  y: number;
  travelSec: number;
  dotCount: number;
}

interface RoutingFlowCardProps {
  models: CatalogModel[];
}

const SLOTS = [
  { provider: 'anthropic', prefer: /claude-opus-5\.5$|claude-opus/i, weightPct: 5, glyph: 'lambda' as const, accent: 'currentColor', y: 36, travelSec: 1.55, dotCount: 1 },
  { provider: 'x-ai', prefer: /grok-4\.7$|grok-/i, weightPct: 10, glyph: 'slash' as const, accent: 'currentColor', y: 90, travelSec: 1.3, dotCount: 1 },
  { provider: 'google', prefer: /gemini-3\.8-flash$|gemini-.*flash$/i, weightPct: 25, glyph: 'spark' as const, accent: '#60A5FA', y: 144, travelSec: 1.05, dotCount: 2 },
  { provider: 'deepseek', prefer: /deepseek-v4\.1-flash$|deepseek-.*flash/i, weightPct: 60, glyph: 'wave' as const, accent: '#38BDF8', y: 198, travelSec: 0.82, dotCount: 3 },
];

const EXCLUDED_MODEL_RE = /(tts|stt|whisper|audio|decision|embed|rerank|image|banana|video|omni|realtime)/i;



function stripProviderPrefix(name: string): string {
  const idx = name.indexOf(':');
  const cleaned = idx !== -1 ? name.slice(idx + 1).trim() : name.trim();
  return cleaned.length > 21 ? `${cleaned.slice(0, 20)}…` : cleaned;
}

function pickCanonicalModel(models: CatalogModel[], provider: string, prefer: RegExp): CatalogModel | null {
  const pool = models.filter(
    (m) =>
      m.provider === provider &&
      !m.id.startsWith('~') &&
      !m.id.includes(':') && // exclude :free, :batch, :tee, :extended variants
      !m.pricing.isFree &&
      m.pricing.promptPerMillion > 0 &&
      m.architecture.outputModalities.includes('text') &&
      !EXCLUDED_MODEL_RE.test(m.id),
  );
  if (pool.length === 0) return null;

  // Prefer exact/canonical regex match, newest first
  const preferred = pool
    .filter((m) => prefer.test(m.id))
    .sort((a, b) => (b.id.length === a.id.length ? b.created - a.created : b.created - a.created));

  if (preferred[0]) return preferred[0];
  return [...pool].sort((a, b) => b.created - a.created)[0];
}

function SmallGlyph({ glyph, color }: { glyph: RoutingTarget['glyph']; color: string }) {
  const p = { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (glyph) {
    case 'lambda':
      return <svg {...p}><path d="M5 19L11 5l6 14M8.5 14h5" /></svg>;
    case 'slash':
      return <svg {...p}><path d="M5 19L19 5M14 5l5 5M5 14l5 5" /></svg>;
    case 'spark':
      return <svg {...p}><path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" fill={color} fillOpacity="0.3" /></svg>;
    case 'wave':
      return <svg {...p}><path d="M3 13c2.5-5 5-5 7.5 0s5 5 7.5 0 3-3 3-3" /></svg>;
  }
}

export function RoutingFlowCard({ models }: RoutingFlowCardProps) {
  const shouldReduceMotion = useReducedMotion();

  const targets = useMemo<RoutingTarget[]>(() => {
    const out: RoutingTarget[] = [];
    for (const slot of SLOTS) {
      const m = pickCanonicalModel(models, slot.provider, slot.prefer);
      if (!m) continue;
      out.push({
        id: m.sanitizedId,
        modelId: m.id,
        shortName: stripProviderPrefix(m.name),
        glyph: slot.glyph,
        accent: slot.accent,
        weightPct: slot.weightPct,
        pricePerMillion: m.pricing.promptPerMillion,
        y: slot.y,
        travelSec: slot.travelSec,
        dotCount: slot.dotCount,
      });
    }
    return out;
  }, [models]);

  // Exact live weighted blend cost vs. routing 100% to the most expensive model
  const liveSavings = useMemo(() => {
    if (targets.length < 2) return null;
    const flagshipPrice = Math.max(...targets.map((t) => t.pricePerMillion));
    const totalWeight = targets.reduce((sum, t) => sum + t.weightPct, 0);
    const blendedPrice =
      targets.reduce((sum, t) => sum + t.pricePerMillion * t.weightPct, 0) / totalWeight;
    const savedPerMillion = flagshipPrice - blendedPrice;
    const savedPct = flagshipPrice > 0 ? (savedPerMillion / flagshipPrice) * 100 : 0;
    return {
      blended: blendedPrice,
      flagship: flagshipPrice,
      savedPerMillion,
      savedPct,
    };
  }, [targets]);

  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-[#0D0E12] sm:p-5">
      <div className="mb-3 flex items-center justify-between font-mono text-xs text-zinc-500 dark:text-zinc-400">
        <span>
          model: <span className="text-zinc-800 dark:text-zinc-200">&quot;openrouter/auto&quot;</span>
        </span>
        <span className="text-[11px] font-medium text-[var(--brand)]">Live API pricing</span>
      </div>

      {targets.length === 0 ? (
        <div className="flex h-[232px] items-center justify-center font-mono text-xs text-zinc-500">
          Fetching live models for SwitchAI...
        </div>
      ) : (
        <div className="relative grid grid-cols-12 items-center gap-2">
          {/* Left + Center Fast Animated Bezier Routing SVG */}
          <svg
            className="col-span-5 h-[220px] w-full sm:col-span-6 sm:h-[232px]"
            viewBox="0 0 280 232"
            fill="none"
            aria-hidden="true"
          >
            {/* Fast incoming track with 2 staggered pulses */}
            <path
              id="route-fast-in"
              d="M 6 116 L 86 116"
              stroke="currentColor"
              className="text-zinc-300 dark:text-white/15"
              strokeWidth="1.2"
            />
            {!shouldReduceMotion &&
              [0, 0.42].map((begin) => (
                <circle key={begin} r="2.6" fill="var(--brand)">
                  <animateMotion dur="0.82s" begin={`${begin}s`} repeatCount="indefinite">
                    <mpath href="#route-fast-in" />
                  </animateMotion>
                </circle>
              ))}

            {/* Fast fan-out hairline curves with weight-proportional dot frequency */}
            {targets.map((t) => {
              const pathId = `route-fast-${t.id}`;
              const d = `M 122 116 C 185 116, 208 ${t.y}, 276 ${t.y}`;
              return (
                <g key={t.id}>
                  <path
                    id={pathId}
                    d={d}
                    stroke="currentColor"
                    className="text-zinc-300 dark:text-white/15"
                    strokeWidth="1.1"
                  />
                  {!shouldReduceMotion &&
                    Array.from({ length: t.dotCount }).map((_, idx) => (
                      <circle key={idx} r="2.5" fill="var(--brand)">
                        <animateMotion
                          dur={`${t.travelSec}s`}
                          begin={`${(idx * t.travelSec) / t.dotCount}s`}
                          repeatCount="indefinite"
                        >
                          <mpath href={`#${pathId}`} />
                        </animateMotion>
                      </circle>
                    ))}
                </g>
              );
            })}

            {/* Central circular SwitchAI router hub */}
            <circle
              cx="104"
              cy="116"
              r="18"
              className="fill-white stroke-cyan-500/40 dark:fill-[#111622] dark:stroke-cyan-400/40"
              strokeWidth="1.5"
            />
            <path
              d="M97 112.5h14l-4-4M111 119.5H97l4 4"
              stroke="var(--brand)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {/* Right: Sleek pill-shaped clickable real live models matching openrouter.ai */}
          <div className="col-span-7 flex h-[220px] flex-col justify-between py-2 sm:col-span-6 sm:h-[232px]">
            {targets.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-1.5 sm:gap-2.5">
                <Link
                  to={`/models/${t.modelId}`}
                  className="group flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1.5 transition-colors hover:border-[var(--brand-border)] hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.06] sm:gap-2 sm:px-3"
                >
                  <SmallGlyph glyph={t.glyph} color={t.accent} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-medium text-zinc-900 group-hover:underline dark:text-zinc-100 sm:text-xs">
                      {t.shortName}
                    </div>
                  </div>
                  <span className="hidden shrink-0 font-mono text-[10px] tabular-nums text-zinc-400 sm:inline">
                    {formatPricePerMillion(t.pricePerMillion)}
                  </span>
                </Link>
                <span className="w-8 shrink-0 text-right font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400 sm:w-9 sm:text-xs">
                  {t.weightPct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Real live computed savings vs 100% flagship */}
      <div className="mt-2 flex items-center justify-between border-t border-zinc-200 pt-3 text-xs dark:border-white/10">
        <span className="text-zinc-500 dark:text-zinc-400">
          Live savings ({liveSavings ? `${formatPricePerMillion(liveSavings.blended)} blended` : '—'})
        </span>
        <span className="font-mono text-sm font-semibold tabular-nums text-[var(--brand)]">
          {liveSavings
            ? `-${liveSavings.savedPct.toFixed(1)}% ($${liveSavings.savedPerMillion.toFixed(2)}/M)`
            : '—'}
        </span>
      </div>
    </div>
  );
}
