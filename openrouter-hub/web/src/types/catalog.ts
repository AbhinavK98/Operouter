export interface ModelEndpointInfo {
  providerName: string;
  name: string;
  tag?: string | null;
  quantization: string | null;
  contextLength: number | null;
  maxCompletionTokens: number | null;
  promptPerMillion: number;
  completionPerMillion: number;
  latencyP50Ms: number | null;
  throughputP50Tps: number | null;
  uptimeLast30m: number | null;
  uptimeLast1d?: number | null;
  status?: number;
  supportsImplicitCaching: boolean;
}

export interface LiveProviderInfo {
  name: string;
  slug: string;
  headquarters: string | null;
  datacenters: string[];
  statusPageUrl: string | null;
}

export interface ModelCategoryRank {
  category: string;
  rank: number;
  volume: number;
}

export interface ReasoningConfig {
  isMandatoryReasoning: boolean;
  supportsReasoningEffort: boolean;
  supportsReasoningMaxTokens: boolean;
  supportedReasoningEfforts: string[];
  defaultReasoningEffort: string | null;
  reasoningReturnMechanism: string | null;
}

export interface ModelBenchmarks {
  aa?: Record<string, number | null>;
  da?: {
    defaultElo: number | null;
    eloByCategory: Record<string, number>;
  };
}

export interface CatalogModel {
  id: string;
  sanitizedId: string;
  canonicalSlug: string;
  name: string;
  shortName?: string;
  permaslug?: string;
  hfSlug?: string | null;
  authorDisplayName?: string | null;
  group?: string | null;
  knowledgeCutoff?: string | null;
  variant?: string | null;
  updatedAt?: string | null;
  warningMessage?: string | null;
  promotionMessage?: string | null;
  quickStartExampleType?: string | null;
  supportsReasoning?: boolean;
  reasoningConfig?: ReasoningConfig | null;
  defaultParameters?: Record<string, number | string | boolean | null> | null;
  limitRpm?: number | null;
  limitRpd?: number | null;
  benchmarks?: ModelBenchmarks | null;
  provider: string;
  description: string;
  created: number;
  contextLength: number;
  maxCompletionTokens: number | null;
  pricing: {
    promptPerMillion: number;
    completionPerMillion: number;
    imagePerUnit: number;
    requestPerUnit: number;
    promptRaw: string;
    completionRaw: string;
    isFree: boolean;
  };
  architecture: {
    modality: string;
    inputModalities: string[];
    outputModalities: string[];
    tokenizer: string;
    instructType: string | null;
  };
  supportedParameters: string[];
  topProvider: {
    contextLength: number | null;
    maxCompletionTokens: number | null;
    isModerated: boolean;
  };
  zdr?: boolean;
  weeklyTokens?: number;
  weeklyReasoningTokens?: number;
  weeklyCachedTokens?: number;
  weeklyRequests?: number;
  weeklyGrowthPct?: number | null;
  latencyP50Ms?: number | null;
  throughputP50Tps?: number | null;
  topCategories?: ModelCategoryRank[];
  endpoints?: ModelEndpointInfo[];
}

export interface CatalogStats {
  totalModels: number;
  freeModels: number;
  uniqueProviderCount: number;
  uniqueProviders: string[];
  modalityBreakdown: {
    input: Record<string, number>;
    output: Record<string, number>;
  };
  modalityCounts?: Record<string, number>;
  totalChunks: number;
  lastSyncedAt: string;
  syncDurationMs?: number;
  zdrCount?: number;
  providerDirectoryCount?: number;
}

export type SortOption =
  | 'popular'
  | 'newest'
  | 'price-asc'
  | 'price-desc'
  | 'context-desc'
  | 'throughput-desc'
  | 'latency-asc'
  | 'provider-asc';

export interface FilterState {
  search: string;
  freeOnly: boolean;
  zdrOnly: boolean;
  favoritesOnly: boolean;
  inputModalities: string[];
  outputModalities: string[];
  providers: string[];
  minContext: number;
  maxPricePerMillion: number;
  parameters: string[];
}

export type DataSourceMode = 'firestore' | 'openrouter-live';

export interface ModelEnrichment {
  permaslug: string;
  shortName?: string;
  hfSlug?: string | null;
  authorDisplayName?: string | null;
  group?: string | null;
  knowledgeCutoff?: string | null;
  variant?: string | null;
  updatedAt?: string | null;
  warningMessage?: string | null;
  promotionMessage?: string | null;
  quickStartExampleType?: string | null;
  supportsReasoning?: boolean;
  reasoningConfig?: ReasoningConfig | null;
  defaultParameters?: Record<string, number | string | boolean | null> | null;
  limitRpm?: number | null;
  limitRpd?: number | null;
  benchmarks?: ModelBenchmarks | null;
  weeklyTokens?: number;
  weeklyReasoningTokens?: number;
  weeklyCachedTokens?: number;
  weeklyRequests?: number;
  weeklyGrowthPct?: number | null;
  latencyP50Ms?: number | null;
  throughputP50Tps?: number | null;
  topCategories?: ModelCategoryRank[];
}

export interface CatalogEnrichmentPayload {
  bySlug: Record<string, ModelEnrichment>;
  modalityCounts: Record<string, number>;
}

export interface EndpointDataPolicy {
  training: boolean;
  trainingOpenRouter: boolean;
  retainsPrompts: boolean;
  canPublish: boolean;
  safetyRetention: boolean;
  verifiedZdr: boolean;
  hasRecordedPolicy?: boolean;
  termsOfServiceUrl: string | null;
  privacyPolicyUrl: string | null;
}

export type PercentileKey = 'p50' | 'p75' | 'p90' | 'p95' | 'p99';

export interface RichEndpointStat {
  id: string;
  name: string;
  providerName: string;
  providerDisplayName: string;
  providerSlug: string | null;
  providerModelId: string | null;
  variant: string | null;
  quantization: string | null;
  serviceTier: string | null;
  region: string | null;
  contextLength: number | null;
  maxCompletionTokens: number | null;
  promptPerMillion: number;
  completionPerMillion: number;
  cacheReadPerMillion: number;
  cacheWritePerMillion: number;
  internalReasoningPerMillion: number;
  requestPerUnit: number;
  imagePerUnit: number;
  discountToUser: number;
  isFree: boolean;
  isZdr: boolean;
  isModerated: boolean;
  canAbort: boolean;
  isHipaaEligible: boolean;
  isByokOnly: boolean;
  byokEnabled: boolean;
  hasChatCompletions: boolean;
  hasCompletions: boolean;
  supportsMultipart: boolean;
  supportsToolParameters: boolean;
  supportsReasoning: boolean;
  limitRpm: number | null;
  limitRpd: number | null;
  deprecationDate: string | null;
  headquarters: string | null;
  statusPageUrl: string | null;
  providerIconUrl: string | null;
  dataPolicy: EndpointDataPolicy;
  providerDataPolicy: EndpointDataPolicy | null;
  p50LatencyMs: number | null;
  p75LatencyMs: number | null;
  p90LatencyMs: number | null;
  p95LatencyMs: number | null;
  p99LatencyMs: number | null;
  meanLatencyMs: number | null;
  p50ThroughputTps: number | null;
  p75ThroughputTps: number | null;
  p90ThroughputTps: number | null;
  p95ThroughputTps: number | null;
  p99ThroughputTps: number | null;
  requestCount30m: number | null;
  latencyRequestCount30m: number | null;
  throughputRequestCount30m: number | null;
  windowMinutes: number | null;
  supportedParameters: string[];
  excludedParameters: string[];
  createdAt: string | null;
  status?: number;
}

export interface ActivityPoint {
  date: string;
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  cachedTokens: number;
  count: number;
  totalToolCalls: number;
  requestsWithToolCallErrors: number;
  byokPromptTokens: number;
  byokCompletionTokens: number;
}

export interface UptimeBucket {
  timestamp: string;
  availability: number | null;
  availabilityWithoutRouting: number | null;
}

export interface HourlyUptimeBucket {
  timestamp: string;
  uptime: number | null;
  availability: number | null;
}

export interface ProviderDailyUptime {
  date: string;
  uptime: number | null;
  judgedMinutes: number;
}

export interface PercentilePoint {
  x: string;
  p50: number | null;
  p75: number | null;
  p90: number | null;
  p95: number | null;
  p99: number | null;
}

export interface ProviderSeriesPoint {
  x: string;
  values: Record<string, number>;
  volumes?: Record<string, number>;
}

export interface TopAppItem {
  id: number;
  title: string;
  description: string;
  slug: string;
  url: string | null;
  iconUrl: string;
  iconClassName: string;
  categories: string[];
  createdAt: string | null;
  isNew: boolean;
  rank: number;
  totalTokens: number;
  totalRequests: number;
}

export interface AuthorModelSummary {
  slug: string;
  variantSlug: string;
  name: string;
  shortName: string;
  author: string;
  description: string;
  contextLength: number;
  createdAt: string | null;
  inputModalities: string[];
  outputModalities: string[];
  promptPerMillion: number;
  completionPerMillion: number;
  isFree: boolean;
  variant: string | null;
}

export interface BenchmarkScoreItem {
  name: string;
  score: number;
  unit?: string | null;
  source?: string | null;
}

export interface PerformanceSeriesBundle {
  latencySeries: PercentilePoint[];
  latencyE2eSeries: PercentilePoint[];
  throughputSeries: PercentilePoint[];
  cacheHitSeries: ProviderSeriesPoint[];
  toolErrorSeries: ProviderSeriesPoint[];
  structuredErrorSeries: ProviderSeriesPoint[];
}

export interface ModelDetailTelemetry extends PerformanceSeriesBundle {
  endpoints: RichEndpointStat[];
  activity: ActivityPoint[];
  uptimeBuckets: UptimeBucket[];
  hourlyUptime: HourlyUptimeBucket[];
  uptime3d: number | null;
  availability3d: number | null;
  recentAvailability: number | null;
  recentAvailabilityWithoutRouting: number | null;
  providerDailyUptime: Record<string, ProviderDailyUptime[]>;
  topApps: TopAppItem[];
  topAppsChart: ActivityPoint[];
  modelChart: ActivityPoint[];
  topColos: string[];
  authorModels: AuthorModelSummary[];
  benchmarkScores: BenchmarkScoreItem[];
  fetchedAt: string;
}
