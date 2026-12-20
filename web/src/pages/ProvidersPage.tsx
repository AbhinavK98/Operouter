import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, List, Search, Server, Table2 } from 'lucide-react';
import type { CatalogModel, LiveProviderInfo } from '../types/catalog';
import { formatTokensCompact } from '../lib/format';
import { ProviderIcon } from '../components/ProviderIcon';

interface ProvidersPageProps {
  providers: LiveProviderInfo[];
  models: CatalogModel[];
  loading: boolean;
}

export function ProvidersPage({ providers, models, loading }: ProvidersPageProps) {
  const [search, setSearch] = useState('');
  const [hasStatusOnly, setHasStatusOnly] = useState(false);
  const [hasHqOnly, setHasHqOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'list'>('table');

  // Enrich each provider directory entry with matching author stats from the catalog
  const enriched = useMemo(() => {
    const statsBySlug = new Map<
      string,
      { modelCount: number; freeCount: number; zdrCount: number; weeklyTokens: number }
    >();
    for (const m of models) {
      const k = m.provider.toLowerCase();
      const cur = statsBySlug.get(k) ?? {
        modelCount: 0,
        freeCount: 0,
        zdrCount: 0,
        weeklyTokens: 0,
      };
      cur.modelCount += 1;
      if (m.pricing.isFree) cur.freeCount += 1;
      if (m.zdr) cur.zdrCount += 1;
      cur.weeklyTokens += m.weeklyTokens ?? 0;
      statsBySlug.set(k, cur);
    }

    return providers.map((p) => {
      const slugKey = p.slug.toLowerCase();
      const nameKey = p.name.toLowerCase();
      const stat =
        statsBySlug.get(slugKey) ??
        statsBySlug.get(nameKey) ??
        statsBySlug.get(slugKey.replace(/-/g, '')) ??
        null;
      return { ...p, stat };
    });
  }, [providers, models]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched
      .filter((p) => {
        if (hasStatusOnly && !p.statusPageUrl) return false;
        if (hasHqOnly && !p.headquarters) return false;
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !p.slug.toLowerCase().includes(q) &&
          !(p.headquarters ?? '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [enriched, search, hasStatusOnly, hasHqOnly]);

  return (
    <div className="min-h-screen bg-white text-zinc-900 dark:bg-[#07090E] dark:text-[#FCFCFE]">
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 pb-20 pt-8 sm:px-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-3xl">
              <Server className="h-6 w-6 text-[var(--brand)]" />
              Providers Directory
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {providers.length} inference providers synced live via SwitchAI from the{' '}
              <code className="font-mono text-xs">/api/v1/providers</code> directory.
            </p>
          </div>
          <Link
            to="/models"
            className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
          >
            Browse Models
          </Link>
        </header>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400 sm:top-2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search providers..."
                className="h-9 w-full rounded-md border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100 sm:h-8"
              />
            </div>

            <button
              type="button"
              onClick={() => setHasStatusOnly((v) => !v)}
              className={`h-8 rounded-md border px-3 text-xs font-medium transition-colors ${
                hasStatusOnly
                  ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand)]'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400'
              }`}
            >
              Has status page
            </button>

            <button
              type="button"
              onClick={() => setHasHqOnly((v) => !v)}
              className={`h-8 rounded-md border px-3 text-xs font-medium transition-colors ${
                hasHqOnly
                  ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand)]'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400'
              }`}
            >
              HQ listed
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-zinc-500">
              {filtered.length} of {providers.length} providers
            </span>
            <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-white/10 dark:bg-[#111622]">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs ${
                  viewMode === 'list'
                    ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                    : 'text-zinc-500'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs ${
                  viewMode === 'table'
                    ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                    : 'text-zinc-500'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Table
              </button>
            </div>
          </div>
        </div>

        {loading && providers.length === 0 ? (
          <div className="h-72 rounded-xl skeleton-shimmer" />
        ) : viewMode === 'table' ? (
          <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-white/10">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-500 dark:border-white/10 dark:bg-[#0D111A] dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-2.5">Provider</th>
                    <th className="px-4 py-2.5">Slug</th>
                    <th className="px-4 py-2.5">Headquarters</th>
                    <th className="px-4 py-2.5">Datacenters</th>
                    <th className="px-4 py-2.5 text-right">Models</th>
                    <th className="px-4 py-2.5 text-right">Weekly tokens</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-white/[0.06]">
                  {filtered.map((p) => (
                    <tr key={p.slug} className="hover:bg-zinc-50 dark:hover:bg-white/[0.03]">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ProviderIcon provider={p.slug} size="sm" />
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {p.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-500">{p.slug}</td>
                      <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300">
                        {p.headquarters ?? '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {p.datacenters.length > 0 ? (
                            p.datacenters.slice(0, 4).map((dc) => (
                              <span
                                key={dc}
                                className="rounded border border-zinc-200 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-white/10 dark:text-zinc-400"
                              >
                                {dc}
                              </span>
                            ))
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                          {p.datacenters.length > 4 && (
                            <span className="text-[10px] text-zinc-400">
                              +{p.datacenters.length - 4}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {p.stat ? (
                          <Link
                            to={`/models?provider=${encodeURIComponent(p.slug)}`}
                            className="hover:underline"
                          >
                            {p.stat.modelCount}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {p.stat && p.stat.weeklyTokens > 0
                          ? formatTokensCompact(p.stat.weeklyTokens)
                          : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {p.statusPageUrl ? (
                          <a
                            href={p.statusPageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                          >
                            Status <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => (
              <div
                key={p.slug}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 dark:border-white/10 dark:bg-[#0D111A]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <ProviderIcon provider={p.slug} size="md" />
                    <div>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {p.name}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {p.headquarters ?? p.slug}
                      </div>
                    </div>
                  </div>
                  {p.statusPageUrl && (
                    <a
                      href={p.statusPageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-600 hover:opacity-80 dark:text-emerald-400"
                      title="Open status page"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 font-mono text-[11px] text-zinc-500 dark:border-white/[0.06]">
                  <span>{p.datacenters.length} region(s)</span>
                  <span>{p.stat ? `${p.stat.modelCount} catalog models` : 'Endpoint host'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
