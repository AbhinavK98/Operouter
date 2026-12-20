import { useEffect, useMemo, useState } from 'react';
import type { CatalogModel, CatalogStats } from '../types/catalog';
import { formatTokensCompact } from '../lib/format';

interface UsageDashboardCardProps {
  models: CatalogModel[];
  stats: CatalogStats | null;
}

interface DailyModelPoint {
  date: string;
  values: Record<string, number>;
}

const SERIES_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#F97316'];

function stripProvider(name: string): string {
  const idx = name.indexOf(':');
  return idx !== -1 ? name.slice(idx + 1).trim() : name.trim();
}

function shortLabel(name: string): string {
  const s = stripProvider(name);
  return s.length > 18 ? `${s.slice(0, 17)}…` : s;
}

/**
 * Replicates OpenRouter's "Production / Last 14 days" stacked bar dashboard card
 * using live OpenRouter public model-activity endpoints for the top active models.
 */
export function UsageDashboardCard({ models, stats }: UsageDashboardCardProps) {
  const [dailyRows, setDailyRows] = useState<DailyModelPoint[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const topModels = useMemo(() => {
    const seen = new Set<string>();
    const list: CatalogModel[] = [];
    const sorted = [...models]
      .filter((m) => !m.id.startsWith('~') && (m.weeklyTokens ?? 0) > 0 && m.permaslug)
      .sort((a, b) => (b.weeklyTokens ?? 0) - (a.weeklyTokens ?? 0));
    for (const m of sorted) {
      const key = m.permaslug ?? m.id;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(m);
      if (list.length === 4) break;
    }
    return list;
  }, [models]);

  useEffect(() => {
    if (topModels.length === 0) return;
    let active = true;

    Promise.all(
      topModels.slice(0, 4).map(async (m) => {
        const slug = m.permaslug ?? m.id;
        try {
          const res = await fetch(
            `https://openrouter.ai/api/frontend/v1/public/stats/model-activity?permaslug=${encodeURIComponent(slug)}`,
            { headers: { Accept: 'application/json' }, cache: 'no-store' },
          );
          if (!res.ok) return { key: slug, rows: [] as Array<{ date: string; tokens: number }> };
          const json = (await res.json()) as {
            data?: { analytics?: Array<{ date?: string; total_prompt_tokens?: number | string; total_completion_tokens?: number | string }> };
          };
          const rows = (json.data?.analytics ?? [])
            .filter((r): r is { date: string; total_prompt_tokens?: number | string; total_completion_tokens?: number | string } => typeof r.date === 'string')
            .map((r) => ({
              date: r.date.slice(0, 10),
              tokens: Number(r.total_prompt_tokens ?? 0) + Number(r.total_completion_tokens ?? 0),
            }));
          return { key: slug, rows };
        } catch {
          return { key: slug, rows: [] as Array<{ date: string; tokens: number }> };
        }
      }),
    ).then((results) => {
      if (!active) return;
      const byDate = new Map<string, Record<string, number>>();
      for (const r of results) {
        for (const row of r.rows) {
          const cur = byDate.get(row.date) ?? {};
          cur[r.key] = (cur[r.key] ?? 0) + row.tokens;
          byDate.set(row.date, cur);
        }
      }
      const ordered = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-14)
        .map(([date, values]) => ({ date, values }));
      setDailyRows(ordered);
    });

    return () => {
      active = false;
    };
  }, [topModels.map((m) => m.permaslug ?? m.id).join('|')]);

  const series = useMemo(
    () =>
      topModels.map((m, idx) => ({
        key: m.permaslug ?? m.id,
        label: shortLabel(m.name),
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        weeklyTokens: m.weeklyTokens ?? 0,
      })),
    [topModels],
  );

  // Totals derived purely from live OpenRouter catalog analytics
  const totals = useMemo(() => {
    let weeklyTokens = 0;
    let weeklyRequests = 0;
    for (const m of models) {
      if (m.weeklyTokens) weeklyTokens += m.weeklyTokens;
      if (m.weeklyRequests) weeklyRequests += m.weeklyRequests;
    }
    return { weeklyTokens, weeklyRequests };
  }, [models]);

  const maxBarSum = useMemo(() => {
    const sums = dailyRows.map((d) =>
      series.reduce((sum, s) => sum + (hidden.has(s.key) ? 0 : d.values[s.key] ?? 0), 0),
    );
    return Math.max(1, ...sums);
  }, [dailyRows, series, hidden]);

  const zdrPct = stats && stats.totalModels > 0
    ? Math.round(((stats.zdrCount ?? 0) / stats.totalModels) * 100)
    : 0;
  const freePct = stats && stats.totalModels > 0
    ? Math.round((stats.freeModels / stats.totalModels) * 100)
    : 0;

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-white/10 dark:bg-[#0D111A] sm:p-5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">Live Catalog</span>
        <span className="text-zinc-500 dark:text-zinc-400">
          {dailyRows.length > 0 ? `Last ${dailyRows.length} days` : 'Weekly snapshot'}
        </span>
      </div>

      {/* 3 KPI Summary Tiles */}
      <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-4">
        <div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 sm:text-[11px]">Requests / wk</div>
          <div className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums text-zinc-900 dark:text-white sm:text-lg">
            {totals.weeklyRequests > 0 ? formatTokensCompact(totals.weeklyRequests) : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 sm:text-[11px]">Tokens / wk</div>
          <div className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums text-zinc-900 dark:text-white sm:text-lg">
            {totals.weeklyTokens > 0 ? formatTokensCompact(totals.weeklyTokens) : '—'}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 sm:text-[11px]">ZDR ready</div>
          <div className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums text-zinc-900 dark:text-white sm:text-lg">
            {stats?.zdrCount !== undefined ? stats.zdrCount.toLocaleString() : '—'}
          </div>
        </div>
      </div>

      {/* 14-Day Rounded Stacked Vertical Bar Chart */}
      <div className="mt-5">
        {dailyRows.length > 0 ? (
          <div className="flex h-24 items-end gap-1.5">
            {dailyRows.map((row) => {
              const visibleSegs = series.filter((s) => !hidden.has(s.key));
              const total = visibleSegs.reduce((sum, s) => sum + (row.values[s.key] ?? 0), 0);
              const barHeightPct = Math.max(8, (total / maxBarSum) * 100);
              return (
                <div
                  key={row.date}
                  title={`${row.date}: ${formatTokensCompact(total)} tokens`}
                  className="flex h-full flex-1 flex-col justify-end"
                >
                  <div
                    className="flex w-full flex-col-reverse overflow-hidden rounded-t-[3px] transition-all duration-300"
                    style={{ height: `${barHeightPct}%` }}
                  >
                    {visibleSegs.map((s) => {
                      const val = row.values[s.key] ?? 0;
                      if (val <= 0 || total <= 0) return null;
                      return (
                        <div
                          key={s.key}
                          style={{
                            height: `${(val / total) * 100}%`,
                            backgroundColor: s.color,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className="grid h-24 items-end gap-1.5"
            style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}
          >
            {Array.from({ length: 14 }).map((_, i) => (
              <div
                key={i}
                className="rounded-t-[3px] skeleton-shimmer"
                style={{ height: `${35 + ((i * 19) % 55)}%` }}
              />
            ))}
          </div>
        )}

        {/* Clickable Series Legend */}
        {series.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            {series.map((s) => {
              const off = hidden.has(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() =>
                    setHidden((prev) => {
                      const next = new Set(prev);
                      if (next.has(s.key)) next.delete(s.key);
                      else next.add(s.key);
                      return next;
                    })
                  }
                  className={`inline-flex items-center gap-1.5 transition-opacity hover:text-zinc-900 dark:hover:text-zinc-100 ${
                    off ? 'opacity-35' : ''
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Dual-Theme Progress Bar */}
      <div className="mt-5 border-t border-zinc-200 pt-4 dark:border-white/10">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-zinc-800 dark:text-zinc-200">
            ZDR endpoint coverage
          </span>
          <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            {stats ? `${stats.zdrCount ?? 0} / ${stats.totalModels} (${zdrPct}%)` : '—'}
          </span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-white/[0.08]">
          <div
            className="h-full rounded-full bg-[var(--brand)] transition-all duration-500"
            style={{ width: `${Math.max(4, zdrPct)}%` }}
          />
        </div>
        <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          {stats
            ? `${stats.freeModels} free models (${freePct}%) · ${stats.providerDirectoryCount ?? stats.uniqueProviderCount} providers synced live.`
            : 'Syncing live model catalog and zero-data-retention directory.'}
        </p>
      </div>
    </div>
  );
}
