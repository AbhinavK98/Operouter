import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search,
  List,
  Table2,
  SlidersHorizontal,
  FileJson,
  FileSpreadsheet,
  Star,
} from 'lucide-react';
import type { CatalogModel, CatalogStats, FilterState, SortOption } from '../types/catalog';
import { FilterSidebar } from '../components/FilterSidebar';
import { ModelCard } from '../components/ModelCard';
import { ModelTable } from '../components/ModelTable';
import { CatalogSkeleton } from '../components/SkeletonLoader';
import {
  downloadModelsAsCsv,
  downloadModelsAsJson,
  formatRelativeTime,
} from '../lib/format';

interface CatalogPageProps {
  models: CatalogModel[];
  stats: CatalogStats | null;
  loading: boolean;
  error: string | null;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  compareIds: string[];
  onToggleCompare: (id: string) => void;
}

const DEFAULT_FILTERS: FilterState = {
  search: '',
  freeOnly: false,
  zdrOnly: false,
  favoritesOnly: false,
  inputModalities: [],
  outputModalities: [],
  providers: [],
  minContext: 0,
  maxPricePerMillion: 30,
  parameters: [],
};

const MODALITY_TABS = [
  'all',
  'text',
  'image',
  'video',
  'speech',
  'transcription',
  'embeddings',
  'rerank',
  'decisions',
  'audio',
] as const;

export function CatalogPage({
  models,
  stats,
  loading,
  error,
  favorites,
  onToggleFavorite,
  compareIds,
  onToggleCompare,
}: CatalogPageProps) {
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState<FilterState>(() => {
    const providerParam = searchParams.get('provider');
    const freeParam = searchParams.get('free') === 'true';
    const zdrParam = searchParams.get('zdr') === 'true';
    const qParam = searchParams.get('q') ?? '';
    return {
      ...DEFAULT_FILTERS,
      search: qParam,
      freeOnly: freeParam,
      zdrOnly: zdrParam,
      providers: providerParam ? [providerParam] : [],
    };
  });

  useEffect(() => {
    const providerParam = searchParams.get('provider');
    const freeParam = searchParams.get('free') === 'true';
    const zdrParam = searchParams.get('zdr') === 'true';
    const qParam = searchParams.get('q');
    const modParam = searchParams.get('modality');
    if (modParam && (MODALITY_TABS as readonly string[]).includes(modParam)) {
      setModalityTab(modParam as (typeof MODALITY_TABS)[number]);
    }
    if (providerParam || freeParam || zdrParam || qParam) {
      setFilters((prev) => ({
        ...prev,
        ...(qParam !== null ? { search: qParam } : {}),
        ...(freeParam ? { freeOnly: true } : {}),
        ...(zdrParam ? { zdrOnly: true } : {}),
        ...(providerParam ? { providers: [providerParam] } : {}),
      }));
    }
  }, [searchParams]);
  const [modalityTab, setModalityTab] = useState<(typeof MODALITY_TABS)[number]>(() => {
    const param = searchParams.get('modality');
    if (param && (MODALITY_TABS as readonly string[]).includes(param)) {
      return param as (typeof MODALITY_TABS)[number];
    }
    return 'all';
  });
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [viewMode, setViewMode] = useState<'list' | 'table'>('list');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const availableProviders = useMemo(() => {
    return Array.from(new Set(models.map((m) => m.provider))).sort();
  }, [models]);

  const modalityCounts = useMemo(() => {
    const counts: Record<string, number> = { all: models.length };
    for (const mod of MODALITY_TABS) {
      if (mod === 'all') continue;
      if (stats?.modalityCounts && typeof stats.modalityCounts[mod] === 'number') {
        counts[mod] = stats.modalityCounts[mod];
      } else {
        counts[mod] = models.filter((m) => m.architecture.outputModalities.includes(mod)).length;
      }
    }
    return counts;
  }, [models, stats]);

  const filteredModels = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    const matched = models.filter((model) => {
      if (filters.freeOnly && !model.pricing.isFree) return false;
      if (filters.zdrOnly && !model.zdr) return false;
      if (filters.favoritesOnly && !favorites.includes(model.id)) return false;

      if (
        modalityTab !== 'all' &&
        !model.architecture.outputModalities.includes(modalityTab)
      ) {
        return false;
      }

      if (query) {
        const hay = `${model.name} ${model.id} ${model.provider} ${model.description}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }

      if (filters.providers.length > 0 && !filters.providers.includes(model.provider)) {
        return false;
      }

      if (
        filters.inputModalities.length > 0 &&
        !filters.inputModalities.every((mod) =>
          model.architecture.inputModalities.includes(mod),
        )
      ) {
        return false;
      }

      if (
        filters.outputModalities.length > 0 &&
        !filters.outputModalities.every((mod) =>
          model.architecture.outputModalities.includes(mod),
        )
      ) {
        return false;
      }

      if (filters.minContext > 0 && model.contextLength < filters.minContext) {
        return false;
      }

      if (
        filters.maxPricePerMillion < 30 &&
        model.pricing.promptPerMillion > filters.maxPricePerMillion
      ) {
        return false;
      }

      if (
        filters.parameters.length > 0 &&
        !filters.parameters.every((p) => model.supportedParameters.includes(p))
      ) {
        return false;
      }

      return true;
    });

    return [...matched].sort((a, b) => {
      switch (sortBy) {
        case 'popular': {
          const diff = (b.weeklyTokens ?? 0) - (a.weeklyTokens ?? 0);
          return diff !== 0 ? diff : b.created - a.created;
        }
        case 'throughput-desc':
          return (b.throughputP50Tps ?? -1) - (a.throughputP50Tps ?? -1);
        case 'latency-asc':
          return (a.latencyP50Ms ?? Number.POSITIVE_INFINITY) - (b.latencyP50Ms ?? Number.POSITIVE_INFINITY);
        case 'price-asc':
          return a.pricing.promptPerMillion - b.pricing.promptPerMillion;
        case 'price-desc':
          return b.pricing.promptPerMillion - a.pricing.promptPerMillion;
        case 'context-desc':
          return b.contextLength - a.contextLength;
        case 'provider-asc':
          return a.provider.localeCompare(b.provider) || a.name.localeCompare(b.name);
        case 'newest':
        default:
          return b.created - a.created;
      }
    });
  }, [models, filters, modalityTab, sortBy, favorites]);

  return (
    <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-6 lg:flex-row">
        <FilterSidebar
          filters={filters}
          onChange={setFilters}
          onReset={() => {
            setFilters(DEFAULT_FILTERS);
            setModalityTab('all');
          }}
          availableProviders={availableProviders}
          mobileOpen={mobileFilterOpen}
          onCloseMobile={() => setMobileFilterOpen(false)}
        />

        <div className="min-w-0 flex-1 space-y-4">
          {/* Title Row (matching openrouter.ai/models) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-white">
                Models
              </h1>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {stats
                  ? `${filteredModels.length} of ${stats.totalModels} models · Synced ${formatRelativeTime(stats.lastSyncedAt)}`
                  : 'Loading models...'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadModelsAsJson(filteredModels)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#141518] dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <FileJson className="h-3.5 w-3.5" />
                JSON
              </button>
              <button
                type="button"
                onClick={() => downloadModelsAsCsv(filteredModels)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#141518] dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                CSV
              </button>
            </div>
          </div>

          {/* Controls Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 px-3 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:text-zinc-300 lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </button>

            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                id="catalog-search"
                name="catalog-search"
                type="text"
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                placeholder="Search models..."
                className="h-9 w-full rounded-md border border-zinc-200 bg-zinc-50 pl-8 pr-3 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-[#141518] dark:text-zinc-100 dark:focus:border-zinc-600"
              />
            </div>

            <select
              id="catalog-sort"
              name="catalog-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort models"
              className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-xs text-zinc-700 outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-[#141518] dark:text-zinc-200"
            >
              <option value="popular">Most Popular (Weekly)</option>
              <option value="newest">Newest</option>
              <option value="throughput-desc">Throughput: High to Low</option>
              <option value="latency-asc">Latency: Low to High</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="context-desc">Context: High to Low</option>
              <option value="provider-asc">Provider: A–Z</option>
            </select>

            <button
              type="button"
              onClick={() => setFilters({ ...filters, freeOnly: !filters.freeOnly })}
              className={`h-9 rounded-md border px-3 text-xs font-medium transition-colors ${
                filters.freeOnly
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-[var(--brand)] dark:bg-[var(--brand)] dark:text-[var(--brand-fg)]'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#141518] dark:text-zinc-300'
              }`}
            >
              Free
            </button>

            <button
              type="button"
              onClick={() => setFilters({ ...filters, favoritesOnly: !filters.favoritesOnly })}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                filters.favoritesOnly
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-[var(--brand)] dark:bg-[var(--brand)] dark:text-[var(--brand-fg)]'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#141518] dark:text-zinc-300'
              }`}
            >
              <Star className="h-3.5 w-3.5" />
              Pinned
            </button>

            <div className="flex items-center rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-[#141518]">
              {(['list', 'table'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  title={`${mode} view`}
                  className={`relative inline-flex h-7 items-center gap-1 rounded px-2.5 text-xs font-medium capitalize transition-colors ${
                    viewMode === mode
                      ? 'text-zinc-900 dark:text-[var(--brand-fg)]'
                      : 'text-zinc-500 hover:text-zinc-700 dark:text-zinc-400'
                  }`}
                >
                  {viewMode === mode && (
                    <motion.span
                      layoutId="view-mode-pill"
                      transition={{ duration: 0.15, ease: 'easeOut' }}
                      className="absolute inset-0 rounded bg-white shadow-sm dark:bg-[var(--brand)]"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1">
                    {mode === 'list' ? (
                      <List className="h-3.5 w-3.5" />
                    ) : (
                      <Table2 className="h-3.5 w-3.5" />
                    )}
                    {mode}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Modality Underline Tabs (matching openrouter.ai/models) */}
          <div className="flex items-center gap-5 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800">
            {MODALITY_TABS.map((mod) => {
              const active = modalityTab === mod;
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setModalityTab(mod)}
                  className={`relative shrink-0 pb-2.5 text-xs font-medium capitalize transition-colors ${
                    active
                      ? 'text-zinc-900 dark:text-[var(--brand)]'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {mod}{' '}
                  <span className="ml-1 font-mono tabular-nums text-[11px] opacity-70">
                    {modalityCounts[mod]}
                  </span>
                  {active && (
                    <motion.span
                      layoutId="catalog-modality-underline"
                      transition={{ duration: 0.15, ease: 'easeOut' }}
                      className="absolute inset-x-0 -bottom-px h-0.5 bg-zinc-900 dark:bg-[var(--brand)]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
              {error}
            </div>
          )}

          {loading ? (
            <CatalogSkeleton />
          ) : filteredModels.length === 0 ? (
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-10 text-center dark:border-zinc-800 dark:bg-[#0D111A]">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                No models match your filters
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilters(DEFAULT_FILTERS);
                  setModalityTab('all');
                }}
                className="mt-2 text-xs text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                Reset all filters
              </button>
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-2.5">
              {filteredModels.map((model) => (
                <ModelCard
                  key={model.id}
                  model={model}
                  isFavorite={favorites.includes(model.id)}
                  onToggleFavorite={onToggleFavorite}
                  isCompared={compareIds.includes(model.id)}
                  onToggleCompare={onToggleCompare}
                />
              ))}
            </div>
          ) : (
            <ModelTable
              models={filteredModels}
              favorites={favorites}
              onToggleFavorite={onToggleFavorite}
              compareIds={compareIds}
              onToggleCompare={onToggleCompare}
            />
          )}
        </div>
      </div>
    </main>
  );
}
