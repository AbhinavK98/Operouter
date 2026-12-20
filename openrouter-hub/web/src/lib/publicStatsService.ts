import type {
  ActivityPoint,
  AuthorModelSummary,
  BenchmarkScoreItem,
  CatalogEnrichmentPayload,
  HourlyUptimeBucket,
  ModelBenchmarks,
  ModelCategoryRank,
  ModelDetailTelemetry,
  ModelEnrichment,
  PercentilePoint,
  PerformanceSeriesBundle,
  ProviderDailyUptime,
  ProviderSeriesPoint,
  ReasoningConfig,
  RichEndpointStat,
  TopAppItem,
  UptimeBucket,
} from '../types/catalog';

const PUBLIC_API_BASE = 'https://openrouter.ai/api/frontend/v1/public';
const ENRICHMENT_TTL_MS = 5 * 60_000;

interface RawFindEndpoint {
  id?: string;
  model_variant_slug?: string;
  model_variant_permaslug?: string;
  variant?: string | null;
  limit_rpm?: number | null;
  limit_rpd?: number | null;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  is_free?: boolean;
}

interface RawReasoningConfig {
  is_mandatory_reasoning?: boolean;
  supports_reasoning_effort?: boolean;
  supports_reasoning_max_tokens?: boolean;
  supported_reasoning_efforts?: string[];
  default_reasoning_effort?: string | null;
  reasoning_return_mechanism?: string | null;
}

interface RawFindModel {
  slug?: string;
  permaslug?: string;
  short_name?: string;
  name?: string;
  description?: string;
  author?: string;
  author_display_name?: string | null;
  group?: string | null;
  hf_slug?: string | null;
  knowledge_cutoff?: string | null;
  context_length?: number;
  created_at?: string | null;
  updated_at?: string | null;
  input_modalities?: string[];
  output_modalities?: string[];
  warning_message?: string | null;
  promotion_message?: string | null;
  quick_start_example_type?: string | null;
  supports_reasoning?: boolean;
  reasoning_config?: RawReasoningConfig | null;
  default_parameters?: Record<string, number | string | boolean | null> | null;
  limit_rpm?: number | null;
  limit_rpd?: number | null;
  endpoint?: RawFindEndpoint | null;
}

interface RawFindAnalytics {
  total_prompt_tokens?: number | string;
  total_completion_tokens?: number | string;
  total_native_tokens_reasoning?: number | string;
  total_native_tokens_cached?: number | string;
  count?: number | string;
}

interface RawFindCategory {
  category?: string;
  rank?: number;
  volume?: number;
}

interface RawEndpointPerf {
  p50_latency?: number | string | null;
  p50_throughput?: number | string | null;
}

interface RawBenchmarkEntry {
  aa?: Record<string, number | null>;
  da?: {
    default_elo?: number | null;
    elo_by_category?: Record<string, number>;
  };
}

interface RawFindResponse {
  data?: {
    models?: RawFindModel[];
    analytics?: Record<string, RawFindAnalytics>;
    weekly_growth?: Record<string, number>;
    categories?: Record<string, RawFindCategory[]>;
    modality_counts?: Record<string, number>;
    endpoint_perf?: Record<string, RawEndpointPerf>;
    benchmarks?: Record<string, RawBenchmarkEntry>;
  };
}

interface RawDataPolicy {
  training?: boolean;
  trainingOpenRouter?: boolean;
  retainsPrompts?: boolean;
  canPublish?: boolean;
  safetyRetention?: boolean;
  verifiedZdr?: boolean;
  hasRecordedPolicy?: boolean;
  termsOfServiceURL?: string | null;
  privacyPolicyURL?: string | null;
}

interface RawRichEndpoint {
  id?: string;
  name?: string;
  provider_name?: string;
  provider_display_name?: string;
  provider_slug?: string | null;
  provider_model_id?: string | null;
  variant?: string | null;
  derived_service_tier?: string | null;
  declared_region?: string | null;
  provider_region?: string | null;
  quantization?: string | null;
  context_length?: number | string | null;
  max_completion_tokens?: number | string | null;
  pricing?: {
    prompt?: string;
    completion?: string;
    input_cache_read?: string;
    input_cache_write?: string;
    internal_reasoning?: string;
    request?: string;
    image?: string;
  };
  discount_to_user?: number | string | null;
  is_free?: boolean;
  is_zdr?: boolean;
  can_abort?: boolean;
  is_hipaa_eligible?: boolean;
  is_byok_only?: boolean;
  has_chat_completions?: boolean;
  has_completions?: boolean;
  supports_multipart?: boolean;
  moderation_required?: boolean;
  supports_tool_parameters?: boolean;
  supports_reasoning?: boolean;
  limit_rpm?: number | string | null;
  limit_rpd?: number | string | null;
  deprecation_date?: string | null;
  supported_parameters?: string[];
  excluded_parameters?: string[];
  created_at?: string | null;
  status?: number;
  data_policy?: RawDataPolicy | null;
  provider_info?: {
    headquarters?: string | null;
    statusPageUrl?: string | null;
    byokEnabled?: boolean;
    icon?: { url?: string | null } | null;
    dataPolicy?: RawDataPolicy | null;
  } | null;
  stats?: {
    p50_latency?: number | string | null;
    p75_latency?: number | string | null;
    p90_latency?: number | string | null;
    p95_latency?: number | string | null;
    p99_latency?: number | string | null;
    mean_latency?: number | string | null;
    p50_throughput?: number | string | null;
    p75_throughput?: number | string | null;
    p90_throughput?: number | string | null;
    p95_throughput?: number | string | null;
    p99_throughput?: number | string | null;
    request_count?: number | string | null;
    latency_request_count?: number | string | null;
    throughput_request_count?: number | string | null;
    window_minutes?: number | string | null;
  } | null;
}

interface RawPercentilePoint {
  x?: string;
  y?: {
    p50?: number | string | null;
    p75?: number | string | null;
    p90?: number | string | null;
    p95?: number | string | null;
    p99?: number | string | null;
  };
}

interface RawSeriesPoint {
  x?: string;
  y?: Record<string, number | string>;
  volume?: Record<string, number | string>;
}

interface RawTopAppRow {
  app_id?: number;
  total_tokens?: string | number;
  total_requests?: number | string;
  rank?: number;
  app?: {
    id?: number;
    created_at?: string | null;
    title?: string;
    description?: string;
    slug?: string;
    main_url?: string | null;
    origin_url?: string | null;
    icon_class_name?: string | null;
    categories?: string[];
  };
}

interface RawAuthorModel {
  slug?: string;
  name?: string;
  short_name?: string;
  author?: string;
  description?: string;
  context_length?: number;
  created_at?: string | null;
  input_modalities?: string[];
  output_modalities?: string[];
  endpoint?: RawFindEndpoint | null;
}

let cachedEnrichment: { payload: CatalogEnrichmentPayload; expiresAt: number } | null = null;
let inflightEnrichment: Promise<CatalogEnrichmentPayload | null> | null = null;

function toPerMillion(raw?: string | number | null): number {
  if (raw === undefined || raw === null) return 0;
  const parsed = typeof raw === 'number' ? raw : Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Number((parsed * 1_000_000).toFixed(6));
}

function toUnitPrice(raw?: string | number | null): number {
  if (raw === undefined || raw === null) return 0;
  const parsed = typeof raw === 'number' ? raw : Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

function toNumOrNull(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toNum(val: unknown): number {
  return toNumOrNull(val) ?? 0;
}

function normalizeReasoningConfig(raw?: RawReasoningConfig | null): ReasoningConfig | null {
  if (!raw) return null;
  return {
    isMandatoryReasoning: Boolean(raw.is_mandatory_reasoning),
    supportsReasoningEffort: Boolean(raw.supports_reasoning_effort),
    supportsReasoningMaxTokens: Boolean(raw.supports_reasoning_max_tokens),
    supportedReasoningEfforts: Array.isArray(raw.supported_reasoning_efforts)
      ? raw.supported_reasoning_efforts
      : [],
    defaultReasoningEffort: raw.default_reasoning_effort ?? null,
    reasoningReturnMechanism: raw.reasoning_return_mechanism ?? null,
  };
}

function normalizeBenchmarks(raw?: RawBenchmarkEntry | null): ModelBenchmarks | null {
  if (!raw) return null;
  const hasAa = raw.aa && Object.values(raw.aa).some((v) => typeof v === 'number');
  const hasDa =
    raw.da &&
    (typeof raw.da.default_elo === 'number' ||
      (raw.da.elo_by_category && Object.keys(raw.da.elo_by_category).length > 0));
  if (!hasAa && !hasDa) return null;
  return {
    aa: hasAa ? raw.aa : undefined,
    da: hasDa
      ? {
          defaultElo: typeof raw.da?.default_elo === 'number' ? raw.da.default_elo : null,
          eloByCategory: raw.da?.elo_by_category ?? {},
        }
      : undefined,
  };
}

function normalizeActivityRows(rows: Array<Record<string, unknown>> | undefined): ActivityPoint[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) => ({
      date: typeof row.date === 'string' ? row.date : '',
      promptTokens: toNum(row.total_prompt_tokens),
      completionTokens: toNum(row.total_completion_tokens),
      reasoningTokens: toNum(row.total_native_tokens_reasoning),
      cachedTokens: toNum(row.total_native_tokens_cached),
      count: toNum(row.count),
      totalToolCalls: toNum(row.total_tool_calls),
      requestsWithToolCallErrors: toNum(row.requests_with_tool_call_errors),
      byokPromptTokens: toNum(row.total_byok_prompt_tokens),
      byokCompletionTokens: toNum(row.total_byok_completion_tokens),
    }))
    .filter((r) => r.date.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Fetches live OpenRouter public catalog enrichment (weekly token counts,
 * basis-point growth deltas, permaslugs, reasoning config, default params,
 * benchmarks, P50 latency/throughput, top categories, and modality tab counts)
 * with in-memory TTL caching and request deduplication.
 */
export async function fetchCatalogEnrichment(
  force = false,
): Promise<CatalogEnrichmentPayload | null> {
  if (!force && cachedEnrichment && Date.now() < cachedEnrichment.expiresAt) {
    return cachedEnrichment.payload;
  }
  if (!force && inflightEnrichment) {
    return inflightEnrichment;
  }

  inflightEnrichment = (async () => {
    const json = await fetchJson<RawFindResponse>(
      `${PUBLIC_API_BASE}/catalog/models/find?active=true&fmt=cards`,
    );
    const d = json?.data;
    if (!d || !Array.isArray(d.models)) return null;

    const analytics = d.analytics ?? {};
    const weeklyGrowth = d.weekly_growth ?? {};
    const categories = d.categories ?? {};
    const endpointPerf = d.endpoint_perf ?? {};
    const benchmarksMap = d.benchmarks ?? {};
    const bySlug: Record<string, ModelEnrichment> = {};

    for (const m of d.models) {
      const baseSlug = m.slug;
      const permaslug = m.permaslug ?? baseSlug;
      if (!baseSlug || !permaslug) continue;

      const ep = m.endpoint;
      const variantSlug = ep?.model_variant_slug ?? baseSlug;
      const variantPermaslug = ep?.model_variant_permaslug ?? permaslug;
      const statsRow = analytics[variantPermaslug] ?? analytics[permaslug];
      const promptTokens = toNum(statsRow?.total_prompt_tokens);
      const completionTokens = toNum(statsRow?.total_completion_tokens);
      const reasoningTokens = toNum(statsRow?.total_native_tokens_reasoning);
      const cachedTokens = toNum(statsRow?.total_native_tokens_cached);
      const headlineTokens = Math.max(0, promptTokens + completionTokens - reasoningTokens);

      const rawGrowthBps = weeklyGrowth[variantPermaslug] ?? weeklyGrowth[permaslug];
      const weeklyGrowthPct =
        typeof rawGrowthBps === 'number' &&
        Number.isFinite(rawGrowthBps) &&
        Math.abs(rawGrowthBps) <= 50_000
          ? Math.round(rawGrowthBps / 100)
          : null;

      const perf = ep?.id ? endpointPerf[ep.id] : undefined;
      const rawCats = categories[permaslug];
      const topCategories: ModelCategoryRank[] | undefined = Array.isArray(rawCats)
        ? rawCats
            .filter(
              (c): c is { category: string; rank: number; volume: number } =>
                typeof c.category === 'string' && typeof c.rank === 'number',
            )
            .sort((a, b) => a.rank - b.rank)
            .slice(0, 6)
            .map((c) => ({ category: c.category, rank: c.rank, volume: c.volume ?? 0 }))
        : undefined;

      const enrichment: ModelEnrichment = {
        permaslug,
        shortName: m.short_name,
        hfSlug: m.hf_slug ?? null,
        authorDisplayName: m.author_display_name ?? null,
        group: m.group ?? null,
        knowledgeCutoff: m.knowledge_cutoff ?? null,
        variant: ep?.variant ?? null,
        updatedAt: m.updated_at ?? null,
        warningMessage: m.warning_message ?? null,
        promotionMessage: m.promotion_message ?? null,
        quickStartExampleType: m.quick_start_example_type ?? null,
        supportsReasoning: Boolean(m.supports_reasoning),
        reasoningConfig: normalizeReasoningConfig(m.reasoning_config),
        defaultParameters: m.default_parameters ?? null,
        limitRpm: toNumOrNull(ep?.limit_rpm ?? m.limit_rpm),
        limitRpd: toNumOrNull(ep?.limit_rpd ?? m.limit_rpd),
        benchmarks: normalizeBenchmarks(benchmarksMap[permaslug] ?? benchmarksMap[baseSlug]),
        weeklyTokens: headlineTokens > 0 ? headlineTokens : undefined,
        weeklyReasoningTokens: reasoningTokens > 0 ? reasoningTokens : undefined,
        weeklyCachedTokens: cachedTokens > 0 ? cachedTokens : undefined,
        weeklyRequests: statsRow?.count ? toNum(statsRow.count) : undefined,
        weeklyGrowthPct,
        latencyP50Ms: toNumOrNull(perf?.p50_latency),
        throughputP50Tps: toNumOrNull(perf?.p50_throughput),
        topCategories,
      };

      bySlug[variantSlug] = enrichment;
      if (!bySlug[baseSlug] || (ep?.variant ?? 'standard') === 'standard') {
        bySlug[baseSlug] = enrichment;
      }
    }

    const payload: CatalogEnrichmentPayload = {
      bySlug,
      modalityCounts: d.modality_counts ?? {},
    };
    cachedEnrichment = { payload, expiresAt: Date.now() + ENRICHMENT_TTL_MS };
    return payload;
  })();

  try {
    return await inflightEnrichment;
  } finally {
    inflightEnrichment = null;
  }
}

function normalizePercentiles(rows: RawPercentilePoint[] | undefined): PercentilePoint[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r): r is RawPercentilePoint & { x: string } => typeof r.x === 'string')
    .map((r) => ({
      x: r.x,
      p50: toNumOrNull(r.y?.p50),
      p75: toNumOrNull(r.y?.p75),
      p90: toNumOrNull(r.y?.p90),
      p95: toNumOrNull(r.y?.p95),
      p99: toNumOrNull(r.y?.p99),
    }));
}

function normalizeProviderSeries(rows: RawSeriesPoint[] | undefined): ProviderSeriesPoint[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r): r is RawSeriesPoint & { x: string } => typeof r.x === 'string')
    .map((r) => {
      const values: Record<string, number> = {};
      for (const [k, v] of Object.entries(r.y ?? {})) {
        const n = toNumOrNull(v);
        if (n !== null) values[k] = n;
      }
      let volumes: Record<string, number> | undefined;
      if (r.volume) {
        volumes = {};
        for (const [k, v] of Object.entries(r.volume)) {
          const n = toNumOrNull(v);
          if (n !== null) volumes[k] = n;
        }
      }
      return { x: r.x, values, volumes };
    });
}

function buildPerfQuery(
  permaslug: string,
  variant?: string | null,
  timeRange: '3d' | '1w' = '3d',
  reasoningEffort?: string | null,
): string {
  const params = new URLSearchParams({
    permaslug,
    timeRange,
  });
  if (variant && variant !== 'standard') {
    params.set('variant', variant);
  }
  if (reasoningEffort && reasoningEffort !== 'all') {
    params.set('reasoningEffort', reasoningEffort);
  }
  return params.toString();
}

/**
 * Fetches just the 6 performance time-series charts so timeframe and reasoning-effort
 * controls can update charts live without reloading the entire model page.
 */
export async function fetchPerformanceSeries(
  permaslug: string,
  variant?: string | null,
  timeRange: '3d' | '1w' = '3d',
  reasoningEffort?: string | null,
): Promise<PerformanceSeriesBundle> {
  const baseQuery = buildPerfQuery(permaslug, variant, timeRange, reasoningEffort);
  const compQuery = `percentileLines=true&perfWorkload=text_generation&${baseQuery}`;

  // Error/cache series do not take variant/perfWorkload in HAR captures
  const errParams = new URLSearchParams({ permaslug, timeRange });
  if (reasoningEffort && reasoningEffort !== 'all') {
    errParams.set('reasoningEffort', reasoningEffort);
  }
  const errQuery = errParams.toString();

  const [latencyRes, latencyE2eRes, throughputRes, cacheHitRes, toolErrRes, structErrRes] =
    await Promise.all([
      fetchJson<{ data?: RawPercentilePoint[] }>(
        `${PUBLIC_API_BASE}/stats/latency-comparison?${compQuery}`,
      ),
      fetchJson<{ data?: RawPercentilePoint[] }>(
        `${PUBLIC_API_BASE}/stats/latency-e2e-comparison?${compQuery}`,
      ),
      fetchJson<{ data?: RawPercentilePoint[] }>(
        `${PUBLIC_API_BASE}/stats/throughput-comparison?${compQuery}`,
      ),
      fetchJson<{ data?: RawSeriesPoint[] }>(
        `${PUBLIC_API_BASE}/stats/cache-hit-rate-comparison?${errQuery}`,
      ),
      fetchJson<{ data?: RawSeriesPoint[] }>(
        `${PUBLIC_API_BASE}/stats/tool-call-error-rate?${errQuery}`,
      ),
      fetchJson<{ data?: RawSeriesPoint[] }>(
        `${PUBLIC_API_BASE}/stats/structured-output-error-rate?${errQuery}`,
      ),
    ]);

  return {
    latencySeries: normalizePercentiles(latencyRes?.data),
    latencyE2eSeries: normalizePercentiles(latencyE2eRes?.data),
    throughputSeries: normalizePercentiles(throughputRes?.data),
    cacheHitSeries: normalizeProviderSeries(cacheHitRes?.data),
    toolErrorSeries: normalizeProviderSeries(toolErrRes?.data),
    structuredErrorSeries: normalizeProviderSeries(structErrRes?.data),
  };
}

/**
 * Loads full live model telemetry from OpenRouter's unauthenticated public stats APIs.
 */
export async function fetchModelDetailTelemetry(
  permaslug: string,
  author: string,
  variant?: string | null,
): Promise<ModelDetailTelemetry> {
  const encSlug = encodeURIComponent(permaslug);
  const variantQuery =
    variant && variant !== 'standard' ? `&variant=${encodeURIComponent(variant)}` : '';
  const encAuthor = encodeURIComponent(author);

  const [
    endpointRes,
    activityRes,
    modelUptimeRes,
    providerUptimeRes,
    perfBundle,
    topAppsRes,
    topColosRes,
    authorModelsRes,
    benchmarkScoresRes,
  ] = await Promise.all([
    fetchJson<{ data?: RawRichEndpoint[] }>(
      `${PUBLIC_API_BASE}/stats/endpoint?latencyMetric=latency&perfWorkload=text_generation&permaslug=${encSlug}${variantQuery}`,
    ),
    fetchJson<{ data?: { analytics?: Array<Record<string, unknown>> } }>(
      `${PUBLIC_API_BASE}/stats/model-activity?permaslug=${encSlug}${variantQuery}`,
    ),
    fetchJson<{
      data?: {
        buckets?: Array<{
          timestamp?: string;
          availability?: number | string | null;
          availabilityWithoutRouting?: number | string | null;
        }>;
        hourly?: Array<{
          timestamp?: string;
          uptime?: number | string | null;
          availability?: number | string | null;
        }>;
        uptime?: number | string | null;
        availability?: number | string | null;
        recentAvailability?: number | string | null;
        recentAvailabilityWithoutRouting?: number | string | null;
      };
    }>(`${PUBLIC_API_BASE}/stats/model-uptime-recent?permaslug=${encSlug}${variantQuery}`),
    fetchJson<{
      data?: Record<
        string,
        Array<{ date?: string; uptime?: number | string | null; judgedMinutes?: number | string }>
      >;
    }>(`${PUBLIC_API_BASE}/stats/uptime-recent?permaslug=${encSlug}`),
    fetchPerformanceSeries(permaslug, variant, '3d', null),
    fetchJson<{
      data?: {
        top_apps?: RawTopAppRow[];
        top_apps_chart?: Array<Record<string, unknown>>;
        model_chart?: Array<Record<string, unknown>>;
      };
    }>(`${PUBLIC_API_BASE}/stats/top-apps-for-model?permaslug=${encSlug}${variantQuery}`),
    fetchJson<{ data?: { colos?: string[] } }>(
      `${PUBLIC_API_BASE}/stats/top-colos-for-model?permaslug=${encSlug}`,
    ),
    fetchJson<{ data?: { models?: RawAuthorModel[] } }>(
      `${PUBLIC_API_BASE}/catalog/author-models?authorSlug=${encAuthor}`,
    ),
    fetchJson<{
      data?: {
        scores?: Array<{ name?: string; metric?: string; score?: number | string; unit?: string; source?: string }>;
      };
    }>(`${PUBLIC_API_BASE}/stats/benchmark-scores?permaslug=${encSlug}`),
  ]);

  const endpoints: RichEndpointStat[] = (endpointRes?.data ?? []).map((ep, idx) => {
    const dp = ep.data_policy;
    const pdp = ep.provider_info?.dataPolicy;
    return {
      id: ep.id ?? `ep-${idx}`,
      name: ep.name ?? ep.provider_display_name ?? ep.provider_name ?? 'Endpoint',
      providerName: ep.provider_name ?? 'Unknown',
      providerDisplayName: ep.provider_display_name ?? ep.provider_name ?? 'Unknown',
      providerSlug: ep.provider_slug ?? null,
      providerModelId: ep.provider_model_id ?? null,
      variant: ep.variant ?? null,
      quantization: ep.quantization ?? null,
      serviceTier: ep.derived_service_tier ?? null,
      region: ep.declared_region ?? ep.provider_region ?? null,
      contextLength: toNumOrNull(ep.context_length),
      maxCompletionTokens: toNumOrNull(ep.max_completion_tokens),
      promptPerMillion: toPerMillion(ep.pricing?.prompt),
      completionPerMillion: toPerMillion(ep.pricing?.completion),
      cacheReadPerMillion: toPerMillion(ep.pricing?.input_cache_read),
      cacheWritePerMillion: toPerMillion(ep.pricing?.input_cache_write),
      internalReasoningPerMillion: toPerMillion(ep.pricing?.internal_reasoning),
      requestPerUnit: toUnitPrice(ep.pricing?.request),
      imagePerUnit: toUnitPrice(ep.pricing?.image),
      discountToUser: toNum(ep.discount_to_user),
      isFree: Boolean(ep.is_free),
      isZdr: Boolean(ep.is_zdr || dp?.verifiedZdr),
      isModerated: Boolean(ep.moderation_required),
      canAbort: Boolean(ep.can_abort),
      isHipaaEligible: Boolean(ep.is_hipaa_eligible),
      isByokOnly: Boolean(ep.is_byok_only),
      byokEnabled: Boolean(ep.provider_info?.byokEnabled),
      hasChatCompletions: ep.has_chat_completions !== false,
      hasCompletions: Boolean(ep.has_completions),
      supportsMultipart: Boolean(ep.supports_multipart),
      supportsToolParameters: Boolean(ep.supports_tool_parameters),
      supportsReasoning: Boolean(ep.supports_reasoning),
      limitRpm: toNumOrNull(ep.limit_rpm),
      limitRpd: toNumOrNull(ep.limit_rpd),
      deprecationDate: ep.deprecation_date ?? null,
      headquarters: ep.provider_info?.headquarters ?? null,
      statusPageUrl: ep.provider_info?.statusPageUrl ?? null,
      providerIconUrl: ep.provider_info?.icon?.url ?? null,
      dataPolicy: {
        training: Boolean(dp?.training),
        trainingOpenRouter: Boolean(dp?.trainingOpenRouter),
        retainsPrompts: Boolean(dp?.retainsPrompts),
        canPublish: Boolean(dp?.canPublish),
        safetyRetention: Boolean(dp?.safetyRetention),
        verifiedZdr: Boolean(dp?.verifiedZdr),
        termsOfServiceUrl: dp?.termsOfServiceURL ?? pdp?.termsOfServiceURL ?? null,
        privacyPolicyUrl: dp?.privacyPolicyURL ?? pdp?.privacyPolicyURL ?? null,
      },
      providerDataPolicy: pdp
        ? {
            training: Boolean(pdp.training),
            trainingOpenRouter: Boolean(pdp.trainingOpenRouter),
            retainsPrompts: Boolean(pdp.retainsPrompts),
            canPublish: Boolean(pdp.canPublish),
            safetyRetention: Boolean(pdp.safetyRetention),
            verifiedZdr: Boolean(pdp.verifiedZdr),
            hasRecordedPolicy: Boolean(pdp.hasRecordedPolicy),
            termsOfServiceUrl: pdp.termsOfServiceURL ?? null,
            privacyPolicyUrl: pdp.privacyPolicyURL ?? null,
          }
        : null,
      p50LatencyMs: toNumOrNull(ep.stats?.p50_latency),
      p75LatencyMs: toNumOrNull(ep.stats?.p75_latency),
      p90LatencyMs: toNumOrNull(ep.stats?.p90_latency),
      p95LatencyMs: toNumOrNull(ep.stats?.p95_latency),
      p99LatencyMs: toNumOrNull(ep.stats?.p99_latency),
      meanLatencyMs: toNumOrNull(ep.stats?.mean_latency),
      p50ThroughputTps: toNumOrNull(ep.stats?.p50_throughput),
      p75ThroughputTps: toNumOrNull(ep.stats?.p75_throughput),
      p90ThroughputTps: toNumOrNull(ep.stats?.p90_throughput),
      p95ThroughputTps: toNumOrNull(ep.stats?.p95_throughput),
      p99ThroughputTps: toNumOrNull(ep.stats?.p99_throughput),
      requestCount30m: toNumOrNull(ep.stats?.request_count),
      latencyRequestCount30m: toNumOrNull(ep.stats?.latency_request_count),
      throughputRequestCount30m: toNumOrNull(ep.stats?.throughput_request_count),
      windowMinutes: toNumOrNull(ep.stats?.window_minutes),
      supportedParameters: Array.isArray(ep.supported_parameters) ? ep.supported_parameters : [],
      excludedParameters: Array.isArray(ep.excluded_parameters) ? ep.excluded_parameters : [],
      createdAt: ep.created_at ?? null,
      status: ep.status,
    };
  });

  const activity = normalizeActivityRows(activityRes?.data?.analytics);
  const topAppsChart = normalizeActivityRows(topAppsRes?.data?.top_apps_chart);
  const modelChart = normalizeActivityRows(topAppsRes?.data?.model_chart);

  const uptimeBuckets: UptimeBucket[] = (modelUptimeRes?.data?.buckets ?? [])
    .filter(
      (b): b is { timestamp: string; availability?: number | string | null; availabilityWithoutRouting?: number | string | null } =>
        typeof b.timestamp === 'string',
    )
    .map((b) => ({
      timestamp: b.timestamp,
      availability: toNumOrNull(b.availability),
      availabilityWithoutRouting: toNumOrNull(b.availabilityWithoutRouting),
    }));

  const hourlyUptime: HourlyUptimeBucket[] = (modelUptimeRes?.data?.hourly ?? [])
    .filter(
      (h): h is { timestamp: string; uptime?: number | string | null; availability?: number | string | null } =>
        typeof h.timestamp === 'string',
    )
    .map((h) => ({
      timestamp: h.timestamp,
      uptime: toNumOrNull(h.uptime),
      availability: toNumOrNull(h.availability),
    }));

  const providerDailyUptime: Record<string, ProviderDailyUptime[]> = {};
  for (const [id, list] of Object.entries(providerUptimeRes?.data ?? {})) {
    if (!Array.isArray(list)) continue;
    providerDailyUptime[id] = list
      .filter(
        (item): item is { date: string; uptime?: number | string | null; judgedMinutes?: number | string } =>
          typeof item.date === 'string',
      )
      .map((item) => ({
        date: item.date,
        uptime: toNumOrNull(item.uptime),
        judgedMinutes: toNum(item.judgedMinutes),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  const nowMs = Date.now();
  const topApps: TopAppItem[] = (topAppsRes?.data?.top_apps ?? [])
    .filter((row) => Boolean(row.app?.title))
    .slice(0, 5)
    .map((row, idx) => {
      const appId = row.app?.id ?? row.app_id ?? idx;
      const createdAt = row.app?.created_at ?? null;
      const createdMs = createdAt ? Date.parse(createdAt) : NaN;
      const isNew = Number.isFinite(createdMs) && nowMs - createdMs < 60 * 24 * 60 * 60 * 1000;
      return {
        id: appId,
        title: row.app?.title ?? 'App',
        description: row.app?.description ?? '',
        slug: row.app?.slug ?? String(idx),
        url: row.app?.main_url ?? row.app?.origin_url ?? null,
        iconUrl: `${PUBLIC_API_BASE}/catalog/apps/${appId}/icon`,
        iconClassName: row.app?.icon_class_name ?? '',
        categories: Array.isArray(row.app?.categories) ? row.app.categories : [],
        createdAt,
        isNew,
        rank: idx + 1,
        totalTokens: toNum(row.total_tokens),
        totalRequests: toNum(row.total_requests),
      };
    });

  const seenAuthorVariantSlugs = new Set<string>();
  const authorModels: AuthorModelSummary[] = [];
  for (const m of authorModelsRes?.data?.models ?? []) {
    if (!m.slug) continue;
    const ep = m.endpoint;
    const variantSlug = ep?.model_variant_slug ?? m.slug;
    if (seenAuthorVariantSlugs.has(variantSlug)) continue;
    seenAuthorVariantSlugs.add(variantSlug);
    const promptPerMillion = toPerMillion(ep?.pricing?.prompt);
    const completionPerMillion = toPerMillion(ep?.pricing?.completion);
    authorModels.push({
      slug: m.slug,
      variantSlug,
      name: m.name ?? m.slug,
      shortName: m.short_name ?? m.name ?? m.slug,
      author: m.author ?? author,
      description: m.description ?? '',
      contextLength: Number(m.context_length ?? 0),
      createdAt: m.created_at ?? null,
      inputModalities: Array.isArray(m.input_modalities) ? m.input_modalities : ['text'],
      outputModalities: Array.isArray(m.output_modalities) ? m.output_modalities : ['text'],
      promptPerMillion,
      completionPerMillion,
      isFree: Boolean(ep?.is_free) || (promptPerMillion === 0 && completionPerMillion === 0),
      variant: ep?.variant ?? null,
    });
  }

  const benchmarkScores: BenchmarkScoreItem[] = (benchmarkScoresRes?.data?.scores ?? [])
    .filter((s) => (s.name || s.metric) && toNumOrNull(s.score) !== null)
    .map((s) => ({
      name: s.name ?? s.metric ?? 'Score',
      score: toNum(s.score),
      unit: s.unit ?? null,
      source: s.source ?? null,
    }));

  return {
    endpoints,
    activity,
    uptimeBuckets,
    hourlyUptime,
    uptime3d: toNumOrNull(modelUptimeRes?.data?.uptime),
    availability3d: toNumOrNull(modelUptimeRes?.data?.availability),
    recentAvailability: toNumOrNull(modelUptimeRes?.data?.recentAvailability),
    recentAvailabilityWithoutRouting: toNumOrNull(
      modelUptimeRes?.data?.recentAvailabilityWithoutRouting,
    ),
    providerDailyUptime,
    ...perfBundle,
    topApps,
    topAppsChart,
    modelChart,
    topColos: (topColosRes?.data?.colos ?? []).filter((c): c is string => typeof c === 'string'),
    authorModels: authorModels.slice(0, 12),
    benchmarkScores,
    fetchedAt: new Date().toISOString(),
  };
}

let cachedTopApps: { items: TopAppItem[]; expiresAt: number } | null = null;

/**
 * Aggregates real public top apps across the highest-volume models via
 * `/api/frontend/v1/public/stats/top-apps-for-model`, cached for 5 minutes.
 */
export async function fetchAggregatedTopApps(
  permaslugs: Array<{ permaslug: string; variant?: string | null }>,
): Promise<TopAppItem[]> {
  if (cachedTopApps && Date.now() < cachedTopApps.expiresAt && cachedTopApps.items.length > 0) {
    return cachedTopApps.items;
  }

  const seen = new Set<string>();
  const targets = permaslugs.filter((t) => {
    const key = `${t.permaslug}:${t.variant ?? 'standard'}`;
    if (!t.permaslug || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 8);

  if (targets.length === 0) return [];

  const responses = await Promise.all(
    targets.map((t) => {
      const vq = t.variant && t.variant !== 'standard' ? `&variant=${encodeURIComponent(t.variant)}` : '';
      return fetchJson<{ data?: { top_apps?: RawTopAppRow[] } }>(
        `${PUBLIC_API_BASE}/stats/top-apps-for-model?permaslug=${encodeURIComponent(t.permaslug)}${vq}`,
      );
    }),
  );

  const nowMs = Date.now();
  const byAppId = new Map<number, TopAppItem>();
  for (const res of responses) {
    for (const row of res?.data?.top_apps ?? []) {
      const app = row.app;
      const appId = app?.id ?? row.app_id;
      if (!app?.title || typeof appId !== 'number') continue;
      const tokens = toNum(row.total_tokens);
      const reqs = toNum(row.total_requests);
      const existing = byAppId.get(appId);
      if (existing) {
        existing.totalTokens += tokens;
        existing.totalRequests += reqs;
      } else {
        const createdAt = app.created_at ?? null;
        const createdMs = createdAt ? Date.parse(createdAt) : NaN;
        byAppId.set(appId, {
          id: appId,
          title: app.title,
          description: app.description ?? '',
          slug: app.slug ?? String(appId),
          url: app.main_url ?? app.origin_url ?? null,
          iconUrl: `${PUBLIC_API_BASE}/catalog/apps/${appId}/icon`,
          iconClassName: app.icon_class_name ?? '',
          categories: Array.isArray(app.categories) ? app.categories : [],
          createdAt,
          isNew: Number.isFinite(createdMs) && nowMs - createdMs < 60 * 24 * 60 * 60 * 1000,
          rank: 0,
          totalTokens: tokens,
          totalRequests: reqs,
        });
      }
    }
  }

  const ranked = Array.from(byAppId.values())
    .sort((a, b) => b.totalTokens - a.totalTokens)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  if (ranked.length > 0) {
    cachedTopApps = { items: ranked, expiresAt: Date.now() + ENRICHMENT_TTL_MS };
  }
  return ranked;
}
