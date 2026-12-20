import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity as ActivityIcon,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Award,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  ExternalLink,
  GitCompare,
  HelpCircle,
  LayoutGrid,
  Link2,
  Maximize2,
  MessageSquare,
  Server,
  ShieldAlert,
  ShieldCheck,
  Star,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  CatalogModel,
  ModelDetailTelemetry,
  ModelEndpointInfo,
  PercentileKey,
  PercentilePoint,
  ProviderDailyUptime,
  ProviderSeriesPoint,
  RichEndpointStat,
} from '../types/catalog';
import { fetchModelDetail } from '../lib/catalogService';
import {
  fetchCatalogEnrichment,
  fetchModelDetailTelemetry,
  fetchPerformanceSeries,
} from '../lib/publicStatsService';
import {
  estimateCostUsd,
  formatContextLength,
  formatPricePerMillion,
  formatTokensCompact,
} from '../lib/format';
import { useEditorModal } from '../components/AddToEditorModal';
import { ProviderIcon } from '../components/ProviderIcon';
import {
  AvailabilityBlockBar,
  AvailabilityLineChart,
  LATENCY_COLORS,
  PERCENTILE_KEYS,
  PROVIDER_PALETTE,
  PercentileLineChart,
  ProviderLineChart,
  StackedBarChart,
  THROUGHPUT_COLORS,
  type ProviderLineSeries,
} from '../components/model-detail/TelemetryCharts';
import { ProviderDetailDrawer } from '../components/model-detail/ProviderDetailDrawer';
import { ApiDrawer } from '../components/model-detail/ApiDrawer';
import {
  ChartExpandModal,
  type ExpandableChartConfig,
} from '../components/model-detail/ChartExpandModal';

interface ModelDetailPageProps {
  models: CatalogModel[];
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  compareIds: string[];
  onToggleCompare: (id: string) => void;
  onOpenCompare: () => void;
}

type ProviderSortCol = 'provider' | 'input' | 'output' | 'cache' | 'latency' | 'throughput' | 'uptime';
type ActivityMode = 'tokens' | 'requests';

function getVariantFromModelId(id: string): string {
  const colonIdx = id.indexOf(':');
  if (colonIdx === -1) return 'standard';
  return id.slice(colonIdx + 1) || 'standard';
}

function getBaseSlug(id: string): string {
  const colonIdx = id.indexOf(':');
  return colonIdx === -1 ? id : id.slice(0, colonIdx);
}

function formatVariantLabel(variant: string): string {
  if (variant === 'standard') return 'Standard';
  return variant.charAt(0).toUpperCase() + variant.slice(1);
}

function formatModalityInitial(mod: string): string {
  const m = mod.toLowerCase();
  if (m === 'text') return 'T';
  if (m === 'image') return 'I';
  if (m === 'audio' || m === 'speech') return 'A';
  if (m === 'video') return 'V';
  if (m === 'file') return 'F';
  return mod.charAt(0).toUpperCase();
}

function formatLatencySec(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
  return `${(ms / 1000).toFixed(2)} s`;
}

function formatLatencyCompact(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatTps(v: number | null | undefined): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return `${Math.round(v)} tok/s`;
}

function formatPct(v: number | null | undefined, digits = 2): string {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  return `${v.toFixed(digits)}%`;
}

function getEpLatency(ep: RichEndpointStat, p: PercentileKey): number | null {
  switch (p) {
    case 'p50':
      return ep.p50LatencyMs;
    case 'p75':
      return ep.p75LatencyMs;
    case 'p90':
      return ep.p90LatencyMs;
    case 'p95':
      return ep.p95LatencyMs;
    case 'p99':
      return ep.p99LatencyMs;
  }
}

function getEpThroughput(ep: RichEndpointStat, p: PercentileKey): number | null {
  switch (p) {
    case 'p50':
      return ep.p50ThroughputTps;
    case 'p75':
      return ep.p75ThroughputTps;
    case 'p90':
      return ep.p90ThroughputTps;
    case 'p95':
      return ep.p95ThroughputTps;
    case 'p99':
      return ep.p99ThroughputTps;
  }
}

function computeProviderUptimePct(rows: ProviderDailyUptime[] | undefined): number | null {
  if (!rows || rows.length === 0) return null;
  let weighted = 0;
  let mins = 0;
  for (const r of rows) {
    if (typeof r.uptime === 'number' && r.judgedMinutes > 0) {
      weighted += r.uptime * r.judgedMinutes;
      mins += r.judgedMinutes;
    }
  }
  if (mins > 0) return weighted / mins;
  const vals = rows.map((r) => r.uptime).filter((v): v is number => typeof v === 'number');
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

function fallbackEndpointsToRich(eps: ModelEndpointInfo[] | undefined): RichEndpointStat[] {
  if (!eps || eps.length === 0) return [];
  return eps.map((ep, idx) => ({
    id: `fallback-${idx}-${ep.providerName.toLowerCase().replace(/\s+/g, '-')}`,
    name: ep.name,
    providerName: ep.providerName,
    providerDisplayName: ep.providerName,
    providerSlug: ep.tag ?? null,
    providerModelId: null,
    variant: null,
    quantization: ep.quantization,
    serviceTier: null,
    region: null,
    contextLength: ep.contextLength,
    maxCompletionTokens: ep.maxCompletionTokens,
    promptPerMillion: ep.promptPerMillion,
    completionPerMillion: ep.completionPerMillion,
    cacheReadPerMillion: 0,
    cacheWritePerMillion: 0,
    internalReasoningPerMillion: 0,
    requestPerUnit: 0,
    imagePerUnit: 0,
    discountToUser: 0,
    isFree: ep.promptPerMillion === 0 && ep.completionPerMillion === 0,
    isZdr: false,
    isModerated: false,
    canAbort: false,
    isHipaaEligible: false,
    isByokOnly: false,
    byokEnabled: false,
    hasChatCompletions: true,
    hasCompletions: false,
    supportsMultipart: false,
    supportsToolParameters: false,
    supportsReasoning: false,
    limitRpm: null,
    limitRpd: null,
    deprecationDate: null,
    headquarters: null,
    statusPageUrl: null,
    providerIconUrl: null,
    dataPolicy: {
      training: false,
      trainingOpenRouter: false,
      retainsPrompts: false,
      canPublish: false,
      safetyRetention: false,
      verifiedZdr: false,
      termsOfServiceUrl: null,
      privacyPolicyUrl: null,
    },
    providerDataPolicy: null,
    p50LatencyMs: ep.latencyP50Ms,
    p75LatencyMs: null,
    p90LatencyMs: null,
    p95LatencyMs: null,
    p99LatencyMs: null,
    meanLatencyMs: null,
    p50ThroughputTps: ep.throughputP50Tps,
    p75ThroughputTps: null,
    p90ThroughputTps: null,
    p95ThroughputTps: null,
    p99ThroughputTps: null,
    requestCount30m: null,
    latencyRequestCount30m: null,
    throughputRequestCount30m: null,
    windowMinutes: 30,
    supportedParameters: [],
    excludedParameters: [],
    createdAt: null,
    status: ep.status,
  }));
}

function avgPercentile(data: PercentilePoint[], key: PercentileKey): number | null {
  const vals = data
    .map((d) => d[key])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function avgSeries(data: ProviderSeriesPoint[], id: string): number | null {
  const vals = data
    .map((d) => d.values[id])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function humanizeKey(raw: string): string {
  return raw
    .replace(/_index$/, '')
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function AppIcon({ src, title, className }: { src: string; title: string; className?: string }) {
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
      className={`h-8 w-8 shrink-0 rounded-md border border-zinc-200 bg-white object-contain p-0.5 dark:border-white/10 ${className ?? ''}`}
    />
  );
}

export function ModelDetailPage({
  models,
  favorites,
  onToggleFavorite,
  compareIds,
  onToggleCompare,
  onOpenCompare,
}: ModelDetailPageProps) {
  const { author = '', '*': slug = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { openEditorModal } = useEditorModal();

  const [model, setModel] = useState<CatalogModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [telemetry, setTelemetry] = useState<ModelDetailTelemetry | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(false);

  // Performance filter state
  const [timeRange, setTimeRange] = useState<'3d' | '1w'>('3d');
  const [reasoningFilter, setReasoningFilter] = useState<string>('all');
  const [perfRefreshing, setPerfRefreshing] = useState(false);
  const [expandedChart, setExpandedChart] = useState<ExpandableChartConfig | null>(null);

  // UI state
  const [descExpanded, setDescExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>('providers');
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [providerSort, setProviderSort] = useState<{ col: ProviderSortCol; dir: 'asc' | 'desc' }>({
    col: 'latency',
    dir: 'asc',
  });
  const [activityMode, setActivityMode] = useState<ActivityMode>('tokens');
  const [hiddenActivitySeries, setHiddenActivitySeries] = useState<Set<string>>(new Set());
  const [hiddenAppsSeries, setHiddenAppsSeries] = useState<Set<string>>(new Set());
  const [openFaqIndices, setOpenFaqIndices] = useState<Set<number>>(new Set());
  const [showEstimator, setShowEstimator] = useState(false);
  const [inputTokens, setInputTokens] = useState(10_000);
  const [outputTokens, setOutputTokens] = useState(2_000);

  const heroRef = useRef<HTMLDivElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  // URL-synced state
  const rawPct = searchParams.get('percentile');
  const percentile: PercentileKey = PERCENTILE_KEYS.includes(rawPct as PercentileKey)
    ? (rawPct as PercentileKey)
    : 'p50';
  const selectedEndpointId = searchParams.get('endpoint');
  const apiDrawerOpen = searchParams.get('view') === 'api';

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  // Load base model + enrichment (works on cold deep links too!)
  useEffect(() => {
    let active = true;
    setLoading(true);
    setDescExpanded(false);
    setReasoningFilter('all');
    setTimeRange('3d');
    setTelemetry(null);

    Promise.all([fetchModelDetail(author, slug, models), fetchCatalogEnrichment()])
      .then(([resolved, enrichment]) => {
        if (!active) return;
        if (!resolved) {
          setModel(null);
          setLoading(false);
          return;
        }
        const extra = enrichment?.bySlug[resolved.id];
        setModel(extra ? { ...resolved, ...extra } : resolved);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [author, slug]);

  // Keep model synced when App background-loads enrichment
  useEffect(() => {
    if (!model) return;
    const match = models.find((m) => m.id === model.id);
    if (!match) return;
    if (
      (!model.permaslug && match.permaslug) ||
      (!model.hfSlug && match.hfSlug) ||
      (!model.benchmarks && match.benchmarks)
    ) {
      setModel((prev) => (prev ? { ...match, endpoints: prev.endpoints ?? match.endpoints } : match));
    }
  }, [models, model?.id, model?.permaslug, model?.hfSlug, model?.benchmarks]);

  // Fetch full public telemetry once permaslug is known
  const effectivePermaslug = model?.permaslug || model?.canonicalSlug || model?.id || '';
  const effectiveVariant = model?.variant || (model ? getVariantFromModelId(model.id) : 'standard');

  useEffect(() => {
    if (!model || !effectivePermaslug) return;
    let active = true;
    setTelemetryLoading(true);
    fetchModelDetailTelemetry(effectivePermaslug, model.provider, effectiveVariant)
      .then((res) => {
        if (active) {
          setTelemetry(res);
          setTelemetryLoading(false);
        }
      })
      .catch(() => {
        if (active) setTelemetryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [model?.id, model?.provider, effectivePermaslug, effectiveVariant]);

  // Refetch only the 6 performance time series when timeframe / reasoning effort changes
  const handlePerfFilterChange = (nextRange: '3d' | '1w', nextEffort: string) => {
    setTimeRange(nextRange);
    setReasoningFilter(nextEffort);
    if (!effectivePermaslug) return;
    setPerfRefreshing(true);
    fetchPerformanceSeries(effectivePermaslug, effectiveVariant, nextRange, nextEffort)
      .then((bundle) => {
        setTelemetry((prev) => (prev ? { ...prev, ...bundle } : prev));
      })
      .finally(() => setPerfRefreshing(false));
  };

  // Sticky mini-header observer
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setShowStickyBar(!entry.isIntersecting),
      { threshold: 0, rootMargin: '-56px 0px 0px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [model?.id]);

  // Derived endpoint list (rich stats or fallback)
  const endpoints = useMemo<RichEndpointStat[]>(() => {
    if (telemetry?.endpoints && telemetry.endpoints.length > 0) return telemetry.endpoints;
    return fallbackEndpointsToRich(model?.endpoints);
  }, [telemetry?.endpoints, model?.endpoints]);

  const showCacheReadCol = useMemo(
    () => endpoints.some((ep) => !ep.isFree && ep.cacheReadPerMillion > 0),
    [endpoints],
  );

  const sortedEndpoints = useMemo(() => {
    const list = [...endpoints];
    const dirMul = providerSort.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      switch (providerSort.col) {
        case 'provider':
          return dirMul * a.providerDisplayName.localeCompare(b.providerDisplayName);
        case 'input':
          return dirMul * (a.promptPerMillion - b.promptPerMillion);
        case 'output':
          return dirMul * (a.completionPerMillion - b.completionPerMillion);
        case 'cache':
          return dirMul * (a.cacheReadPerMillion - b.cacheReadPerMillion);
        case 'latency': {
          const av = getEpLatency(a, percentile) ?? Number.POSITIVE_INFINITY;
          const bv = getEpLatency(b, percentile) ?? Number.POSITIVE_INFINITY;
          return dirMul * (av - bv);
        }
        case 'throughput': {
          const av = getEpThroughput(a, percentile) ?? -1;
          const bv = getEpThroughput(b, percentile) ?? -1;
          return dirMul * (av - bv);
        }
        case 'uptime': {
          const av = computeProviderUptimePct(telemetry?.providerDailyUptime[a.id]) ?? -1;
          const bv = computeProviderUptimePct(telemetry?.providerDailyUptime[b.id]) ?? -1;
          return dirMul * (av - bv);
        }
      }
    });
    return list;
  }, [endpoints, providerSort, percentile, telemetry?.providerDailyUptime]);

  // Variant options belonging to the same base model slug
  const variantOptions = useMemo(() => {
    if (!model) return [];
    const base = getBaseSlug(model.id);
    const matches = models.filter((m) => getBaseSlug(m.id) === base);
    if (!matches.some((m) => m.id === model.id)) matches.unshift(model);
    return matches.map((m) => ({
      id: m.id,
      variant: getVariantFromModelId(m.id),
      label: formatVariantLabel(getVariantFromModelId(m.id)),
      isFree: m.pricing.isFree,
    }));
  }, [models, model]);

  // Provider series metadata for error/cache line charts
  const buildProviderSeries = (points: ProviderSeriesPoint[] | undefined): ProviderLineSeries[] => {
    if (!points || points.length === 0) return [];
    const ids = new Set<string>();
    for (const pt of points) {
      for (const k of Object.keys(pt.values)) ids.add(k);
    }
    const allIds = Array.from(ids);
    const matchingVariantIds = allIds.filter((id) => endpoints.some((e) => e.id === id));
    const finalIds = matchingVariantIds.length > 0 ? matchingVariantIds : allIds;
    return finalIds.map((id, idx) => {
      const ep = endpoints.find((e) => e.id === id);
      const label = ep
        ? ep.providerDisplayName
        : id.length > 16
          ? `Endpoint ${idx + 1}`
          : id;
      return {
        id,
        label,
        color: PROVIDER_PALETTE[idx % PROVIDER_PALETTE.length],
      };
    });
  };

  const toolErrSeriesMeta = useMemo(
    () => buildProviderSeries(telemetry?.toolErrorSeries),
    [telemetry?.toolErrorSeries, endpoints],
  );
  const structErrSeriesMeta = useMemo(
    () => buildProviderSeries(telemetry?.structuredErrorSeries),
    [telemetry?.structuredErrorSeries, endpoints],
  );
  const cacheHitSeriesMeta = useMemo(
    () => buildProviderSeries(telemetry?.cacheHitSeries),
    [telemetry?.cacheHitSeries, endpoints],
  );

  // Best KPI values at selected percentile
  const bestThroughput = useMemo(() => {
    const vals = endpoints
      .map((e) => getEpThroughput(e, percentile))
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    return vals.length > 0 ? Math.max(...vals) : null;
  }, [endpoints, percentile]);

  const bestLatency = useMemo(() => {
    const vals = endpoints
      .map((e) => getEpLatency(e, percentile))
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    return vals.length > 0 ? Math.min(...vals) : null;
  }, [endpoints, percentile]);

  // Benchmarks visibility
  const hasBenchmarks = useMemo(() => {
    const aaCount = model?.benchmarks?.aa
      ? Object.values(model.benchmarks.aa).filter((v) => typeof v === 'number').length
      : 0;
    const daCount = model?.benchmarks?.da
      ? (typeof model.benchmarks.da.defaultElo === 'number' ? 1 : 0) +
        Object.keys(model.benchmarks.da.eloByCategory ?? {}).length
      : 0;
    const extraScores = telemetry?.benchmarkScores.length ?? 0;
    return aaCount + daCount + extraScores > 0;
  }, [model?.benchmarks, telemetry?.benchmarkScores]);

  // Section list for scroll-spy left rail
  const sections = useMemo(
    () => [
      { id: 'providers', label: 'Providers', icon: Server },
      ...(hasBenchmarks ? [{ id: 'benchmarks', label: 'Benchmarks', icon: Award }] : []),
      { id: 'performance', label: 'Performance', icon: Zap },
      { id: 'uptime', label: 'Uptime', icon: ActivityIcon },
      { id: 'apps', label: 'Apps', icon: LayoutGrid },
      { id: 'activity', label: 'Activity', icon: BarChart3 },
      { id: 'faq', label: 'FAQ', icon: HelpCircle },
      { id: 'explore', label: 'Explore', icon: Compass },
    ],
    [hasBenchmarks],
  );

  // Scroll spy for active left rail link
  useEffect(() => {
    if (!model) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-120px 0px -55% 0px', threshold: 0.05 },
    );
    for (const s of sections) {
      const node = document.getElementById(s.id);
      if (node) io.observe(node);
    }
    return () => io.disconnect();
  }, [model?.id, sections]);

  // Activity bars & totals
  const activityData = useMemo(() => {
    const rows = telemetry?.activity ?? [];
    const promptTotal = rows.reduce((s, r) => s + r.promptTokens, 0);
    const reasoningTotal = rows.reduce((s, r) => s + r.reasoningTokens, 0);
    const completionOnlyTotal = rows.reduce(
      (s, r) => s + Math.max(0, r.completionTokens - r.reasoningTokens),
      0,
    );
    const requestTotal = rows.reduce((s, r) => s + r.count, 0);
    const bars: { date: string; values: Record<string, number> }[] = rows.map((r) => {
      const values: Record<string, number> =
        activityMode === 'tokens'
          ? {
              prompt: r.promptTokens,
              reasoning: r.reasoningTokens,
              completion: Math.max(0, r.completionTokens - r.reasoningTokens),
            }
          : {
              requests: r.count,
            };
      return { date: r.date, values };
    });
    return { bars, promptTotal, reasoningTotal, completionOnlyTotal, requestTotal };
  }, [telemetry?.activity, activityMode]);

  // Top Apps stacked chart (Top 5 Apps vs Rest of network)
  const appsChartData = useMemo(() => {
    const topByDate = new Map<string, number>();
    for (const r of telemetry?.topAppsChart ?? []) {
      topByDate.set(r.date, r.promptTokens + r.completionTokens);
    }
    const modelByDate = new Map<string, number>();
    for (const r of telemetry?.modelChart ?? []) {
      modelByDate.set(r.date, r.promptTokens + r.completionTokens);
    }
    const dates = Array.from(new Set([...topByDate.keys(), ...modelByDate.keys()])).sort();
    const bars = dates.map((date) => {
      const top = topByDate.get(date) ?? 0;
      const total = modelByDate.get(date) ?? top;
      const rest = Math.max(0, total - top);
      return {
        date,
        values: {
          topApps: top,
          rest,
        },
      };
    });
    const latest = bars[bars.length - 1];
    return {
      bars,
      latestTop: latest?.values.topApps ?? 0,
      latestRest: latest?.values.rest ?? 0,
    };
  }, [telemetry?.topAppsChart, telemetry?.modelChart]);

  // Dynamic FAQs sourced purely from live model metadata
  const faqs = useMemo(() => {
    if (!model) return [];
    const maxOut = model.maxCompletionTokens ?? endpoints[0]?.maxCompletionTokens ?? null;
    const releasedStr = model.created
      ? new Date(model.created * 1000).toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })
      : 'Unknown';
    const supportsTools =
      model.supportedParameters.includes('tools') ||
      model.supportedParameters.includes('tool_choice');
    const supportsStructured =
      model.supportedParameters.includes('structured_outputs') ||
      model.supportedParameters.includes('response_format');
    const provNames = endpoints.map((e) => e.providerDisplayName);
    return [
      {
        q: `What is ${model.shortName ?? model.name}?`,
        a: model.description || `${model.name} is hosted via SwitchAI by ${model.authorDisplayName ?? model.provider}.`,
      },
      {
        q: `Is ${model.shortName ?? model.name} free?`,
        a: model.pricing.isFree
          ? `Yes, this variant is free ($0 input / $0 output per 1M tokens)${
              endpoints[0]?.limitRpm ? `, rate-limited to ${endpoints[0].limitRpm} RPM` : ''
            }. Check the endpoint data policy above before sending sensitive prompts.`
          : `No. Listed pricing starts at ${formatPricePerMillion(
              model.pricing.promptPerMillion,
            )} input and ${formatPricePerMillion(model.pricing.completionPerMillion)} output per 1M tokens.`,
      },
      {
        q: `What is the context length of ${model.shortName ?? model.name}?`,
        a: `${model.name} supports a context window of ${model.contextLength.toLocaleString()} tokens (${formatContextLength(
          model.contextLength,
        )})${
          maxOut ? ` with a maximum completion output of ${maxOut.toLocaleString()} tokens.` : '.'
        }`,
      },
      {
        q: `Does ${model.shortName ?? model.name} support tool calling and structured outputs?`,
        a: `Tool calling: ${supportsTools ? 'Yes (tools / tool_choice supported)' : 'Not listed'}. Structured outputs: ${
          supportsStructured ? 'Yes (response_format / JSON Schema supported)' : 'Not listed'
        }.`,
      },
      {
        q: `Which providers serve ${model.shortName ?? model.name}?`,
        a:
          provNames.length > 0
            ? `${provNames.length} ${provNames.length === 1 ? 'provider' : 'providers'}: ${provNames.join(', ')}.`
            : `No active provider telemetry returned yet for this model.`,
      },
      {
        q: `When was ${model.shortName ?? model.name} released?`,
        a: `Added to SwitchAI on ${releasedStr}.${
          model.knowledgeCutoff ? ` Reported knowledge cutoff: ${model.knowledgeCutoff}.` : ''
        }`,
      },
    ];
  }, [model, endpoints]);

  const toggleSort = (col: ProviderSortCol) => {
    setProviderSort((prev) =>
      prev.col === col
        ? { col, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { col, dir: col === 'provider' || col === 'latency' || col === 'input' || col === 'output' ? 'asc' : 'desc' },
    );
  };

  const copySectionLink = (sectionId: string) => {
    const url = `${window.location.origin}${window.location.pathname}#${sectionId}`;
    void navigator.clipboard.writeText(url);
    setCopiedSection(sectionId);
    setTimeout(() => setCopiedSection((p) => (p === sectionId ? null : p)), 1500);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
        <div className="h-8 w-80 rounded skeleton-shimmer" />
        <div className="mt-3 h-4 w-56 rounded skeleton-shimmer" />
        <div className="mt-4 h-16 max-w-3xl rounded skeleton-shimmer" />
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 rounded-lg skeleton-shimmer" />
          ))}
        </div>
        <div className="mt-8 grid gap-6 lg:grid-cols-[200px_1fr]">
          <div className="hidden h-72 rounded-lg skeleton-shimmer lg:block" />
          <div className="h-80 rounded-lg skeleton-shimmer" />
        </div>
      </div>
    );
  }

  if (!model) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">Model not found</h1>
        <p className="mt-1 font-mono text-xs text-zinc-500">
          {author}/{slug}
        </p>
        <Link
          to="/models"
          className="mt-5 inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Back to Models
        </Link>
      </div>
    );
  }

  const isFav = favorites.includes(model.id);
  const isCompared = compareIds.includes(model.id);
  const shortSlug = model.id.includes('/') ? model.id.slice(model.id.indexOf('/') + 1) : model.id;
  const authorLabel = model.authorDisplayName || model.provider;
  const releasedShort = model.created
    ? new Date(model.created * 1000).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Unknown';
  const descLong = model.description.length > 250;
  const estimatedCost = estimateCostUsd(model, inputTokens, outputTokens);

  const uptimeRangeStr =
    telemetry?.hourlyUptime && telemetry.hourlyUptime.length > 0
      ? (() => {
          const parse = (s: string) => new Date(s.includes('T') ? s : `${s.replace(' ', 'T')}Z`);
          const fmt = (d: Date) =>
            d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric' });
          const first = telemetry.hourlyUptime[0];
          const last = telemetry.hourlyUptime[telemetry.hourlyUptime.length - 1];
          return `${fmt(parse(first.timestamp))} - ${fmt(parse(last.timestamp))}`;
        })()
      : '';

  const reasoningEfforts = model.reasoningConfig?.supportedReasoningEfforts ?? [];

  const handleCompareClick = () => {
    if (!isCompared) onToggleCompare(model.id);
    onOpenCompare();
  };

  return (
    <div className="min-h-screen bg-white text-zinc-900 dark:bg-[#07090E] dark:text-[#FCFCFE]">
      {/* Sticky Mini-Header on Scroll */}
      <AnimatePresence>
        {showStickyBar && (
          <motion.div
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -12, opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-x-0 top-14 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-[#07090E]/95"
          >
            <div className="mx-auto flex h-12 max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <ProviderIcon provider={model.provider} size="sm" />
                <span className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {model.name}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleCompareClick}
                  className="hidden h-7 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10 sm:inline-flex"
                >
                  <GitCompare className="h-3.5 w-3.5" />
                  Compare
                </button>
                <button
                  type="button"
                  onClick={() => updateParam('view', 'api')}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <Terminal className="h-3.5 w-3.5" />
                  API
                </button>
                <Link
                  to={`/chat?model=${encodeURIComponent(model.id)}`}
                  className="inline-flex h-7 items-center gap-1.5 rounded-md bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--brand-fg)] hover:opacity-90"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Try this model
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-6 sm:px-6">
        {/* Hero Header */}
        <div ref={heroRef} className="space-y-4">
          {(model.warningMessage || model.promotionMessage) && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{model.warningMessage || model.promotionMessage}</span>
            </div>
          )}

          {/* Title + Action Row */}
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <ProviderIcon provider={model.provider} size="sm" />
                <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-white sm:text-[22px]">
                  {model.name}
                </h1>
                {model.zdr && (
                  <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                    ZDR
                  </span>
                )}
              </div>

              {/* Slug / Actions / Hugging Face row */}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="font-mono">
                  <Link
                    to={`/models?provider=${encodeURIComponent(model.provider)}`}
                    className="underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900 dark:decoration-white/20 dark:hover:text-white"
                  >
                    {model.provider}
                  </Link>
                  <span className="mx-0.5 text-zinc-400">/</span>
                  <span className="text-zinc-700 dark:text-zinc-300">{shortSlug}</span>
                </span>

                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(model.id);
                    setCopiedId(true);
                    setTimeout(() => setCopiedId(false), 1400);
                  }}
                  title="Copy model ID"
                  className="rounded p-1 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  {copiedId ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleFavorite(model.id)}
                  title={isFav ? 'Unpin model' : 'Pin model'}
                  className={`rounded p-1 transition-colors hover:bg-zinc-100 dark:hover:bg-white/10 ${
                    isFav ? 'text-amber-500' : 'hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                </button>

                {model.hfSlug && (
                  <a
                    href={`https://huggingface.co/${model.hfSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
                  >
                    <span aria-hidden="true">🤗</span>
                    Model weights
                    <ExternalLink className="h-3 w-3 text-zinc-400" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => openEditorModal(model)}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/10"
                >
                  <Terminal className="h-3 w-3" />
                  Add to Editor
                </button>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCompareClick}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                  isCompared
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-[var(--brand-border)] dark:bg-[var(--brand-soft)] dark:text-[var(--brand)]'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10'
                }`}
              >
                <GitCompare className="h-3.5 w-3.5" />
                {isCompared ? 'Compared' : 'Compare'}
              </button>

              <button
                type="button"
                onClick={() => updateParam('view', 'api')}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
              >
                <Terminal className="h-3.5 w-3.5" />
                API
              </button>

              <Link
                to={`/chat?model=${encodeURIComponent(model.id)}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--brand)] px-3.5 text-xs font-semibold text-[var(--brand-fg)] transition-opacity hover:opacity-90"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Try this model
              </Link>
            </div>
          </div>

          {/* Summary Description */}
          <div className="max-w-4xl text-[13.5px] leading-relaxed text-zinc-600 dark:text-zinc-300">
            <p className={!descExpanded && descLong ? 'line-clamp-2' : ''}>
              {model.description || 'No description provided for this model.'}
            </p>
            {descLong && (
              <button
                type="button"
                onClick={() => setDescExpanded((e) => !e)}
                className="mt-1 inline-flex items-center gap-0.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                {descExpanded ? 'Show less' : 'Show more'}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${descExpanded ? 'rotate-180' : ''}`}
                />
              </button>
            )}
          </div>

          {/* 4-Card KPI Metadata Strip */}
          <div className="grid grid-cols-2 gap-3 pt-1 lg:grid-cols-4">
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Modalities
              </div>
              <div
                className="mt-2 flex items-center gap-1.5"
                title={`${model.architecture.inputModalities.join(', ')} → ${model.architecture.outputModalities.join(', ')}`}
              >
                <div className="flex items-center gap-1">
                  {model.architecture.inputModalities.map((m) => (
                    <span
                      key={`in-${m}`}
                      className="inline-flex h-5 w-5 items-center justify-center rounded border border-blue-500/30 bg-blue-500/15 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-300"
                    >
                      {formatModalityInitial(m)}
                    </span>
                  ))}
                </div>
                <span className="text-xs text-zinc-400">→</span>
                <div className="flex items-center gap-1">
                  {model.architecture.outputModalities.map((m) => (
                    <span
                      key={`out-${m}`}
                      className="inline-flex h-5 w-5 items-center justify-center rounded border border-blue-500/30 bg-blue-500/15 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-300"
                    >
                      {formatModalityInitial(m)}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                {model.pricing.isFree ? 'Price' : 'In / out price'}
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5 font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-white">
                {model.pricing.isFree ? (
                  'Free'
                ) : (
                  <>
                    <span>
                      {formatPricePerMillion(model.pricing.promptPerMillion).replace('/M', '')} /{' '}
                      {formatPricePerMillion(model.pricing.completionPerMillion).replace('/M', '')}
                    </span>
                    <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                      per 1M
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Context
              </div>
              <div className="mt-1.5 font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-white">
                {formatContextLength(model.contextLength)}
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Released
              </div>
              <div className="mt-1.5 font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-white">
                {releasedShort}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Horizontal Section Strip */}
        <div className="sticky top-14 z-20 -mx-4 mt-6 flex items-center gap-1 overflow-x-auto border-y border-zinc-200 bg-white/95 px-4 py-2 backdrop-blur dark:border-white/10 dark:bg-[#07090E]/95 lg:hidden">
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
                    ? 'bg-[var(--brand-soft)] text-sky-700 dark:text-[var(--brand)]'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {s.label}
              </a>
            );
          })}
        </div>

        {/* 2-Column Main Layout */}
        <div className="mt-8 grid gap-8 lg:grid-cols-[200px_1fr]">
          {/* Left Sticky Section Rail */}
          <aside className="hidden lg:block">
            <nav
              aria-label="Model page sections"
              className="sticky top-28 space-y-1"
            >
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
                        ? 'bg-[var(--brand-soft)] text-sky-700 dark:text-[var(--brand)]'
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

          {/* Right Stacked Sections */}
          <main className="min-w-0 space-y-14">
            {/* A. Providers */}
            <section id="providers" className="scroll-mt-28 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                    <Server className="h-4 w-4 text-zinc-400" />
                    Providers
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {endpoints.length <= 1
                      ? endpoints.length === 1
                        ? 'This model is hosted by one provider. Requests forward directly without routing.'
                        : 'Checking active providers serving this model.'
                      : `Hosted by ${endpoints.length} providers. SwitchAI automatically routes around outages and lets you pick or sort by latency, throughput, or price.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copySectionLink('providers')}
                  className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                  title="Copy link to Providers"
                >
                  {copiedSection === 'providers' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/40 dark:border-white/10 dark:bg-white/[0.015]">
                {/* Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-white/10">
                  <div className="flex flex-wrap items-center gap-2">
                    {variantOptions.length > 0 && (
                      <div className="relative">
                        <select
                          aria-label="Model variant"
                          value={model.id}
                          onChange={(e) => navigate(`/models/${e.target.value}`)}
                          className="h-8 appearance-none rounded-md border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                        >
                          {variantOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-2.5 top-2 h-4 w-4 text-zinc-400" />
                      </div>
                    )}

                    {reasoningEfforts.length > 0 && (
                      <span
                        className="inline-flex min-h-8 flex-wrap items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] text-zinc-600 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-300 sm:text-xs"
                        title={`Default effort: ${model.reasoningConfig?.defaultReasoningEffort ?? 'auto'}`}
                      >
                        + Reasoning:{' '}
                        <span className="font-mono text-[11px] text-zinc-900 dark:text-zinc-100">
                          {reasoningEfforts.join(' · ')}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Percentile Radio Group */}
                  <div className="flex items-center gap-2">
                    <span className="hidden text-[11px] text-zinc-500 dark:text-zinc-400 sm:inline">
                      Latency / throughput
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Latency and throughput percentile"
                      className="inline-flex rounded-md border border-zinc-200 bg-white p-0.5 dark:border-white/10 dark:bg-[#111622]"
                    >
                      {PERCENTILE_KEYS.map((p) => {
                        const active = percentile === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => updateParam('percentile', p === 'p50' ? null : p)}
                            className={`rounded px-2 py-1 font-mono text-[11px] font-medium uppercase transition-colors ${
                              active
                                ? 'bg-[var(--brand-soft)] text-sky-700 dark:text-[var(--brand)]'
                                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                            }`}
                          >
                            {p}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Providers Table */}
                {sortedEndpoints.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-200 text-[11px] font-medium text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                        <tr>
                          <SortableTh
                            label="Provider"
                            col="provider"
                            sort={providerSort}
                            onSort={toggleSort}
                          />
                          <SortableTh
                            label="Input /M"
                            col="input"
                            sort={providerSort}
                            onSort={toggleSort}
                            align="right"
                          />
                          <SortableTh
                            label="Output /M"
                            col="output"
                            sort={providerSort}
                            onSort={toggleSort}
                            align="right"
                          />
                          {showCacheReadCol && (
                            <SortableTh
                              label="Cache read /M"
                              col="cache"
                              sort={providerSort}
                              onSort={toggleSort}
                              align="right"
                            />
                          )}
                          <SortableTh
                            label="Latency"
                            col="latency"
                            sort={providerSort}
                            onSort={toggleSort}
                            align="right"
                          />
                          <SortableTh
                            label="Throughput"
                            col="throughput"
                            sort={providerSort}
                            onSort={toggleSort}
                            align="right"
                          />
                          <SortableTh
                            label="Uptime"
                            col="uptime"
                            sort={providerSort}
                            onSort={toggleSort}
                            align="right"
                          />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-white/[0.06]">
                        {sortedEndpoints.map((ep) => {
                          const trains = Boolean(
                            ep.dataPolicy.training || ep.dataPolicy.trainingOpenRouter,
                          );
                          const isPrivate = !trains && !ep.dataPolicy.retainsPrompts;
                          const lat = getEpLatency(ep, percentile);
                          const tps = getEpThroughput(ep, percentile);
                          const upPct = computeProviderUptimePct(
                            telemetry?.providerDailyUptime[ep.id],
                          );
                          return (
                            <tr
                              key={ep.id}
                              onClick={() => updateParam('endpoint', ep.id)}
                              className="cursor-pointer transition-colors hover:bg-zinc-100/80 dark:hover:bg-white/[0.04]"
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2.5">
                                  {ep.providerIconUrl ? (
                                    <img
                                      src={ep.providerIconUrl}
                                      alt={ep.providerDisplayName}
                                      className="h-5 w-5 rounded bg-white object-contain"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                      }}
                                    />
                                  ) : (
                                    <ProviderIcon provider={ep.providerName} size="sm" />
                                  )}
                                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                    {ep.providerDisplayName}
                                  </span>
                                  {ep.quantization && (
                                    <span className="hidden rounded border border-zinc-200 px-1 py-0.5 font-mono text-[10px] uppercase text-zinc-500 dark:border-white/10 dark:text-zinc-400 sm:inline">
                                      {ep.quantization}
                                    </span>
                                  )}
                                  {trains ? (
                                    <span
                                      title="Trains: this provider may use prompts for training and may retain prompt data."
                                      className="text-rose-500"
                                    >
                                      <ShieldAlert className="h-3.5 w-3.5" />
                                    </span>
                                  ) : isPrivate ? (
                                    <span
                                      title={
                                        ep.isZdr
                                          ? 'Verified Zero Data Retention: prompts are not retained or used for training.'
                                          : 'Private: provider reports no prompt training or retention.'
                                      }
                                      className="text-emerald-500"
                                    >
                                      <ShieldCheck className="h-3.5 w-3.5" />
                                    </span>
                                  ) : null}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                                {ep.isFree ? 'Free' : formatPricePerMillion(ep.promptPerMillion).replace('/M', '')}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                                {ep.isFree ? 'Free' : formatPricePerMillion(ep.completionPerMillion).replace('/M', '')}
                              </td>
                              {showCacheReadCol && (
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                                  {ep.cacheReadPerMillion > 0
                                    ? formatPricePerMillion(ep.cacheReadPerMillion).replace('/M', '')
                                    : '—'}
                                </td>
                              )}
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                                {formatLatencyCompact(lat)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                                {formatTps(tps)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  {upPct !== null && (
                                    <div className="hidden w-12 sm:block">
                                      <div className="flex h-3 gap-[2px]">
                                        {[0, 1, 2, 3, 4].map((slot) => (
                                          <span
                                            key={slot}
                                            className={`flex-1 rounded-[1px] ${
                                              upPct >= 99
                                                ? 'bg-emerald-500'
                                                : upPct >= 95
                                                  ? 'bg-amber-400'
                                                  : 'bg-rose-500'
                                            }`}
                                          />
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                  <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                                    {upPct !== null ? `${upPct.toFixed(2)}%` : '—'}
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    {telemetryLoading
                      ? 'Loading live provider endpoints...'
                      : 'No per-provider endpoint telemetry available for this model.'}
                  </div>
                )}
              </div>

              {/* Compact Prompt Cost Estimator Toggle */}
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/40 px-4 py-2.5 dark:border-white/10 dark:bg-white/[0.015]">
                <button
                  type="button"
                  onClick={() => setShowEstimator((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  <span>Prompt Cost Estimator</span>
                  <span className="inline-flex items-center gap-2 font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {estimatedCost === 0 ? '$0.00' : `$${estimatedCost.toFixed(6)}`}
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${showEstimator ? 'rotate-180' : ''}`}
                    />
                  </span>
                </button>
                {showEstimator && (
                  <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-zinc-200 pt-3 text-xs dark:border-white/10">
                    <label className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                      <span>Input tokens</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={inputTokens}
                        onChange={(e) => setInputTokens(Math.max(0, Number(e.target.value)))}
                        className="h-7 w-24 rounded border border-zinc-200 bg-white px-2 font-mono tabular-nums text-zinc-900 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                      <span>Output tokens</span>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={outputTokens}
                        onChange={(e) => setOutputTokens(Math.max(0, Number(e.target.value)))}
                        className="h-7 w-24 rounded border border-zinc-200 bg-white px-2 font-mono tabular-nums text-zinc-900 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                      />
                    </label>
                    <span className="ml-auto font-mono text-sm font-semibold tabular-nums text-zinc-900 dark:text-white">
                      {estimatedCost === 0 ? '$0.00' : `$${estimatedCost.toFixed(6)}`}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* B. Benchmarks (only when real benchmark data exists) */}
            {hasBenchmarks && (
              <section id="benchmarks" className="scroll-mt-28 space-y-4">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                    <Award className="h-4 w-4 text-zinc-400" />
                    Benchmarks
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Evaluation indices indexed by SwitchAI (Artificial Analysis &amp; arena scores).
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(model.benchmarks?.aa ?? {})
                    .filter(([, v]) => typeof v === 'number')
                    .map(([k, v]) => (
                      <div
                        key={`aa-${k}`}
                        className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-white/10 dark:bg-white/[0.02]"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-zinc-600 dark:text-zinc-300">
                            {humanizeKey(k)}
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                            {v}
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-[var(--brand)]"
                            style={{ width: `${Math.min(100, Math.max(2, Number(v)))}%` }}
                          />
                        </div>
                        <div className="mt-1 text-[10px] text-zinc-400">Artificial Analysis</div>
                      </div>
                    ))}

                  {typeof model.benchmarks?.da?.defaultElo === 'number' && (
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        Design Arena Elo
                      </div>
                      <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-zinc-900 dark:text-white">
                        {Math.round(model.benchmarks.da.defaultElo)}
                      </div>
                    </div>
                  )}

                  {Object.entries(model.benchmarks?.da?.eloByCategory ?? {}).map(([cat, elo]) => (
                    <div
                      key={`da-${cat}`}
                      className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-white/10 dark:bg-white/[0.02]"
                    >
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        Arena · {humanizeKey(cat)}
                      </div>
                      <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-zinc-900 dark:text-white">
                        {Math.round(elo)}
                      </div>
                    </div>
                  ))}

                  {telemetry?.benchmarkScores.map((s) => (
                    <div
                      key={`score-${s.name}`}
                      className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-3.5 dark:border-white/10 dark:bg-white/[0.02]"
                    >
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">{s.name}</div>
                      <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-zinc-900 dark:text-white">
                        {s.score}
                        {s.unit ? ` ${s.unit}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* C. Performance */}
            <section id="performance" className="scroll-mt-28 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                    <Zap className="h-4 w-4 text-zinc-400" />
                    Performance
                  </h2>
                  <p className="mt-1 max-w-3xl text-xs text-zinc-500 dark:text-zinc-400">
                    Throughput is how fast the model writes (tokens per second — higher is better).
                    Latency is total round-trip time (lower is better).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copySectionLink('performance')}
                  className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                  title="Copy link to Performance"
                >
                  {copiedSection === 'performance' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {/* 2 Summary KPI Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3.5 dark:border-white/10 dark:bg-white/[0.02]">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Throughput
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-zinc-900 dark:text-white">
                    {bestThroughput !== null ? `${Math.round(bestThroughput)} tok/s` : '—'}
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {percentile.toUpperCase()}, best across providers
                  </div>
                </div>
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3.5 dark:border-white/10 dark:bg-white/[0.02]">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Latency
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-zinc-900 dark:text-white">
                    {formatLatencySec(bestLatency)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {percentile.toUpperCase()}, best provider
                  </div>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-3 text-zinc-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-300">
                    All locations
                    {telemetry?.topColos && telemetry.topColos.length > 0 && (
                      <span className="ml-1 font-mono text-[10px] text-zinc-400">
                        ({telemetry.topColos.slice(0, 4).join(', ')})
                      </span>
                    )}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {reasoningEfforts.length > 0 && (
                    <div className="relative flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                      <span>Reasoning effort</span>
                      <select
                        aria-label="Filter charts by reasoning effort"
                        value={reasoningFilter}
                        onChange={(e) => handlePerfFilterChange(timeRange, e.target.value)}
                        className="h-8 appearance-none rounded-md border border-zinc-200 bg-white pl-2.5 pr-7 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                      >
                        <option value="all">All</option>
                        {reasoningEfforts.map((eff) => (
                          <option key={eff} value={eff}>
                            {formatVariantLabel(eff)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2 top-2 h-4 w-4 text-zinc-400" />
                    </div>
                  )}

                  <div className="relative">
                    <select
                      aria-label="Performance timeframe"
                      value={timeRange}
                      onChange={(e) =>
                        handlePerfFilterChange(e.target.value as '3d' | '1w', reasoningFilter)
                      }
                      className="h-8 appearance-none rounded-md border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                    >
                      <option value="3d">3 days</option>
                      <option value="1w">1 week</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-2 h-4 w-4 text-zinc-400" />
                  </div>
                </div>
              </div>

              {/* 6-Card 3x2 Telemetry Chart Grid */}
              <div
                className={`grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3 ${
                  perfRefreshing ? 'opacity-65 transition-opacity' : ''
                }`}
              >
                <PercentileChartCard
                  title="Throughput"
                  data={telemetry?.throughputSeries ?? []}
                  palette="throughput"
                  loading={telemetryLoading}
                  formatValue={(v) => `${Math.round(v)} tok/s`}
                  onExpand={() =>
                    setExpandedChart({
                      kind: 'percentile',
                      title: 'Throughput percentiles on SwitchAI',
                      unitLabel: 'Throughput (tok/s)',
                      palette: 'throughput',
                      data: telemetry?.throughputSeries ?? [],
                      formatValue: (v) => `${Math.round(v)} tok/s`,
                      formatCell: (v) => `${Math.round(v)} tok/s`,
                    })
                  }
                />

                <PercentileChartCard
                  title="Latency"
                  data={telemetry?.latencySeries ?? []}
                  palette="latency"
                  loading={telemetryLoading}
                  formatValue={(v) => `${(v / 1000).toFixed(2)} s`}
                  onExpand={() =>
                    setExpandedChart({
                      kind: 'percentile',
                      title: 'Latency percentiles on SwitchAI',
                      unitLabel: 'Latency (s)',
                      palette: 'latency',
                      data: telemetry?.latencySeries ?? [],
                      formatValue: (v) => `${(v / 1000).toFixed(2)} s`,
                      formatCell: (v) => `${(v / 1000).toFixed(2)} s`,
                    })
                  }
                />

                <PercentileChartCard
                  title="E2E latency"
                  data={telemetry?.latencyE2eSeries ?? []}
                  palette="latency"
                  loading={telemetryLoading}
                  formatValue={(v) => `${(v / 1000).toFixed(2)} s`}
                  onExpand={() =>
                    setExpandedChart({
                      kind: 'percentile',
                      title: 'End-to-End Latency percentiles on SwitchAI',
                      unitLabel: 'E2E latency (s)',
                      palette: 'latency',
                      data: telemetry?.latencyE2eSeries ?? [],
                      formatValue: (v) => `${(v / 1000).toFixed(2)} s`,
                      formatCell: (v) => `${(v / 1000).toFixed(2)} s`,
                    })
                  }
                />

                <ProviderChartCard
                  title="Tool call error rate"
                  data={telemetry?.toolErrorSeries ?? []}
                  series={toolErrSeriesMeta}
                  loading={telemetryLoading}
                  formatValue={(v) => `${v.toFixed(2)} %`}
                  onExpand={() =>
                    setExpandedChart({
                      kind: 'provider',
                      title: 'Tool Call Error Rate by Provider',
                      unitLabel: 'Error rate (%)',
                      data: telemetry?.toolErrorSeries ?? [],
                      series: toolErrSeriesMeta,
                      formatValue: (v) => `${v.toFixed(2)} %`,
                      formatCell: (v) => `${v.toFixed(2)} %`,
                    })
                  }
                />

                <ProviderChartCard
                  title="Structured output error rate"
                  data={telemetry?.structuredErrorSeries ?? []}
                  series={structErrSeriesMeta}
                  loading={telemetryLoading}
                  formatValue={(v) => `${v.toFixed(2)} %`}
                  onExpand={() =>
                    setExpandedChart({
                      kind: 'provider',
                      title: 'Structured Output Error Rate by Provider',
                      unitLabel: 'Error rate (%)',
                      data: telemetry?.structuredErrorSeries ?? [],
                      series: structErrSeriesMeta,
                      formatValue: (v) => `${v.toFixed(2)} %`,
                      formatCell: (v) => `${v.toFixed(2)} %`,
                    })
                  }
                />

                <ProviderChartCard
                  title="Cache hit rate"
                  data={telemetry?.cacheHitSeries ?? []}
                  series={cacheHitSeriesMeta}
                  loading={telemetryLoading}
                  formatValue={(v) => `${v.toFixed(2)} %`}
                  onExpand={() =>
                    setExpandedChart({
                      kind: 'provider',
                      title: 'Cache Hit Rate by Provider',
                      unitLabel: 'Cache hit rate (%)',
                      data: telemetry?.cacheHitSeries ?? [],
                      series: cacheHitSeriesMeta,
                      formatValue: (v) => `${v.toFixed(2)} %`,
                      formatCell: (v) => `${v.toFixed(2)} %`,
                    })
                  }
                />
              </div>
            </section>

            {/* D. Uptime */}
            <section id="uptime" className="scroll-mt-28 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                    <ActivityIcon className="h-4 w-4 text-zinc-400" />
                    Uptime
                  </h2>
                  <p className="mt-1 max-w-3xl text-xs text-zinc-500 dark:text-zinc-400">
                    Uptime is the percentage of the past 3 days that at least one provider was
                    responding to requests. Availability is the percentage of time that inference
                    was successfully served.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copySectionLink('uptime')}
                  className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
                  title="Copy link to Uptime"
                >
                  {copiedSection === 'uptime' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3.5 dark:border-white/10 dark:bg-white/[0.02]">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Uptime (3d)
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatPct(telemetry?.uptime3d)}
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    The model was reachable. Request routed to a provider.
                  </p>
                </div>

                <div className="rounded-lg border border-zinc-200 bg-zinc-50/50 px-4 py-3.5 dark:border-white/10 dark:bg-white/[0.02]">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Availability (3d)
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-zinc-900 dark:text-white">
                    {formatPct(telemetry?.availability3d)}
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    The model returned inference from any provider. Errors and empty responses count against it.
                  </p>
                </div>
              </div>

              {/* 3-day 72-block hourly bar */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-5 dark:border-white/10 dark:bg-white/[0.015]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Availability over the last 3 days
                    </h3>
                    {uptimeRangeStr && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{uptimeRangeStr}</p>
                    )}
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    Availability {formatPct(telemetry?.availability3d)}
                  </span>
                </div>
                {telemetryLoading && !telemetry ? (
                  <div className="h-10 rounded skeleton-shimmer" />
                ) : (
                  <AvailabilityBlockBar
                    buckets={telemetry?.hourlyUptime ?? []}
                    mode="availability"
                  />
                )}
              </div>

              {/* 24-hour bucket line chart */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-5 dark:border-white/10 dark:bg-white/[0.015]">
                <h3 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Availability over the last 24 hours
                </h3>
                {telemetryLoading && !telemetry ? (
                  <div className="h-52 rounded skeleton-shimmer" />
                ) : (
                  <AvailabilityLineChart buckets={telemetry?.uptimeBuckets ?? []} />
                )}
                <div className="mt-3 flex items-center justify-between border-t border-zinc-200 pt-3 text-xs dark:border-white/10">
                  <span className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    SwitchAI Availability
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {formatPct(telemetry?.recentAvailability)}
                  </span>
                </div>
              </div>

              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                When an error occurs in an upstream provider, SwitchAI recovers by routing to
                another healthy provider. Inspect per-provider uptime via the{' '}
                <a
                  href="https://openrouter.ai/docs/api/reference/list-endpoints-for-a-model"
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900 dark:decoration-white/25 dark:hover:text-white"
                >
                  Endpoints API
                </a>{' '}
                or configure{' '}
                <a
                  href="https://openrouter.ai/docs/guides/routing/provider-selection"
                  target="_blank"
                  rel="noreferrer"
                  className="underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900 dark:decoration-white/25 dark:hover:text-white"
                >
                  load balancing and provider routing options
                </a>
                .
              </p>
            </section>

            {/* E. Apps */}
            <section id="apps" className="scroll-mt-28 space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                  <LayoutGrid className="h-4 w-4 text-zinc-400" />
                  Apps
                </h2>
                <p className="mt-1 max-w-3xl text-xs text-zinc-500 dark:text-zinc-400">
                  Public apps that send the most traffic to this model. Good signal for real
                  production workloads and best-suited use cases.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
                {/* Left: Top 5 Apps List */}
                <div className="space-y-2.5">
                  {telemetryLoading && !telemetry ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-14 rounded-lg skeleton-shimmer" />
                    ))
                  ) : telemetry?.topApps && telemetry.topApps.length > 0 ? (
                    telemetry.topApps.map((app) => (
                      <a
                        key={app.id}
                        href={app.url || '/apps'}
                        target={app.url ? '_blank' : undefined}
                        rel={app.url ? 'noreferrer' : undefined}
                        className="flex items-center gap-3 rounded-lg border border-transparent px-2.5 py-2 transition-colors hover:border-zinc-200 hover:bg-zinc-50 dark:hover:border-white/10 dark:hover:bg-white/[0.03]"
                      >
                        <span className="w-5 shrink-0 font-mono text-xs text-zinc-400">
                          {app.rank}.
                        </span>
                        <AppIcon
                          src={app.iconUrl}
                          title={app.title}
                          className={app.iconClassName}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              {app.title}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          </div>
                          {app.isNew ? (
                            <span className="text-[11px] text-zinc-400">new</span>
                          ) : (
                            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                              {app.description}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                          {formatTokensCompact(app.totalTokens)} tokens
                        </span>
                      </a>
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-400 dark:border-white/10">
                      No public app leaderboard data available for this model yet.
                    </div>
                  )}
                </div>

                {/* Right: Stacked Daily Bar Chart */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 dark:border-white/10 dark:bg-white/[0.015]">
                  {telemetryLoading && !telemetry ? (
                    <div className="h-56 rounded skeleton-shimmer" />
                  ) : (
                    <>
                      <StackedBarChart
                        data={appsChartData.bars}
                        series={[
                          { key: 'topApps', label: 'Top 5 Apps', color: '#3B82F6' },
                          { key: 'rest', label: 'Rest of network', color: '#64748B' },
                        ]}
                        hiddenKeys={hiddenAppsSeries}
                        height={210}
                      />
                      {appsChartData.bars.length > 0 && (
                        <div className="mt-3 space-y-1.5 border-t border-zinc-200 pt-3 text-xs dark:border-white/10">
                          {[
                            {
                              key: 'rest',
                              label: 'Rest of network',
                              color: '#64748B',
                              val: appsChartData.latestRest,
                            },
                            {
                              key: 'topApps',
                              label: 'Top 5 Apps',
                              color: '#3B82F6',
                              val: appsChartData.latestTop,
                            },
                          ].map((item) => {
                            const off = hiddenAppsSeries.has(item.key);
                            return (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() =>
                                  setHiddenAppsSeries((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(item.key)) next.delete(item.key);
                                    else next.add(item.key);
                                    return next;
                                  })
                                }
                                className={`flex w-full items-center justify-between rounded px-1.5 py-1 transition-opacity hover:bg-zinc-100 dark:hover:bg-white/[0.04] ${
                                  off ? 'opacity-40' : ''
                                }`}
                              >
                                <span className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full"
                                    style={{ backgroundColor: item.color }}
                                  />
                                  {item.label}
                                </span>
                                <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                                  {formatTokensCompact(item.val)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </section>

            {/* F. Activity */}
            <section id="activity" className="scroll-mt-28 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                    <BarChart3 className="h-4 w-4 text-zinc-400" />
                    Activity
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Token volume and request traffic to this model over time.
                  </p>
                </div>

                <div className="relative">
                  <select
                    aria-label="Activity metric"
                    value={activityMode}
                    onChange={(e) => setActivityMode(e.target.value as ActivityMode)}
                    className="h-8 appearance-none rounded-md border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-800 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-100"
                  >
                    <option value="tokens">Tokens</option>
                    <option value="requests">Requests</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-2 h-4 w-4 text-zinc-400" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 rounded-xl border border-zinc-200 bg-zinc-50/40 p-5 dark:border-white/10 dark:bg-white/[0.015] lg:grid-cols-[1fr_240px]">
                <div>
                  {telemetryLoading && !telemetry ? (
                    <div className="h-60 rounded skeleton-shimmer" />
                  ) : (
                    <StackedBarChart
                      data={activityData.bars}
                      series={
                        activityMode === 'tokens'
                          ? [
                              { key: 'prompt', label: 'Prompt', color: '#3B82F6' },
                              { key: 'reasoning', label: 'Reasoning', color: '#F43F5E' },
                              { key: 'completion', label: 'Completion', color: '#A855F7' },
                            ]
                          : [{ key: 'requests', label: 'Requests', color: '#22D3EE' }]
                      }
                      hiddenKeys={hiddenActivitySeries}
                      valueFormatter={
                        activityMode === 'tokens'
                          ? formatTokensCompact
                          : (v) => formatTokensCompact(v)
                      }
                      height={240}
                    />
                  )}
                </div>

                <div className="flex flex-col justify-center space-y-3 text-xs">
                  {activityMode === 'tokens' ? (
                    <>
                      {[
                        {
                          key: 'prompt',
                          label: 'Prompt',
                          color: '#3B82F6',
                          total: activityData.promptTotal,
                        },
                        {
                          key: 'reasoning',
                          label: 'Reasoning',
                          color: '#F43F5E',
                          total: activityData.reasoningTotal,
                        },
                        {
                          key: 'completion',
                          label: 'Completion',
                          color: '#A855F7',
                          total: activityData.completionOnlyTotal,
                        },
                      ].map((row) => {
                        const off = hiddenActivitySeries.has(row.key);
                        return (
                          <button
                            key={row.key}
                            type="button"
                            onClick={() =>
                              setHiddenActivitySeries((prev) => {
                                const next = new Set(prev);
                                if (next.has(row.key)) next.delete(row.key);
                                else next.add(row.key);
                                return next;
                              })
                            }
                            className={`flex w-full items-center justify-between rounded px-1.5 py-1 transition-opacity hover:bg-zinc-100 dark:hover:bg-white/[0.04] ${
                              off ? 'opacity-40' : ''
                            }`}
                          >
                            <span className="flex items-center gap-2 font-medium text-zinc-800 dark:text-zinc-200">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: row.color }}
                              />
                              {row.label}
                            </span>
                            <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                              {formatTokensCompact(row.total)}
                            </span>
                          </button>
                        );
                      })}
                      <p className="pt-2 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                        Prompt tokens measure input size. Reasoning tokens show internal thinking
                        before a response. Completion tokens reflect final output length.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between px-1.5">
                        <span className="flex items-center gap-2 font-medium text-zinc-800 dark:text-zinc-200">
                          <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand)]" />
                          Requests
                        </span>
                        <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {formatTokensCompact(activityData.requestTotal)}
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                        Total API requests routed to this model per UTC day. Diagonal hatch marks
                        projected volume for the current incomplete day.
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Technical Metadata Strip */}
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-200 bg-zinc-50/40 p-4 text-xs dark:border-white/10 dark:bg-white/[0.015] sm:grid-cols-4">
                <div>
                  <div className="text-zinc-500 dark:text-zinc-400">Canonical slug</div>
                  <div className="mt-1 truncate font-mono text-zinc-900 dark:text-zinc-100" title={model.canonicalSlug}>
                    {model.canonicalSlug}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 dark:text-zinc-400">Tokenizer</div>
                  <div className="mt-1 font-mono text-zinc-900 dark:text-zinc-100">
                    {model.architecture.tokenizer}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 dark:text-zinc-400">Knowledge cutoff</div>
                  <div className="mt-1 font-mono text-zinc-900 dark:text-zinc-100">
                    {model.knowledgeCutoff || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 dark:text-zinc-400">Moderation</div>
                  <div className="mt-1 font-mono text-zinc-900 dark:text-zinc-100">
                    {model.topProvider.isModerated ? 'Moderated' : 'Unmoderated'}
                  </div>
                </div>
              </div>

              {model.topCategories && model.topCategories.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">Category ranks:</span>
                  {model.topCategories.map((c) => (
                    <span
                      key={c.category}
                      className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-300"
                    >
                      #{c.rank} {c.category}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* G. FAQ */}
            <section id="faq" className="scroll-mt-28 space-y-4">
              <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                <HelpCircle className="h-4 w-4 text-zinc-400" />
                Frequently asked questions
              </h2>

              <div className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 dark:divide-white/10 dark:border-white/10">
                {faqs.map((item, idx) => {
                  const open = openFaqIndices.has(idx);
                  return (
                    <div key={item.q}>
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() =>
                          setOpenFaqIndices((prev) => {
                            const next = new Set(prev);
                            if (next.has(idx)) next.delete(idx);
                            else next.add(idx);
                            return next;
                          })
                        }
                        className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-white/[0.03]"
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${
                            open ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {open && (
                        <div className="px-4 pb-4 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* H. Explore more models */}
            <section id="explore" className="scroll-mt-28 space-y-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-white">
                <Compass className="h-4 w-4 text-zinc-400" />
                Explore more models
              </h2>

              <div className="flex flex-wrap gap-2.5">
                <Link
                  to="/models?free=true"
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-100 dark:hover:bg-white/[0.07]"
                >
                  <span>Free AI Models</span>
                  <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                    Collection
                  </span>
                </Link>
                <Link
                  to="/models"
                  className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-100 dark:hover:bg-white/[0.07]"
                >
                  <span>All AI Models</span>
                  <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                    Catalog
                  </span>
                </Link>
              </div>

              {telemetry?.authorModels && telemetry.authorModels.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      More models from{' '}
                      <Link
                        to={`/models?provider=${encodeURIComponent(model.provider)}`}
                        className="underline decoration-zinc-300 underline-offset-2 hover:text-[var(--brand)] dark:decoration-white/25"
                      >
                        {authorLabel}
                      </Link>
                    </h3>
                    {telemetry.authorModels.length > 3 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Previous slide"
                          onClick={() => carouselRef.current?.scrollBy({ left: -320, behavior: 'smooth' })}
                          className="rounded-md border border-zinc-200 p-1 text-zinc-500 hover:bg-zinc-100 dark:border-white/10 dark:hover:bg-white/10"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Next slide"
                          onClick={() => carouselRef.current?.scrollBy({ left: 320, behavior: 'smooth' })}
                          className="rounded-md border border-zinc-200 p-1 text-zinc-500 hover:bg-zinc-100 dark:border-white/10 dark:hover:bg-white/10"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div
                    ref={carouselRef}
                    className="grid auto-cols-[minmax(260px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2"
                  >
                    {telemetry.authorModels.map((am) => (
                      <Link
                        key={am.variantSlug}
                        to={`/models/${am.variantSlug}`}
                        className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/20 dark:hover:bg-white/[0.04]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {am.shortName}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                            {am.description || am.name}
                          </p>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span className="capitalize">
                            {am.outputModalities.join(', ')}
                          </span>
                          <span>·</span>
                          <span>{formatContextLength(am.contextLength)} context</span>
                          {(am.isFree || am.promptPerMillion > 0 || am.completionPerMillion > 0) && (
                            <>
                              <span>·</span>
                              <span className={am.isFree ? 'text-emerald-600 dark:text-emerald-400' : ''}>
                                {am.isFree
                                  ? 'Free'
                                  : `${formatPricePerMillion(am.promptPerMillion).replace('/M', '')} / ${formatPricePerMillion(am.completionPerMillion).replace('/M', '')}`}
                              </span>
                            </>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </main>
        </div>
      </div>

      {/* Floating Scroll to Top */}
      {showStickyBar && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          className="fixed bottom-6 right-6 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white/90 text-zinc-700 shadow-lg backdrop-blur transition-colors hover:bg-zinc-100 dark:border-white/15 dark:bg-[#14171A]/90 dark:text-zinc-200 dark:hover:bg-white/15"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}

      {/* Provider Details Slide-Over Drawer */}
      <ProviderDetailDrawer
        model={model}
        endpoints={endpoints}
        selectedId={selectedEndpointId}
        percentile={percentile}
        hourlyUptime={telemetry?.hourlyUptime ?? []}
        providerDailyUptime={telemetry?.providerDailyUptime ?? {}}
        activity={telemetry?.activity ?? []}
        onClose={() => updateParam('endpoint', null)}
        onSelectEndpoint={(id) => updateParam('endpoint', id)}
      />

      {/* API Quickstart Slide-Over Drawer */}
      <ApiDrawer
        open={apiDrawerOpen}
        model={model}
        endpoints={endpoints}
        onClose={() => updateParam('view', null)}
      />

      {/* Expand Chart Modal */}
      <ChartExpandModal
        config={expandedChart}
        onClose={() => setExpandedChart(null)}
      />
    </div>
  );
}

function SortableTh({
  label,
  col,
  sort,
  onSort,
  align = 'left',
}: {
  label: string;
  col: ProviderSortCol;
  sort: { col: ProviderSortCol; dir: 'asc' | 'desc' };
  onSort: (col: ProviderSortCol) => void;
  align?: 'left' | 'right';
}) {
  const active = sort.col === col;
  return (
    <th className={`px-4 py-2.5 ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={() => onSort(col)}
        className={`inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <span>{label}</span>
        {active ? (
          sort.dir === 'asc' ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 opacity-35" />
        )}
      </button>
    </th>
  );
}

function PercentileChartCard({
  title,
  data,
  palette,
  loading,
  formatValue,
  onExpand,
}: {
  title: string;
  data: PercentilePoint[];
  palette: 'throughput' | 'latency';
  loading: boolean;
  formatValue: (v: number) => string;
  onExpand: () => void;
}) {
  const [hidden, setHidden] = useState<Set<PercentileKey>>(new Set());
  const colors = palette === 'throughput' ? THROUGHPUT_COLORS : LATENCY_COLORS;

  return (
    <div className="flex flex-col rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 dark:border-white/10 dark:bg-white/[0.015]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {title}
        </h3>
        <button
          type="button"
          onClick={onExpand}
          aria-label={`Expand ${title} chart`}
          className="rounded p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-800 dark:hover:bg-white/10 dark:hover:text-zinc-100"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {loading && data.length === 0 ? (
        <div className="h-[148px] rounded skeleton-shimmer" />
      ) : (
        <PercentileLineChart
          data={data}
          colors={colors}
          formatValue={formatValue}
          height={148}
          hiddenKeys={hidden}
        />
      )}

      <div className="mt-3 space-y-1 text-[11px]">
        {PERCENTILE_KEYS.map((key) => {
          const avg = avgPercentile(data, key);
          const off = hidden.has(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() =>
                setHidden((prev) => {
                  const next = new Set(prev);
                  if (next.has(key)) next.delete(key);
                  else next.add(key);
                  return next;
                })
              }
              className={`flex w-full items-center justify-between rounded px-1 py-0.5 transition-opacity hover:bg-zinc-100 dark:hover:bg-white/[0.04] ${
                off ? 'opacity-35' : ''
              }`}
            >
              <span className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: colors[key] }}
                />
                {key.toUpperCase()}
              </span>
              <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                Avg <span className="text-zinc-800 dark:text-zinc-200">{avg === null ? '—' : formatValue(avg)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ProviderChartCard({
  title,
  data,
  series,
  loading,
  formatValue,
  onExpand,
}: {
  title: string;
  data: ProviderSeriesPoint[];
  series: ProviderLineSeries[];
  loading: boolean;
  formatValue: (v: number) => string;
  onExpand: () => void;
}) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  return (
    <div className="flex flex-col rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 dark:border-white/10 dark:bg-white/[0.015]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {title}
        </h3>
        <button
          type="button"
          onClick={onExpand}
          aria-label={`Expand ${title} chart`}
          className="rounded p-1 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-800 dark:hover:bg-white/10 dark:hover:text-zinc-100"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {loading && data.length === 0 ? (
        <div className="h-[148px] rounded skeleton-shimmer" />
      ) : (
        <ProviderLineChart
          data={data}
          series={series}
          formatValue={formatValue}
          height={148}
          hiddenIds={hidden}
        />
      )}

      <div className="mt-3 space-y-1 text-[11px]">
        {series.slice(0, 5).map((s) => {
          const avg = avgSeries(data, s.id);
          const off = hidden.has(s.id);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() =>
                setHidden((prev) => {
                  const next = new Set(prev);
                  if (next.has(s.id)) next.delete(s.id);
                  else next.add(s.id);
                  return next;
                })
              }
              className={`flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 transition-opacity hover:bg-zinc-100 dark:hover:bg-white/[0.04] ${
                off ? 'opacity-35' : ''
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span className="truncate">{s.label}</span>
              </span>
              <span className="shrink-0 font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                Avg <span className="text-zinc-800 dark:text-zinc-200">{avg === null ? '—' : formatValue(avg)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
