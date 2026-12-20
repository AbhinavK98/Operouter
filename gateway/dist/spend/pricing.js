import { DEFAULT_MODEL_PRICING } from './guard.js';
const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models?output_modalities=all';
function toPerMillion(raw) {
    if (!raw)
        return 0;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed < 0)
        return 0;
    return Number((parsed * 1_000_000).toFixed(6));
}
export function parseModelPricingPayload(payload) {
    const next = { ...DEFAULT_MODEL_PRICING };
    for (const item of payload.data ?? []) {
        if (!item.id)
            continue;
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
    pricingMap = { ...DEFAULT_MODEL_PRICING };
    lastFetchedAt = 0;
    ttlMs;
    catalogUrl;
    inFlight = null;
    constructor(options) {
        this.ttlMs = options?.ttlMs ?? DEFAULT_CACHE_TTL_MS;
        this.catalogUrl = options?.catalogUrl ?? OPENROUTER_MODELS_URL;
        if (options?.initialPricing) {
            this.pricingMap = { ...DEFAULT_MODEL_PRICING, ...options.initialPricing };
        }
    }
    getMap() {
        return this.pricingMap;
    }
    getSize() {
        return Object.keys(this.pricingMap).length;
    }
    isStale() {
        return this.lastFetchedAt === 0 || Date.now() - this.lastFetchedAt >= this.ttlMs;
    }
    /**
     * Refreshes pricing if stale (or when `force` is true). Never throws on transient
     * network failures — preserves last-known-good pricing instead.
     */
    async refresh(force = false) {
        if (!force && !this.isStale()) {
            return this.pricingMap;
        }
        if (this.inFlight)
            return this.inFlight;
        this.inFlight = (async () => {
            try {
                const res = await fetch(this.catalogUrl, {
                    headers: { Accept: 'application/json' },
                    signal: AbortSignal.timeout(10_000),
                });
                if (!res.ok)
                    return this.pricingMap;
                const json = (await res.json());
                this.pricingMap = parseModelPricingPayload(json);
                this.lastFetchedAt = Date.now();
                return this.pricingMap;
            }
            catch {
                return this.pricingMap;
            }
            finally {
                this.inFlight = null;
            }
        })();
        return this.inFlight;
    }
}
