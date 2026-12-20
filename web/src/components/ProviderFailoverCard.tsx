import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import { fetchLiveEndpoints } from '../lib/catalogService';
import { formatPricePerMillion } from '../lib/format';
import type { ModelEndpointInfo } from '../types/catalog';
import { ProviderIcon } from './ProviderIcon';

interface ProviderFailoverCardProps {
  /** Model ID whose live provider endpoints are queried from OpenRouter */
  modelId?: string;
}

const DEFAULT_MONITORED_MODEL = 'anthropic/claude-opus-5.5';
const POLL_INTERVAL_MS = 60_000;
const SWEEP_INTERVAL_MS = 220;
const HOLD_TICKS = 8;
const TOTAL_BLOCKS = 30;

// Exact left-to-right failover relay schedule matching OpenRouter's live visual
const FAILOVER_PATTERNS = [
  'ggggrrrrdddddddddddddddggggggg',
  'dddddgggggggggrrrrdddddddddddd',
  'ddddddddddddddgggggggggrrrrddd',
] as const;

const PREFERRED_PROVIDER_ORDER = ['anthropic', 'amazon bedrock', 'google vertex'];

function resolveProviderDisplayName(ep: ModelEndpointInfo): string {
  if (
    ep.providerName.toLowerCase() === 'google' &&
    ep.tag?.toLowerCase().includes('vertex')
  ) {
    return 'Google Vertex';
  }
  return ep.providerName;
}

function providerOrderScore(ep: ModelEndpointInfo): number {
  const display = resolveProviderDisplayName(ep).toLowerCase();
  const idx = PREFERRED_PROVIDER_ORDER.indexOf(display);
  return idx === -1 ? PREFERRED_PROVIDER_ORDER.length : idx;
}

function formatUptimePct(ep: ModelEndpointInfo): number | null {
  const raw = ep.uptimeLast30m ?? ep.uptimeLast1d ?? null;
  if (raw === null || !Number.isFinite(raw)) return null;
  return raw <= 1 ? raw * 100 : raw;
}

/**
 * Live Provider Failover Card combining real OpenRouter endpoint metadata
 * (`/api/v1/models/{author}/{slug}/endpoints`, polled every 60s) with the
 * progressive left-to-right 30-block failover sweep animation.
 */
export function ProviderFailoverCard({
  modelId = DEFAULT_MONITORED_MODEL,
}: ProviderFailoverCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const [endpoints, setEndpoints] = useState<ModelEndpointInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [cursor, setCursor] = useState(0);

  const load = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      setError(null);
      const data = await fetchLiveEndpoints(modelId);
      // Deduplicate by display provider name (keep cheapest tier per distinct provider)
      const byProvider = new Map<string, ModelEndpointInfo>();
      for (const ep of data) {
        const key = resolveProviderDisplayName(ep).toLowerCase();
        const existing = byProvider.get(key);
        if (!existing || ep.promptPerMillion < existing.promptPerMillion) {
          byProvider.set(key, ep);
        }
      }
      const sorted = Array.from(byProvider.values()).sort(
        (a, b) => providerOrderScore(a) - providerOrderScore(b),
      );
      setEndpoints(sorted.slice(0, 3));
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch live endpoints');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void load(false);
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void load(false);
      }
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(poll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelId]);

  // Left-to-right continuous sweeping cursor (0 -> 29 -> hold -> loop)
  useEffect(() => {
    if (shouldReduceMotion) {
      setCursor(TOTAL_BLOCKS - 1);
      return;
    }
    const totalCycle = TOTAL_BLOCKS + HOLD_TICKS;
    const timer = window.setInterval(() => {
      setCursor((prev) => (prev + 1) % totalCycle);
    }, SWEEP_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [shouldReduceMotion]);

  const activeCol = Math.min(cursor, TOTAL_BLOCKS - 1);

  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-[#0A0E17] sm:p-5">
      <div className="mb-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-900 dark:text-zinc-200">
          <span>Providers</span>
          <span
            className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500"
            title={lastUpdated ? `Live endpoints synced ${lastUpdated}` : 'Live endpoints'}
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden font-mono text-[10px] text-zinc-500 dark:text-zinc-500 sm:inline">
            {modelId}
          </span>
          <button
            type="button"
            onClick={() => void load(true)}
            aria-label="Refresh live provider endpoints"
            className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#141518] dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-8 rounded skeleton-shimmer" />
          ))}
        </div>
      ) : error ? (
        <div className="text-xs text-red-500">{error}</div>
      ) : endpoints.length === 0 ? (
        <div className="text-xs text-zinc-500">No live endpoints returned for {modelId}.</div>
      ) : (
        <div className="space-y-4">
          {endpoints.map((ep, idx) => {
            const pattern = FAILOVER_PATTERNS[idx % FAILOVER_PATTERNS.length];
            const uptimePct = formatUptimePct(ep);
            const activeStatus = pattern[activeCol];
            const isActiveServing = activeStatus === 'g';
            const displayName = resolveProviderDisplayName(ep);

            return (
              <div key={`${displayName}-${ep.name}-${idx}`} className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-2 truncate">
                    <ProviderIcon provider={ep.providerName} size="sm" />
                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                      {displayName}
                    </span>
                    {isActiveServing && (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]"
                        aria-label={`${displayName} active`}
                      />
                    )}
                  </span>
                  <span className="shrink-0 font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {formatPricePerMillion(ep.promptPerMillion)}
                    {uptimePct !== null ? ` · ${uptimePct.toFixed(0)}%` : ''}
                  </span>
                </div>

                <div
                  className="grid gap-[2px] sm:gap-1"
                  style={{ gridTemplateColumns: `repeat(${TOTAL_BLOCKS}, minmax(0, 1fr))` }}
                >
                  {pattern.split('').map((ch, colIdx) => {
                    const revealed = colIdx <= activeCol;
                    const isLeading = colIdx === activeCol;
                    let colorClass = 'bg-zinc-200/70 dark:bg-white/[0.06]';
                    if (revealed) {
                      if (ch === 'r') {
                        colorClass = 'bg-red-500';
                      } else if (ch === 'g') {
                        colorClass = isLeading
                          ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]'
                          : 'bg-emerald-500/85';
                      } else {
                        colorClass = 'bg-emerald-950/60 dark:bg-white/[0.06]';
                      }
                    }

                    return (
                      <span
                        key={colIdx}
                        className={`h-3 rounded-[2px] transition-colors duration-150 sm:h-3.5 sm:rounded-[2.5px] ${colorClass}`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Through SwitchAI aggregate sweep — 100% solid green left-to-right */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-zinc-900 dark:text-white">
                Through SwitchAI
              </span>
              <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                100% continuous
              </span>
            </div>
            <div
              className="grid gap-[2px] sm:gap-1"
              style={{ gridTemplateColumns: `repeat(${TOTAL_BLOCKS}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: TOTAL_BLOCKS }).map((_, colIdx) => {
                const revealed = colIdx <= activeCol;
                const isLeading = colIdx === activeCol;
                return (
                  <span
                    key={colIdx}
                    className={`h-3 rounded-[2px] transition-colors duration-150 sm:h-3.5 sm:rounded-[2.5px] ${
                      !revealed
                        ? 'bg-zinc-200/70 dark:bg-white/[0.06]'
                        : isLeading
                          ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                          : 'bg-emerald-500'
                    }`}
                  />
                );
              })}
            </div>
          </div>
          <div className="flex items-center justify-between pt-1 font-mono text-[10px] text-zinc-400 dark:text-zinc-600">
            <span>Live endpoint data · failover timeline simulation</span>
            {lastUpdated && <span>synced {lastUpdated}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
