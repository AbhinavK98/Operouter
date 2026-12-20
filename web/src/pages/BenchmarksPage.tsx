import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Award, Search } from 'lucide-react';
import type { CatalogModel } from '../types/catalog';
import { formatPricePerMillion } from '../lib/format';
import { ProviderIcon } from '../components/ProviderIcon';
import { BenchmarkScatterChart } from '../components/rankings/BenchmarkScatterChart';

interface BenchmarksPageProps {
  models: CatalogModel[];
  loading: boolean;
}

const AA_COLUMNS = [
  { key: 'intelligence_index', label: 'Intelligence' },
  { key: 'coding_index', label: 'Coding' },
  { key: 'coding_agent_index', label: 'Coding Agent' },
  { key: 'agentic_index', label: 'Agentic' },
  { key: 'engineering_index', label: 'Engineering' },
  { key: 'finance_and_accounting_index', label: 'Finance' },
  { key: 'legal_index', label: 'Legal' },
  { key: 'strategy_and_ops_index', label: 'Strategy' },
] as const;

function stripProvider(name: string): string {
  const idx = name.indexOf(':');
  return idx !== -1 ? name.slice(idx + 1).trim() : name.trim();
}

export function BenchmarksPage({ models, loading }: BenchmarksPageProps) {
  const [selectedMetric, setSelectedMetric] = useState<string>('intelligence_index');
  const [sortCol, setSortCol] = useState<string>('intelligence_index');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showPareto, setShowPareto] = useState(true);
  const [search, setSearch] = useState('');

  const benchmarkModels = useMemo(
    () =>
      models.filter((m) => {
        if (!m.benchmarks) return false;
        const hasAa = m.benchmarks.aa && Object.values(m.benchmarks.aa).some((v) => typeof v === 'number');
        const hasDa =
          m.benchmarks.da &&
          (typeof m.benchmarks.da.defaultElo === 'number' ||
            Object.keys(m.benchmarks.da.eloByCategory ?? {}).length > 0);
        return hasAa || hasDa;
      }),
    [models],
  );

  const arenaCount = useMemo(
    () =>
      benchmarkModels.filter(
        (m) =>
          typeof m.benchmarks?.da?.defaultElo === 'number' ||
          Object.keys(m.benchmarks?.da?.eloByCategory ?? {}).length > 0,
      ).length,
    [benchmarkModels],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return benchmarkModels
      .filter((m) => !q || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q))
      .sort((a, b) => {
        const mul = sortDir === 'asc' ? 1 : -1;
        if (sortCol === 'price') {
          return mul * (a.pricing.promptPerMillion - b.pricing.promptPerMillion);
        }
        if (sortCol === 'elo') {
          const ae = a.benchmarks?.da?.defaultElo ?? -1;
          const be = b.benchmarks?.da?.defaultElo ?? -1;
          return mul * (ae - be);
        }
        const av = a.benchmarks?.aa?.[sortCol] ?? -1;
        const bv = b.benchmarks?.aa?.[sortCol] ?? -1;
        return mul * (av - bv);
      });
  }, [benchmarkModels, search, sortCol, sortDir]);

  const toggleSort = (col: string) => {
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortCol(col);
      setSortDir(col === 'price' ? 'asc' : 'desc');
    }
  };

  const activeMetricLabel =
    AA_COLUMNS.find((c) => c.key === selectedMetric)?.label ?? 'Intelligence';

  return (
    <div className="min-h-screen bg-white text-zinc-900 dark:bg-[#07090E] dark:text-[#FCFCFE]">
      <div className="mx-auto max-w-[1280px] space-y-8 px-4 pb-20 pt-8 sm:px-6">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-3xl">
                <Award className="h-6 w-6 text-[var(--brand)]" />
                AI Model Benchmarks
              </h1>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Live evaluation scores from Artificial Analysis &amp; Design Arena indexed in the live SwitchAI catalog.
              </p>
            </div>
            <Link
              to="/rankings"
              className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
            >
              Back to Rankings
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3 dark:border-white/10 dark:bg-[#0D111A]">
              <div className="text-[11px] text-zinc-500">Benchmarked models</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-zinc-900 dark:text-white">
                {benchmarkModels.length}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3 dark:border-white/10 dark:bg-[#0D111A]">
              <div className="text-[11px] text-zinc-500">Evaluation indices</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-zinc-900 dark:text-white">
                {AA_COLUMNS.length}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3 dark:border-white/10 dark:bg-[#0D111A]">
              <div className="text-[11px] text-zinc-500">Arena Elo models</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-zinc-900 dark:text-white">
                {arenaCount}
              </div>
            </div>
          </div>
        </header>

        {/* Index Pills + Scatter Plot */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {AA_COLUMNS.map((col) => {
                const active = selectedMetric === col.key;
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => {
                      setSelectedMetric(col.key);
                      setSortCol(col.key);
                      setSortDir('desc');
                    }}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand)]'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    {col.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={showPareto}
              onClick={() => setShowPareto((v) => !v)}
              className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300"
            >
              <span
                className={`h-4 w-7 rounded-full p-0.5 transition-colors ${
                  showPareto ? 'bg-[var(--brand)]' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <span
                  className={`block h-3 w-3 rounded-full bg-white transition-transform dark:bg-[#07090E] ${
                    showPareto ? 'translate-x-3' : 'translate-x-0'
                  }`}
                />
              </span>
              <span>Show Pareto</span>
            </button>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-5 dark:border-white/10 dark:bg-[#0D111A]">
            {loading && benchmarkModels.length === 0 ? (
              <div className="h-72 rounded skeleton-shimmer" />
            ) : (
              <BenchmarkScatterChart
                models={models}
                metricKey={selectedMetric}
                metricLabel={`${activeMetricLabel} Index`}
                showPareto={showPareto}
                height={320}
              />
            )}
          </div>
        </section>

        {/* Full Matrix Table */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
              Score Matrix ({rows.length})
            </h2>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter models..."
                className="h-9 w-full rounded-md border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100 sm:h-8"
              />
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-white/10">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-500 dark:border-white/10 dark:bg-[#0D111A] dark:text-zinc-400">
                  <tr>
                    <th className="px-3.5 py-2.5">Model</th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('price')}
                        className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white"
                      >
                        Price /M
                        {sortCol === 'price' && (sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </button>
                    </th>
                    {AA_COLUMNS.map((col) => (
                      <th key={col.key} className="whitespace-nowrap px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white"
                        >
                          {col.label}
                          {sortCol === col.key && (sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                        </button>
                      </th>
                    ))}
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('elo')}
                        className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white"
                      >
                        Arena Elo
                        {sortCol === 'elo' && (sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-white/[0.06]">
                  {rows.slice(0, 80).map((m) => (
                    <tr
                      key={m.id}
                      className="transition-colors hover:bg-zinc-50 dark:hover:bg-white/[0.03]"
                    >
                      <td className="px-3.5 py-2.5">
                        <Link to={`/models/${m.id}`} className="flex items-center gap-2.5 hover:underline">
                          <ProviderIcon provider={m.provider} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                              {stripProvider(m.name)}
                            </div>
                            <div className="font-mono text-[10px] text-zinc-500">{m.provider}</div>
                          </div>
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                        {m.pricing.isFree ? 'Free' : formatPricePerMillion(m.pricing.promptPerMillion).replace('/M', '')}
                      </td>
                      {AA_COLUMNS.map((col) => {
                        const v = m.benchmarks?.aa?.[col.key];
                        return (
                          <td
                            key={col.key}
                            className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                              sortCol === col.key && typeof v === 'number'
                                ? 'font-semibold text-[var(--brand)]'
                                : 'text-zinc-700 dark:text-zinc-300'
                            }`}
                          >
                            {typeof v === 'number' ? v : '—'}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                        {typeof m.benchmarks?.da?.defaultElo === 'number'
                          ? Math.round(m.benchmarks.da.defaultElo)
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
