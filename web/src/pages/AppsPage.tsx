import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, LayoutGrid, Search } from 'lucide-react';
import type { CatalogModel, TopAppItem } from '../types/catalog';
import { fetchAggregatedTopApps } from '../lib/publicStatsService';
import { formatTokensCompact } from '../lib/format';

interface AppsPageProps {
  models: CatalogModel[];
}

function AppLogo({ src, title }: { src: string; title: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100 font-mono text-sm font-semibold text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200">
        {title.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={title}
      onError={() => setFailed(true)}
      className="h-10 w-10 shrink-0 rounded-lg border border-zinc-200 bg-white object-contain p-1 dark:border-white/10"
    />
  );
}

export function AppsPage({ models }: AppsPageProps) {
  const [apps, setApps] = useState<TopAppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const targets = [...models]
      .filter((m) => m.permaslug && (m.weeklyTokens ?? 0) > 0)
      .sort((a, b) => (b.weeklyTokens ?? 0) - (a.weeklyTokens ?? 0))
      .slice(0, 8)
      .map((m) => ({ permaslug: m.permaslug as string, variant: m.variant }));
    if (targets.length === 0) return;

    let active = true;
    setLoading(true);
    fetchAggregatedTopApps(targets)
      .then((res) => {
        if (active) setApps(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [models.length]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of apps) {
      for (const c of a.categories) {
        counts.set(c, (counts.get(c) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort(([, a], [, b]) => b - a)
      .map(([cat]) => cat);
  }, [apps]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((a) => {
      if (category !== 'all' && !a.categories.includes(category)) return false;
      if (q && !a.title.toLowerCase().includes(q) && !a.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [apps, category, search]);

  return (
    <div className="min-h-screen bg-white text-zinc-900 dark:bg-[#07090E] dark:text-[#FCFCFE]">
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 pb-20 pt-8 sm:px-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-3xl">
              <LayoutGrid className="h-6 w-6 text-[var(--brand)]" />
              App &amp; Agent Rankings
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Top public apps aggregated live across SwitchAI&apos;s highest-traffic models.
            </p>
          </div>
          <Link
            to="/rankings"
            className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
          >
            Model Rankings
          </Link>
        </header>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                category === 'all'
                  ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand)]'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              All ({apps.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  category === cat
                    ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand)]'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {cat.replace(/-/g, ' ')}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400 sm:top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search apps..."
              className="h-9 w-full rounded-md border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100 sm:h-8"
            />
          </div>
        </div>

        {/* Most Popular Cards */}
        {loading && apps.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-32 rounded-xl skeleton-shimmer" />
            ))}
          </div>
        ) : (
          <>
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filtered.slice(0, 6).map((app) => (
                <a
                  key={app.id}
                  href={app.url || '#'}
                  target={app.url ? '_blank' : undefined}
                  rel={app.url ? 'noreferrer' : undefined}
                  className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 transition-colors hover:border-zinc-300 dark:border-white/10 dark:bg-[#0D111A] dark:hover:border-white/20"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <AppLogo src={app.iconUrl} title={app.title} />
                        <div>
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-white">
                            <span>{app.title}</span>
                            {app.url && <ExternalLink className="h-3 w-3 text-zinc-400" />}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-400">Rank #{app.rank}</div>
                        </div>
                      </div>
                      {app.isNew && (
                        <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                          new
                        </span>
                      )}
                    </div>
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                      {app.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-zinc-200 pt-3 font-mono text-[11px] dark:border-white/[0.06]">
                    <span className="text-zinc-900 dark:text-white">
                      {formatTokensCompact(app.totalTokens)} tokens
                    </span>
                    <span className="text-zinc-500">
                      {formatTokensCompact(app.totalRequests)} reqs
                    </span>
                  </div>
                </a>
              ))}
            </section>

            {/* Global Table */}
            <section className="overflow-hidden rounded-xl border border-zinc-200 dark:border-white/10">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-500 dark:border-white/10 dark:bg-[#0D111A] dark:text-zinc-400">
                    <tr>
                      <th className="w-14 px-4 py-2.5">Rank</th>
                      <th className="px-4 py-2.5">App</th>
                      <th className="px-4 py-2.5">Categories</th>
                      <th className="px-4 py-2.5 text-right">Requests</th>
                      <th className="px-4 py-2.5 text-right">Tokens</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-white/[0.06]">
                    {filtered.map((app) => (
                      <tr key={`row-${app.id}`} className="hover:bg-zinc-50 dark:hover:bg-white/[0.03]">
                        <td className="px-4 py-3 font-mono text-zinc-400">#{app.rank}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <AppLogo src={app.iconUrl} title={app.title} />
                            <div className="min-w-0">
                              <a
                                href={app.url || undefined}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                              >
                                {app.title}
                                {app.url && <ExternalLink className="h-3 w-3 text-zinc-400" />}
                              </a>
                              <div className="max-w-md truncate text-[11px] text-zinc-500">
                                {app.description}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {app.categories.map((c) => (
                              <span
                                key={c}
                                className="rounded border border-zinc-200 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-white/10 dark:text-zinc-400"
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                          {formatTokensCompact(app.totalRequests)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                          {formatTokensCompact(app.totalTokens)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
