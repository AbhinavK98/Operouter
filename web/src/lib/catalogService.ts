import { sanitizeModelId } from './format';
import type {
  CatalogModel,
  CatalogStats,
  DataSourceMode,
  LiveProviderInfo,
  ModelEndpointInfo,
} from '../types/catalog';

const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models?output_modalities=all';
const OPENROUTER_ZDR_URL = 'https://openrouter.ai/api/v1/endpoints/zdr';
const OPENROUTER_PROVIDERS_URL = 'https://openrouter.ai/api/v1/providers';

interface RawOpenRouterModel {
  id: string;
  canonical_slug?: string;
  name: string;
  created?: number;
  description?: string;
  context_length?: number;
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
    tokenizer?: string;
    instruct_type?: string | null;
  };
  pricing?: {
    prompt?: string;
    completion?: string;
    request?: string;
    image?: string;
  };
  top_provider?: {
    context_length?: number | null;
    max_completion_tokens?: number | null;
    is_moderated?: boolean;
  };
  supported_parameters?: string[];
}

interface RawEndpointEntry {
  name?: string;
  provider_name?: string;
  tag?: string | null;
  quantization?: string | null;
  context_length?: number;
  max_completion_tokens?: number | null;
  pricing?: { prompt?: string; completion?: string };
  latency_last_30m?: { p50?: number } | null;
  throughput_last_30m?: { p50?: number } | null;
  uptime_last_30m?: number | null;
  uptime_last_1d?: number | null;
  status?: number;
  supports_implicit_caching?: boolean;
}

interface RawProviderEntry {
  name?: string;
  slug?: string;
  headquarters?: string | null;
  datacenters?: string[];
  status_page_url?: string | null;
}

function toPerMillion(raw?: string): number {
  if (!raw) return 0;
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Number((parsed * 1_000_000).toFixed(6));
}

function toNumber(raw?: string): number {
  if (!raw) return 0;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function normalizeRawModel(raw: RawOpenRouterModel): CatalogModel {
  const [provider = 'unknown'] = raw.id.split('/');
  const promptPerMillion = toPerMillion(raw.pricing?.prompt);
  const completionPerMillion = toPerMillion(raw.pricing?.completion);
  const imagePerUnit = toNumber(raw.pricing?.image);
  const requestPerUnit = toNumber(raw.pricing?.request);
  const isFree =
    promptPerMillion === 0 &&
    completionPerMillion === 0 &&
    imagePerUnit === 0 &&
    requestPerUnit === 0;

  const inputModalities = raw.architecture?.input_modalities?.length
    ? raw.architecture.input_modalities
    : ['text'];
  const outputModalities = raw.architecture?.output_modalities?.length
    ? raw.architecture.output_modalities
    : ['text'];

  return {
    id: raw.id,
    sanitizedId: sanitizeModelId(raw.id),
    canonicalSlug: raw.canonical_slug ?? raw.id,
    name: raw.name || raw.id,
    provider,
    description: (raw.description ?? '').trim(),
    created: raw.created ?? 0,
    contextLength: raw.context_length ?? raw.top_provider?.context_length ?? 0,
    maxCompletionTokens: raw.top_provider?.max_completion_tokens ?? null,
    pricing: {
      promptPerMillion,
      completionPerMillion,
      imagePerUnit,
      requestPerUnit,
      promptRaw: raw.pricing?.prompt ?? '0',
      completionRaw: raw.pricing?.completion ?? '0',
      isFree,
    },
    architecture: {
      modality:
        raw.architecture?.modality ??
        `${inputModalities.join('+')}->${outputModalities.join('+')}`,
      inputModalities,
      outputModalities,
      tokenizer: raw.architecture?.tokenizer ?? 'Unknown',
      instructType: raw.architecture?.instruct_type ?? null,
    },
    supportedParameters: Array.isArray(raw.supported_parameters)
      ? raw.supported_parameters
      : [],
    topProvider: {
      contextLength: raw.top_provider?.context_length ?? null,
      maxCompletionTokens: raw.top_provider?.max_completion_tokens ?? null,
      isModerated: Boolean(raw.top_provider?.is_moderated),
    },
    zdr: false,
  };
}

function normalizeEndpoint(ep: RawEndpointEntry): ModelEndpointInfo {
  return {
    providerName: ep.provider_name ?? ep.name ?? 'Unknown',
    name: ep.name ?? ep.provider_name ?? 'Endpoint',
    tag: ep.tag ?? null,
    quantization: ep.quantization ?? null,
    contextLength: ep.context_length ?? null,
    maxCompletionTokens: ep.max_completion_tokens ?? null,
    promptPerMillion: toPerMillion(ep.pricing?.prompt),
    completionPerMillion: toPerMillion(ep.pricing?.completion),
    latencyP50Ms: ep.latency_last_30m?.p50 ?? null,
    throughputP50Tps: ep.throughput_last_30m?.p50 ?? null,
    uptimeLast30m: ep.uptime_last_30m ?? null,
    uptimeLast1d: ep.uptime_last_1d ?? null,
    status: ep.status,
    supportsImplicitCaching: Boolean(ep.supports_implicit_caching),
  };
}

function buildStatsFromModels(
  models: CatalogModel[],
  syncDurationMs: number,
  providerDirectoryCount?: number,
): CatalogStats {
  const uniqueProviders = Array.from(new Set(models.map((m) => m.provider))).sort();
  const input: Record<string, number> = {};
  const output: Record<string, number> = {};
  let zdrCount = 0;

  for (const m of models) {
    if (m.zdr) zdrCount += 1;
    for (const mod of m.architecture.inputModalities) input[mod] = (input[mod] ?? 0) + 1;
    for (const mod of m.architecture.outputModalities) output[mod] = (output[mod] ?? 0) + 1;
  }

  return {
    totalModels: models.length,
    freeModels: models.filter((m) => m.pricing.isFree).length,
    uniqueProviderCount: uniqueProviders.length,
    uniqueProviders,
    modalityBreakdown: { input, output },
    totalChunks: 1,
    lastSyncedAt: new Date().toISOString(),
    syncDurationMs: Math.round(syncDurationMs),
    zdrCount,
    providerDirectoryCount,
  };
}

/**
 * Fetches live model catalog, ZDR status, and provider directory directly
 * from OpenRouter's public unauthenticated API endpoints.
 */
export async function loadCatalog(_forceRefresh = false): Promise<{
  models: CatalogModel[];
  stats: CatalogStats;
  source: DataSourceMode;
  providers: LiveProviderInfo[];
}> {
  const startMs = performance.now();

  const [modelsRes, zdrRes, providersRes] = await Promise.all([
    fetch(OPENROUTER_MODELS_URL, { headers: { Accept: 'application/json' }, cache: 'no-store' }),
    fetch(OPENROUTER_ZDR_URL, { headers: { Accept: 'application/json' }, cache: 'no-store' }).catch(
      () => null,
    ),
    fetch(OPENROUTER_PROVIDERS_URL, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    }).catch(() => null),
  ]);

  if (!modelsRes.ok) {
    throw new Error(`Upstream catalog API returned HTTP ${modelsRes.status}`);
  }

  const modelsJson = (await modelsRes.json()) as { data?: RawOpenRouterModel[] };
  const zdrIds = new Set<string>();
  if (zdrRes && zdrRes.ok) {
    try {
      const zdrJson = (await zdrRes.json()) as {
        data?: Array<{ model_id?: string; id?: string }>;
      };
      for (const item of zdrJson.data ?? []) {
        const id = item.model_id ?? item.id;
        if (id) zdrIds.add(id);
      }
    } catch {
      // Optional ZDR metadata parse failure
    }
  }

  const providers: LiveProviderInfo[] = [];
  if (providersRes && providersRes.ok) {
    try {
      const provJson = (await providersRes.json()) as { data?: RawProviderEntry[] };
      for (const p of provJson.data ?? []) {
        if (!p.name || !p.slug) continue;
        providers.push({
          name: p.name,
          slug: p.slug,
          headquarters: p.headquarters ?? null,
          datacenters: Array.isArray(p.datacenters) ? p.datacenters : [],
          statusPageUrl: p.status_page_url ?? null,
        });
      }
    } catch {
      // Optional provider directory parse failure
    }
  }

  const models = (modelsJson.data ?? []).map((raw) => {
    const m = normalizeRawModel(raw);
    m.zdr = zdrIds.has(m.id);
    return m;
  });

  const elapsedMs = performance.now() - startMs;
  const stats = buildStatsFromModels(models, elapsedMs, providers.length || undefined);

  return {
    models,
    stats,
    source: 'openrouter-live',
    providers,
  };
}

/**
 * Fetches live per-provider endpoints (pricing, quantization, uptime, latency, throughput)
 * directly from OpenRouter's `/api/v1/models/{author}/{slug}/endpoints` endpoint.
 */
export async function fetchLiveEndpoints(modelId: string): Promise<ModelEndpointInfo[]> {
  const slashIdx = modelId.indexOf('/');
  if (slashIdx <= 0) return [];
  const author = modelId.slice(0, slashIdx);
  const slug = modelId.slice(slashIdx + 1);

  const res = await fetch(
    `https://openrouter.ai/api/v1/models/${encodeURIComponent(author)}/${encodeURIComponent(slug)}/endpoints`,
    { headers: { Accept: 'application/json' }, cache: 'no-store' },
  );
  if (!res.ok) return [];

  const json = (await res.json()) as { data?: { endpoints?: RawEndpointEntry[] } };
  const rawEps = json.data?.endpoints ?? [];
  return rawEps.map(normalizeEndpoint);
}

/**
 * Resolves a single model and always refreshes its live provider endpoints from OpenRouter.
 */
export async function fetchModelDetail(
  author: string,
  slug: string,
  existingModels?: CatalogModel[],
): Promise<CatalogModel | null> {
  const fullId = `${author}/${slug}`;
  const sanitized = sanitizeModelId(fullId);

  let model: CatalogModel | null =
    existingModels?.find((m) => m.id === fullId || m.sanitizedId === sanitized) ?? null;

  if (!model) {
    const { models } = await loadCatalog(true);
    model = models.find((m) => m.id === fullId || m.sanitizedId === sanitized) ?? null;
  }

  if (!model) return null;

  try {
    const endpoints = await fetchLiveEndpoints(model.id);
    if (endpoints.length > 0) {
      model = { ...model, endpoints };
    }
  } catch {
    // Keep model metadata even if endpoint call fails transiently
  }

  return model;
}
