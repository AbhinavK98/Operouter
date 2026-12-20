import { DEFAULT_MODEL_PRICING, type ModelPricing } from './guard.js';

interface RawModelPricingEntry {
  id?: string;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
}

const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models?output_modalities=all';

function toPerMillion(raw?: string): number {
  if (!raw) return 0;
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Number((parsed * 1_000_000).toFixed(6));
}

export function parseModelPricingPayload(payload: {
  data?: RawModelPricingEntry[];
}): Record<string, ModelPricing> {
  const next: Record<string, ModelPricing> = { ...DEFAULT_MODEL_PRICING };
  for (const item of payload.data ?? []) {
    if (!item.id) continue;
    next[item.id] = {
      promptPerMillion: toPerMillion(item.pricing?.prompt),
      completionPerMillion: toPerMillion(item.pricing?.completion),
    };
  }
  return next;
}

/**
 * Loads live model pricing from OpenRouter's public unauthenticated catalog API
 * with an in-memory TTL cache and graceful fallback to `DEFAULT_MODEL_PRICING`.
 */
export class LivePricingCatalog {
  private pricingMap: Record<string, ModelPricing> = { ...DEFAULT_MODEL_PRICING };
  private lastFetchedAt = 0;
  private readonly ttlMs: number;
  private readonly catalogUrl: string;
  private inFlight: Promise<Record<string, ModelPricing>> | null = null;

  constructor(options?: { ttlMs?: number; catalogUrl?: string; initialPricing?: Record<string, ModelPricing> }) {
    this.ttlMs = options?.ttlMs ?? DEFAULT_CACHE_TTL_MS;
    this.catalogUrl = options?.catalogUrl ?? OPENROUTER_MODELS_URL;
    if (options?.initialPricing) {
      this.pricingMap = { ...DEFAULT_MODEL_PRICING, ...options.initialPricing };
    }
  }

  public getMap(): Record<string, ModelPricing> {
    return this.pricingMap;
  }

  public getSize(): number {
    return Object.keys(this.pricingMap).length;
  }

  public isStale(): boolean {
    return this.lastFetchedAt === 0 || Date.now() - this.lastFetchedAt >= this.ttlMs;
  }

  /**
   * Refreshes pricing if stale (or when `force` is true). Never throws on transient
   * network failures — preserves last-known-good pricing instead.
   */
  public async refresh(force = false): Promise<Record<string, ModelPricing>> {
    if (!force && !this.isStale()) {
      return this.pricingMap;
    }
    if (this.inFlight) return this.inFlight;

    this.inFlight = (async () => {
      try {
        const res = await fetch(this.catalogUrl, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) return this.pricingMap;

        const json = (await res.json()) as { data?: RawModelPricingEntry[] };
        this.pricingMap = parseModelPricingPayload(json);
        this.lastFetchedAt = Date.now();
        return this.pricingMap;
      } catch {
        return this.pricingMap;
      } finally {
        this.inFlight = null;
      }
    })();

    return this.inFlight;
  }
}
