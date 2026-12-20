import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowUpDown,
  Award,
  BarChart3,
  Binary,
  ChevronDown,
  ChevronRight,
  Coins,
  Cpu,
  GitBranch,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Maximize2,
  Mic,
  PieChart,
  Trophy,
  Type,
  Video,
  Volume2,
  Zap,
} from 'lucide-react';
import type { CatalogModel, CatalogStats, TopAppItem } from '../types/catalog';
import {
  formatContextLength,
  formatPricePerMillion,
  formatTokensCompact,
} from '../lib/format';
import { fetchAggregatedTopApps } from '../lib/publicStatsService';
import { ProviderIcon } from '../components/ProviderIcon';
import {
  BenchmarkScatterChart,
  getProviderDotColor,
} from '../components/rankings/BenchmarkScatterChart';

interface RankingsPageProps {
  models: CatalogModel[];
  stats: CatalogStats | null;
  loading: boolean;
}

const MODALITY_TABS = [
  { id: 'text', label: 'Text', icon: Type, path: '/rankings' },
  { id: 'routers', label: 'Routers', icon: GitBranch, path: '/rankings/routers' },
  { id: 'image', label: 'Image', icon: ImageIcon, path: '/rankings/image' },
  { id: 'video', label: 'Video', icon: Video, path: '/rankings/video' },
  { id: 'speech', label: 'Speech', icon: Volume2, path: '/rankings/speech' },
  { id: 'decisions', label: 'Decisions', icon: Cpu, path: '/rankings/decisions' },
  { id: 'embeddings', label: 'Embeddings', icon: Binary, path: '/rankings/embeddings' },
  { id: 'rerank', label: 'Rerank', icon: ArrowUpDown, path: '/rankings/rerank' },
  { id: 'transcription', label: 'Transcription', icon: Mic, path: '/rankings/transcription' },
  { id: 'batch', label: 'Batch', icon: Layers, path: '/rankings/batch' },
] as const;

type RankingModality = (typeof MODALITY_TABS)[number]['id'];

const BENCHMARK_METRICS = [
  { key: 'intelligence_index', label: 'Intelligence Index' },
  { key: 'coding_index', label: 'Coding Index' },
  { key: 'coding_agent_index', label: 'Coding Agent Index' },
  { key: 'agentic_index', label: 'Agentic Index' },
  { key: 'engineering_index', label: 'Engineering Index' },
  { key: 'finance_and_accounting_index', label: 'Finance & Accounting' },
  { key: 'legal_index', label: 'Legal Index' },
  { key: 'strategy_and_ops_index', label: 'Strategy & Ops' },
  { key: 'economics_index', label: 'Economics Index' },
  { key: 'cyber_index', label: 'Cyber Index' },
  { key: 'openness_index', label: 'Openness Index' },
];

const SERIES_COLORS = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#A855F7',
  '#EC4899',
  '#06B6D4',
  '#F97316',
  '#84CC16',
  '#6366F1',
  '#14B8A6',
];

function stripProvider(name: string): string {
  const idx = name.indexOf(':');
  return idx !== -1 ? name.slice(idx + 1).trim() : name.trim();
}

function humanizeCategory(raw: string): string {
  return raw
    .split('/')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' / ');
}

function AppIcon({ src, title }: { src: string; title: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-zinc-100 font-mono text-xs font-semibold text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200">
        {title.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={title}
      onError={() => setFailed(true)}
      className="h-8 w-8 shrink-0 rounded-md border border-zinc-200 bg-white object-contain p-0.5 dark:border-white/10"
    />
  );
}

export function RankingsPage({ models, stats, loading }: RankingsPageProps) {
  const { modality: rawModality } = useParams();
  const navigate = useNavigate();

  const activeModality: RankingModality = MODALITY_TABS.some((t) => t.id === rawModality)
    ? (rawModality as RankingModality)
    : 'text';
  const isEmbeddings = activeModality === 'embeddings';

  // Per-section controls
  const [scaleMode, setScaleMode] = useState<'linear' | 'log'>('linear');
  const [embedMetric, setEmbedMetric] = useState<'requests' | 'tokens'>('requests');
  const [opennessFilter, setOpennessFilter] = useState<'all' | 'open' | 'closed'>('all');
  const [sortWindow, setSortWindow] = useState<'usage' | 'growth' | 'newest'>('usage');
  const [showAllLeaderboard, setShowAllLeaderboard] = useState(false);
  const [shareMode, setShareMode] = useState<'absolute' | 'percentage'>('percentage');
  const [openClosedMode, setOpenClosedMode] = useState<'absolute' | 'percentage'>('percentage');
  const [selectedCategory, setSelectedCategory] = useState<string>('programming');
  const [benchMetric, setBenchMetric] = useState<string>('intelligence_index');
  const [showPareto, setShowPareto] = useState<boolean>(true);
  const [perfMetric, setPerfMetric] = useState<'throughput' | 'latency'>('throughput');
  const [activeSection, setActiveSection] = useState<string>('top-models');
  const [topApps, setTopApps] = useState<TopAppItem[]>([]);
  const [appsLoading, setAppsLoading] = useState(false);

  // Filter live models by active ranking modality
  const modalityModels = useMemo(() => {
    const clean = models.filter((m) => !m.id.startsWith('~'));
    if (activeModality === 'routers') {
      return clean.filter(
        (m) => m.provider === 'openrouter' || m.id.includes('/auto') || m.name.toLowerCase().includes('router'),
      );
    }
    if (activeModality === 'batch') {
      return clean.filter((m) => m.id.endsWith(':batch'));
    }
    return clean.filter(
      (m) =>
        !m.id.endsWith(':batch') &&
        m.architecture.outputModalities.includes(activeModality),
    );
  }, [models, activeModality]);

  const metricOf = (m: CatalogModel): number => {
    if (isEmbeddings && embedMetric === 'requests') {
      return m.weeklyRequests ?? 0;
    }
    return m.weeklyTokens ?? 0;
  };

  const metricUnit = isEmbeddings && embedMetric === 'requests' ? 'requests' : 'tokens';

  // Ranked leaderboard with filters
  const leaderboardModels = useMemo(() => {
    let list = [...modalityModels];
    if (opennessFilter === 'open') list = list.filter((m) => Boolean(m.hfSlug));
    if (opennessFilter === 'closed') list = list.filter((m) => !m.hfSlug);

    list.sort((a, b) => {
      if (sortWindow === 'growth') {
        const ag = a.weeklyGrowthPct ?? -999999;
        const bg = b.weeklyGrowthPct ?? -999999;
        if (bg !== ag) return bg - ag;
      } else if (sortWindow === 'newest') {
        if (b.created !== a.created) return b.created - a.created;
      }
      const diff = metricOf(b) - metricOf(a);
      if (diff !== 0) return diff;
      return b.created - a.created;
    });
    return list;
  }, [modalityModels, opennessFilter, sortWindow, isEmbeddings, embedMetric]);

  const topChartModels = useMemo(() => leaderboardModels.slice(0, 12), [leaderboardModels]);
  const maxChartVal = useMemo(() => Math.max(1, ...topChartModels.map(metricOf)), [topChartModels]);
  const displayedLeaderboard = showAllLeaderboard
    ? leaderboardModels.slice(0, 30)
    : leaderboardModels.slice(0, 10);

  // Market share by author
  const marketShare = useMemo(() => {
    const byAuthor = new Map<string, { author: string; label: string; volume: number; modelCount: number }>();
    let grandTotal = 0;
    for (const m of modalityModels) {
      const vol = metricOf(m);
      grandTotal += vol;
      const cur = byAuthor.get(m.provider) ?? {
        author: m.provider,
        label: m.authorDisplayName || m.provider,
        volume: 0,
        modelCount: 0,
      };
      cur.volume += vol;
      cur.modelCount += 1;
      byAuthor.set(m.provider, cur);
    }
    const rows = Array.from(byAuthor.values())
      .sort((a, b) => (b.volume !== a.volume ? b.volume - a.volume : b.modelCount - a.modelCount))
      .slice(0, 10)
      .map((r, idx) => ({
        ...r,
        sharePct: grandTotal > 0 ? (r.volume / grandTotal) * 100 : (r.modelCount / Math.max(1, modalityModels.length)) * 100,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
      }));
    return { rows, grandTotal };
  }, [modalityModels, isEmbeddings, embedMetric]);

  // Open vs Closed weight split (using real hfSlug metadata)
  const openClosedSplit = useMemo(() => {
    let openVol = 0;
    let closedVol = 0;
    let openCount = 0;
    let closedCount = 0;
    for (const m of modalityModels) {
      const v = metricOf(m);
      if (m.hfSlug) {
        openVol += v;
        openCount += 1;
      } else {
        closedVol += v;
        closedCount += 1;
      }
    }
    const total = openVol + closedVol;
    return {
      openVol,
      closedVol,
      openCount,
      closedCount,
      openPct: total > 0 ? (openVol / total) * 100 : (openCount / Math.max(1, openCount + closedCount)) * 100,
      closedPct: total > 0 ? (closedVol / total) * 100 : (closedCount / Math.max(1, openCount + closedCount)) * 100,
    };
  }, [modalityModels, isEmbeddings, embedMetric]);

  // Real categories aggregated from catalog/models/find
  const availableCategories = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of models) {
      for (const c of m.topCategories ?? []) {
        map.set(c.category, (map.get(c.category) ?? 0) + c.volume);
      }
    }
    return Array.from(map.entries())
      .sort(([, a], [, b]) => b - a)
      .map(([cat]) => cat);
  }, [models]);

  useEffect(() => {
    if (availableCategories.length > 0 && !availableCategories.includes(selectedCategory)) {
      setSelectedCategory(availableCategories[0]);
    }
  }, [availableCategories, selectedCategory]);

  const categoryModels = useMemo(() => {
    const list: Array<{ model: CatalogModel; rank: number; volume: number }> = [];
    for (const m of models) {
      const hit = m.topCategories?.find((c) => c.category === selectedCategory);
      if (hit) list.push({ model: m, rank: hit.rank, volume: hit.volume });
    }
    return list.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : b.volume - a.volume)).slice(0, 10);
  }, [models, selectedCategory]);

  // Benchmarks ranking list
  const benchmarkRanked = useMemo(
    () =>
      models
        .filter((m) => typeof m.benchmarks?.aa?.[benchMetric] === 'number')
        .sort((a, b) => (b.benchmarks?.aa?.[benchMetric] ?? 0) - (a.benchmarks?.aa?.[benchMetric] ?? 0))
        .slice(0, 10),
    [models, benchMetric],
  );

  // Fastest models (throughput or latency)
  const fastestModels = useMemo(() => {
    const pool = modalityModels.filter((m) =>
      perfMetric === 'throughput'
        ? typeof m.throughputP50Tps === 'number' && m.throughputP50Tps > 0
        : typeof m.latencyP50Ms === 'number' && m.latencyP50Ms > 0,
    );
    return pool
      .sort((a, b) =>
        perfMetric === 'throughput'
          ? (b.throughputP50Tps ?? 0) - (a.throughputP50Tps ?? 0)
          : (a.latencyP50Ms ?? Infinity) - (b.latencyP50Ms ?? Infinity),
      )
      .slice(0, 10);
  }, [modalityModels, perfMetric]);

  // Longest context windows
  const longestContextModels = useMemo(
    () =>
      [...modalityModels]
        .filter((m) => m.contextLength > 0)
        .sort((a, b) => b.contextLength - a.contextLength)
        .slice(0, 10),
    [modalityModels],
  );

  // Aggregate real public top apps for the Top Apps section
  useEffect(() => {
    if (isEmbeddings || models.length === 0) return;
    const topTargets = [...models]
      .filter((m) => m.permaslug && (m.weeklyTokens ?? 0) > 0)
      .sort((a, b) => (b.weeklyTokens ?? 0) - (a.weeklyTokens ?? 0))
      .slice(0, 6)
      .map((m) => ({ permaslug: m.permaslug as string, variant: m.variant }));
    if (topTargets.length === 0) return;
    let active = true;
    setAppsLoading(true);
    fetchAggregatedTopApps(topTargets)
      .then((res) => {
        if (active) setTopApps(res.slice(0, 10));
      })
      .finally(() => {
        if (active) setAppsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEmbeddings, models.length]);

  const sections = useMemo(
    () =>
      isEmbeddings
        ? [
            { id: 'top-models', label: 'Top Models', icon: BarChart3 },
            { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
            { id: 'market-share', label: 'Market Share', icon: PieChart },
            { id: 'fastest', label: 'Fastest models', icon: Zap },
            { id: 'context', label: 'Context Length', icon: Maximize2 },
          ]
        : [
            { id: 'top-models', label: 'Top Models', icon: BarChart3 },
            { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
            ...(availableCategories.length > 0
              ? [{ id: 'categories', label: 'Categories', icon: Layers }]
              : []),
            { id: 'market-share', label: 'Market Share', icon: PieChart },
            { id: 'open-closed', label: 'Open / Closed', icon: Coins },
            { id: 'benchmarks', label: 'Benchmarks', icon: Award },
            { id: 'fastest', label: 'Fastest models', icon: Zap },
            { id: 'context', label: 'Context Length', icon: Maximize2 },
            { id: 'apps', label: 'Top Apps', icon: LayoutGrid },
          ],
    [isEmbeddings, availableCategories.length],
  );

  // Scroll spy
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) setActiveSection(visible[0].target.id);
      },
      { rootMargin: '-140px 0px -55% 0px', threshold: 0.05 },
    );
    for (const s of sections) {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [sections]);

  const titleLabel = isEmbeddings
    ? 'Embedding Model Rankings'
    : activeModality === 'text'
      ? 'AI Model Rankings'
      : `${activeModality.charAt(0).toUpperCase() + activeModality.slice(1)} Model Rankings`;

  const subtitleLabel = isEmbeddings
    ? 'Live rankings based on real usage data from developers producing vector embeddings through SwitchAI.'
    : `Live ${activeModality} rankings by real-world usage processed through SwitchAI's public catalog and telemetry.`;

  const catalogLinkTarget =
    activeModality === 'routers' || activeModality === 'batch'
      ? '/models'
      : `/models?modality=${activeModality}`;

  const benchMetricLabel =
    BENCHMARK_METRICS.find((m) => m.key === benchMetric)?.label ?? 'Intelligence Index';

  return (
    <div className="min-h-screen bg-white text-zinc-900 dark:bg-[#07090E] dark:text-[#FCFCFE]">
      {/* Top Horizontal Modality Tabs */}
      <div className="border-b border-zinc-200 bg-white/95 dark:border-white/[0.08] dark:bg-[#07090E]/95">
        <div className="mx-auto flex max-w-[1280px] items-center gap-6 overflow-x-auto px-4 sm:px-6">
          {MODALITY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === activeModality;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.path)}
                className={`relative flex shrink-0 items-center gap-1.5 py-3.5 text-xs font-medium transition-colors ${
                  active
                    ? 'text-[var(--brand)]'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--brand)]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Horizontal Section Jump Strip */}
      <div className="sticky top-14 z-20 flex items-center gap-1.5 overflow-x-auto border-b border-zinc-200 bg-white/95 px-4 py-2 backdrop-blur dark:border-white/[0.08] dark:bg-[#07090E]/95 lg:hidden">
        {sections.map((s) => {
          const Icon = s.icon;
          const active = activeSection === s.id;
          return (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={() => setActiveSection(s.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{s.label}</span>
            </a>
          );
        })}
      </div>

      {/* Main 2-Column Layout */}
      <div className="mx-auto grid max-w-[1280px] gap-8 px-4 pb-20 pt-6 sm:px-6 sm:pt-8 lg:grid-cols-[200px_1fr]">
        {/* Left Sticky Sidebar */}
        <aside className="hidden lg:block">
          <nav aria-label="Rankings page sections" className="sticky top-20 space-y-1">
            {sections.map((s) => {
              const Icon = s.icon;
              const active = activeSection === s.id;
              return (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  onClick={() => setActiveSection(s.id)}
                  className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                      : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.04] dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{s.label}</span>
                </a>
              );
            })}
          </nav>
        </aside>

        {/* Right Content */}
        <main className="min-w-0 space-y-14">
          {/* Header */}
          <header className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-3xl">
              {titleLabel}
            </h1>
            <p className="max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">
              {subtitleLabel}{' '}
              <Link
                to={catalogLinkTarget}
                className="underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900 dark:decoration-white/25 dark:hover:text-white"
              >
                View all {activeModality} models
              </Link>
            </p>
            <p className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
              {modalityModels.length} live models indexed
              {stats?.lastSyncedAt
                ? ` · Synced ${new Date(stats.lastSyncedAt).toLocaleString()}`
                : ''}
            </p>
          </header>

          {/* 1. Top Models Chart */}
          <section id="top-models" className="scroll-mt-24 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                  <BarChart3 className="h-4 w-4 text-zinc-400" />
                  Top Models
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {isEmbeddings
                    ? `Weekly embedding ${embedMetric} across SwitchAI`
                    : `Weekly ${activeModality} usage across SwitchAI`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {isEmbeddings && (
                  <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-white/10 dark:bg-[#111622]">
                    {(['requests', 'tokens'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setEmbedMetric(m)}
                        className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                          embedMetric === m
                            ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                            : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}

                <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-white/10 dark:bg-[#111622]">
                  {(['linear', 'log'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScaleMode(s)}
                      className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                        scaleMode === s
                          ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                          : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-5 dark:border-white/10 dark:bg-[#0D111A]">
              {loading && topChartModels.length === 0 ? (
                <div className="h-60 rounded skeleton-shimmer" />
              ) : topChartModels.length === 0 ? (
                <div className="flex h-48 items-center justify-center text-xs text-zinc-400">
                  No models with telemetry found for {activeModality}.
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex h-60 items-end gap-2 sm:gap-3">
                    {topChartModels.map((m, idx) => {
                      const val = metricOf(m);
                      const pct =
                        val <= 0
                          ? 2
                          : scaleMode === 'log'
                            ? Math.max(8, (Math.log10(val + 1) / Math.log10(maxChartVal + 1)) * 100)
                            : Math.max(4, (val / maxChartVal) * 100);
                      return (
                        <Link
                          key={m.id}
                          to={`/models/${m.id}`}
                          title={`${m.name}: ${formatTokensCompact(val)} ${metricUnit}`}
                          className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                        >
                          <span className="hidden font-mono text-[10px] tabular-nums text-zinc-400 opacity-0 transition-opacity group-hover:opacity-100 sm:block">
                            {formatTokensCompact(val)}
                          </span>
                          <div
                            className="w-full rounded-t-md transition-all duration-300 group-hover:opacity-85"
                            style={{
                              height: `${pct}%`,
                              backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length],
                            }}
                          />
                        </Link>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-zinc-200 pt-3 text-[11px] dark:border-white/10">
                    {topChartModels.slice(0, 8).map((m, idx) => (
                      <Link
                        key={m.id}
                        to={`/models/${m.id}`}
                        className="inline-flex items-center gap-1.5 text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                        />
                        <span className="max-w-[140px] truncate">{stripProvider(m.name)}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 2. Leaderboard */}
          <section id="leaderboard" className="scroll-mt-24 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                  <Trophy className="h-4 w-4 text-zinc-400" />
                  {isEmbeddings ? 'Embedding Leaderboard' : 'Leaderboard'}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Compare the most popular models on SwitchAI. Click any model for live specs &amp; telemetry.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isEmbeddings && (
                  <div className="relative">
                    <select
                      aria-label="Filter by weights"
                      value={opennessFilter}
                      onChange={(e) => setOpennessFilter(e.target.value as 'all' | 'open' | 'closed')}
                      className="h-8 appearance-none rounded-md border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                    >
                      <option value="all">All models</option>
                      <option value="open">Open weights</option>
                      <option value="closed">Closed weights</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-2 h-4 w-4 text-zinc-400" />
                  </div>
                )}

                <div className="relative">
                  <select
                    aria-label="Sort leaderboard"
                    value={sortWindow}
                    onChange={(e) => setSortWindow(e.target.value as 'usage' | 'growth' | 'newest')}
                    className="h-8 appearance-none rounded-md border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                  >
                    <option value="usage">This Week</option>
                    <option value="growth">Trending Growth</option>
                    <option value="newest">New &amp; Recent</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-2 h-4 w-4 text-zinc-400" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-8 gap-y-1 md:grid-cols-2">
              {displayedLeaderboard.map((m, idx) => {
                const val = metricOf(m);
                const isNew = m.created && Date.now() - m.created * 1000 < 14 * 86_400_000;
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-zinc-50 dark:hover:bg-white/[0.03]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-5 shrink-0 font-mono text-xs tabular-nums text-zinc-400">
                        {idx + 1}.
                      </span>
                      <ProviderIcon provider={m.provider} size="sm" />
                      <div className="min-w-0">
                        <Link
                          to={`/models/${m.id}`}
                          className="block truncate text-sm font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                        >
                          {stripProvider(m.name)}
                        </Link>
                        <Link
                          to={`/models?provider=${encodeURIComponent(m.provider)}`}
                          className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                        >
                          by {m.provider}
                        </Link>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {val > 0 ? `${formatTokensCompact(val)} ${metricUnit}` : formatContextLength(m.contextLength)}
                      </div>
                      {isNew && m.weeklyGrowthPct == null ? (
                        <span className="inline-block rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                          new
                        </span>
                      ) : m.weeklyGrowthPct != null && m.weeklyGrowthPct !== 0 ? (
                        <span
                          className={`text-[11px] ${
                            m.weeklyGrowthPct > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {m.weeklyGrowthPct > 0 ? '↑' : '↓'}
                          {Math.abs(Math.round(m.weeklyGrowthPct))}%
                        </span>
                      ) : (
                        <span className="text-[10px] text-zinc-400">
                          {m.pricing.isFree ? 'Free' : formatPricePerMillion(m.pricing.promptPerMillion)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {leaderboardModels.length > 10 && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setShowAllLeaderboard((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-100"
                >
                  {showAllLeaderboard ? 'Show less' : `Show more (${Math.min(30, leaderboardModels.length) - 10} more)`}
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${showAllLeaderboard ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>
            )}
          </section>

          {/* 3. Top Models by Category (12 real categories from catalog/models/find) */}
          {!isEmbeddings && availableCategories.length > 0 && (
            <section id="categories" className="scroll-mt-24 space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                  <Layers className="h-4 w-4 text-zinc-400" />
                  Top models by category
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Real category rankings indexed in the live SwitchAI catalog feed.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {availableCategories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand)]'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:text-zinc-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400 dark:hover:text-zinc-100'
                      }`}
                    >
                      {humanizeCategory(cat)}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-2 rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 dark:border-white/10 dark:bg-[#0D111A] md:grid-cols-2">
                {categoryModels.map(({ model, rank, volume }) => (
                  <Link
                    key={`${selectedCategory}-${model.id}`}
                    to={`/models/${model.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 hover:bg-zinc-100 dark:hover:bg-white/[0.04]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-6 shrink-0 font-mono text-xs text-zinc-400">#{rank}</span>
                      <ProviderIcon provider={model.provider} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {stripProvider(model.name)}
                        </div>
                        <div className="text-[11px] text-zinc-500">by {model.provider}</div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                      {volume > 0 ? volume.toFixed(1) : '—'}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* 4. Market Share */}
          <section id="market-share" className="scroll-mt-24 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                  <PieChart className="h-4 w-4 text-zinc-400" />
                  Market Share
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Compare {activeModality} {metricUnit} share by model author.
                </p>
              </div>
              <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-white/10 dark:bg-[#111622]">
                {(['absolute', 'percentage'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setShareMode(m)}
                    className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                      shareMode === m
                        ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                        : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-5 dark:border-white/10 dark:bg-[#0D111A]">
              {/* Stacked single bar */}
              <div className="flex h-8 w-full overflow-hidden rounded-lg bg-zinc-200 dark:bg-white/[0.06]">
                {marketShare.rows.map((r) => (
                  <Link
                    key={r.author}
                    to={`/models?provider=${encodeURIComponent(r.author)}`}
                    title={`${r.label}: ${r.sharePct.toFixed(1)}%`}
                    style={{ width: `${Math.max(0.8, r.sharePct)}%`, backgroundColor: r.color }}
                    className="h-full transition-opacity hover:opacity-80"
                  />
                ))}
              </div>

              <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-2 md:grid-cols-2">
                {marketShare.rows.map((r, idx) => (
                  <Link
                    key={r.author}
                    to={`/models?provider=${encodeURIComponent(r.author)}`}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-zinc-100 dark:hover:bg-white/[0.04]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-5 shrink-0 font-mono text-xs text-zinc-400">
                        {idx + 1}.
                      </span>
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: r.color }}
                      />
                      <span className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {r.label}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-400">
                        {r.modelCount} models
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                      {shareMode === 'percentage'
                        ? `${r.sharePct.toFixed(1)}%`
                        : `${formatTokensCompact(r.volume)} ${metricUnit}`}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </section>

          {/* 5. Open / Closed Split */}
          {!isEmbeddings && (
            <section id="open-closed" className="scroll-mt-24 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                    <Coins className="h-4 w-4 text-zinc-400" />
                    Open / Closed
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Share of {activeModality} usage across open-weight (published Hugging Face weights) vs closed-weight models.
                  </p>
                </div>
                <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-white/10 dark:bg-[#111622]">
                  {(['absolute', 'percentage'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setOpenClosedMode(m)}
                      className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                        openClosedMode === m
                          ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                          : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/40 p-5 dark:border-white/10 dark:bg-[#0D111A]">
                <div className="flex h-8 w-full overflow-hidden rounded-lg bg-zinc-200 dark:bg-white/[0.06]">
                  <div
                    style={{ width: `${openClosedSplit.openPct}%` }}
                    className="h-full bg-[var(--brand)] transition-all duration-300"
                    title={`Open-weight: ${openClosedSplit.openPct.toFixed(1)}%`}
                  />
                  <div
                    style={{ width: `${openClosedSplit.closedPct}%` }}
                    className="h-full bg-zinc-500 dark:bg-zinc-600 transition-all duration-300"
                    title={`Closed-weight: ${openClosedSplit.closedPct.toFixed(1)}%`}
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-4 py-3 text-xs dark:border-white/10 dark:bg-[#111622]">
                    <span className="flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                      <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand)]" />
                      Open-weight ({openClosedSplit.openCount} models)
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                      {openClosedMode === 'percentage'
                        ? `${openClosedSplit.openPct.toFixed(1)}%`
                        : `${formatTokensCompact(openClosedSplit.openVol)}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-4 py-3 text-xs dark:border-white/10 dark:bg-[#111622]">
                    <span className="flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-500" />
                      Closed-weight ({openClosedSplit.closedCount} models)
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                      {openClosedMode === 'percentage'
                        ? `${openClosedSplit.closedPct.toFixed(1)}%`
                        : `${formatTokensCompact(openClosedSplit.closedVol)}`}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 6. Benchmarks Pareto Scatter Plot */}
          {!isEmbeddings && (
            <section id="benchmarks" className="scroll-mt-24 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                    <Award className="h-4 w-4 text-zinc-400" />
                    Benchmarks
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Top models by Artificial Analysis index vs input pricing.{' '}
                    <Link
                      to="/benchmarks"
                      className="underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900 dark:decoration-white/25 dark:hover:text-white"
                    >
                      View all benchmarks
                    </Link>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <select
                      aria-label="Benchmark index"
                      value={benchMetric}
                      onChange={(e) => setBenchMetric(e.target.value)}
                      className="h-8 appearance-none rounded-md border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                    >
                      {BENCHMARK_METRICS.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-2 h-4 w-4 text-zinc-400" />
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
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-5 dark:border-white/10 dark:bg-[#0D111A]">
                <BenchmarkScatterChart
                  models={models}
                  metricKey={benchMetric}
                  metricLabel={benchMetricLabel}
                  showPareto={showPareto}
                />
              </div>

              {benchmarkRanked.length > 0 && (
                <div className="grid grid-cols-1 gap-x-8 gap-y-1 md:grid-cols-2">
                  {benchmarkRanked.map((m, idx) => (
                    <Link
                      key={`bench-${m.id}`}
                      to={`/models/${m.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 hover:bg-zinc-50 dark:hover:bg-white/[0.03]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-5 shrink-0 font-mono text-xs text-zinc-400">
                          {idx + 1}.
                        </span>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: getProviderDotColor(m.provider) }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {stripProvider(m.name)}
                          </div>
                          <div className="text-[11px] text-zinc-500">by {m.provider}</div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-white">
                        {m.benchmarks?.aa?.[benchMetric]}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 7. Fastest Models */}
          <section id="fastest" className="scroll-mt-24 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                  <Zap className="h-4 w-4 text-zinc-400" />
                  Fastest models
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Compare live P50 endpoint speed across providers on SwitchAI.
                </p>
              </div>
              <div className="relative">
                <select
                  aria-label="Speed metric"
                  value={perfMetric}
                  onChange={(e) => setPerfMetric(e.target.value as 'throughput' | 'latency')}
                  className="h-8 appearance-none rounded-md border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                >
                  <option value="throughput">Highest throughput</option>
                  <option value="latency">Lowest latency</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-2 h-4 w-4 text-zinc-400" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {fastestModels.length > 0 ? (
                fastestModels.map((m, idx) => (
                  <Link
                    key={`fast-${m.id}`}
                    to={`/models/${m.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/40 px-3.5 py-2.5 transition-colors hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#0D111A] dark:hover:border-white/20"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-5 shrink-0 font-mono text-xs text-zinc-400">
                        {idx + 1}.
                      </span>
                      <ProviderIcon provider={m.provider} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {stripProvider(m.name)}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {formatPricePerMillion(m.pricing.promptPerMillion)}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[var(--brand)]">
                      {perfMetric === 'throughput'
                        ? `${Math.round(m.throughputP50Tps ?? 0)} tok/s`
                        : `${((m.latencyP50Ms ?? 0) / 1000).toFixed(2)} s`}
                    </span>
                  </Link>
                ))
              ) : (
                <div className="col-span-full rounded-lg border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-400 dark:border-white/10">
                  No live speed telemetry returned for {activeModality} yet.
                </div>
              )}
            </div>
          </section>

          {/* 8. Context Length */}
          <section id="context" className="scroll-mt-24 space-y-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                <Maximize2 className="h-4 w-4 text-zinc-400" />
                Context Length
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Largest available context windows among {activeModality} models.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {longestContextModels.map((m, idx) => (
                <Link
                  key={`ctx-${m.id}`}
                  to={`/models/${m.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/40 px-3.5 py-2.5 transition-colors hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#0D111A] dark:hover:border-white/20"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="w-5 shrink-0 font-mono text-xs text-zinc-400">
                      {idx + 1}.
                    </span>
                    <ProviderIcon provider={m.provider} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {stripProvider(m.name)}
                      </div>
                      <div className="text-[11px] text-zinc-500">by {m.provider}</div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-zinc-900 dark:text-white">
                    {formatContextLength(m.contextLength)}
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* 9. Top Apps */}
          {!isEmbeddings && (
            <section id="apps" className="scroll-mt-24 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                    <LayoutGrid className="h-4 w-4 text-zinc-400" />
                    Top Apps
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Highest-volume public apps aggregated across top active SwitchAI models.
                  </p>
                </div>
                <Link
                  to="/apps"
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  Browse all apps
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {appsLoading && topApps.length === 0 ? (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-14 rounded-lg skeleton-shimmer" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  {topApps.map((app) => (
                    <a
                      key={app.id}
                      href={app.url || '/apps'}
                      target={app.url ? '_blank' : undefined}
                      rel={app.url ? 'noreferrer' : undefined}
                      className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50/40 px-3.5 py-2.5 transition-colors hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#0D111A] dark:hover:border-white/20"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-5 shrink-0 font-mono text-xs text-zinc-400">
                          {app.rank}.
                        </span>
                        <AppIcon src={app.iconUrl} title={app.title} />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {app.title}
                          </div>
                          <div className="truncate text-[11px] text-zinc-500">
                            {app.isNew ? 'new' : app.description}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                        {formatTokensCompact(app.totalTokens)}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
