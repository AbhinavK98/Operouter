import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';
const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models?output_modalities=all';
const OPENROUTER_ZDR_URL = 'https://openrouter.ai/api/v1/endpoints/zdr';
const MAX_CHUNK_BYTES = 750_000; // Stay safely under Firestore's 1 MiB document limit
const MAX_BATCH_OPS = 450; // Stay safely under Firestore's 500-op batch limit
const ENRICH_TOP_N = 30;
const ENRICH_CONCURRENCY = 5;
export function sanitizeModelId(id) {
    return id.replace(/\//g, '__');
}
function toPerMillion(raw) {
    if (!raw)
        return 0;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed < 0)
        return 0;
    return Number((parsed * 1_000_000).toFixed(6));
}
function toNumber(raw) {
    if (!raw)
        return 0;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
function normalizeModel(raw) {
    const [provider = 'unknown'] = raw.id.split('/');
    const promptPerMillion = toPerMillion(raw.pricing?.prompt);
    const completionPerMillion = toPerMillion(raw.pricing?.completion);
    const imagePerUnit = toNumber(raw.pricing?.image);
    const requestPerUnit = toNumber(raw.pricing?.request);
    const isFree = promptPerMillion === 0 &&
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
            modality: raw.architecture?.modality ?? `${inputModalities.join('+')}->${outputModalities.join('+')}`,
            inputModalities,
            outputModalities,
            tokenizer: raw.architecture?.tokenizer ?? 'Unknown',
            instructType: raw.architecture?.instruct_type ?? null,
        },
        supportedParameters: Array.isArray(raw.supported_parameters) ? raw.supported_parameters : [],
        topProvider: {
            contextLength: raw.top_provider?.context_length ?? null,
            maxCompletionTokens: raw.top_provider?.max_completion_tokens ?? null,
            isModerated: Boolean(raw.top_provider?.is_moderated),
        },
        zdr: false,
    };
}
async function fetchZdrModelIds() {
    try {
        const json = await fetchJson(OPENROUTER_ZDR_URL, 12_000);
        const ids = new Set();
        for (const item of json?.data ?? []) {
            const id = item.model_id ?? item.id;
            if (id)
                ids.add(id);
        }
        return ids;
    }
    catch {
        return new Set();
    }
}
async function fetchJson(url, timeoutMs = 15_000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            signal: controller.signal,
            headers: {
                Accept: 'application/json',
                'User-Agent': 'openrouter-hub-sync-worker/1.0',
            },
        });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status} fetching ${url}`);
        }
        return (await res.json());
    }
    finally {
        clearTimeout(timer);
    }
}
async function fetchEndpointsForModel(modelId) {
    const parts = modelId.split('/');
    if (parts.length < 2)
        return undefined;
    const author = encodeURIComponent(parts[0]);
    const slug = encodeURIComponent(parts.slice(1).join('/'));
    const url = `https://openrouter.ai/api/v1/models/${author}/${slug}/endpoints`;
    try {
        const json = await fetchJson(url, 10_000);
        const endpoints = json?.data?.endpoints;
        if (!Array.isArray(endpoints) || endpoints.length === 0)
            return undefined;
        return endpoints.map((ep) => ({
            providerName: ep.provider_name ?? ep.name ?? 'Unknown',
            name: ep.name ?? ep.provider_name ?? 'Endpoint',
            quantization: ep.quantization ?? null,
            contextLength: ep.context_length ?? null,
            maxCompletionTokens: ep.max_completion_tokens ?? null,
            promptPerMillion: toPerMillion(ep.pricing?.prompt),
            completionPerMillion: toPerMillion(ep.pricing?.completion),
            latencyP50Ms: ep.latency_last_30m?.p50 ?? null,
            throughputP50Tps: ep.throughput_last_30m?.p50 ?? null,
            uptimeLast30m: ep.uptime_last_30m ?? null,
            supportsImplicitCaching: Boolean(ep.supports_implicit_caching),
        }));
    }
    catch {
        return undefined;
    }
}
async function enrichTopModels(models) {
    const popularProviders = new Set([
        'openai',
        'anthropic',
        'google',
        'meta-llama',
        'deepseek',
        'mistralai',
        'qwen',
        'x-ai',
    ]);
    const candidates = models
        .filter((m) => popularProviders.has(m.provider))
        .sort((a, b) => b.created - a.created)
        .slice(0, ENRICH_TOP_N);
    for (let i = 0; i < candidates.length; i += ENRICH_CONCURRENCY) {
        const batch = candidates.slice(i, i + ENRICH_CONCURRENCY);
        await Promise.all(batch.map(async (model) => {
            const endpoints = await fetchEndpointsForModel(model.id);
            if (endpoints && endpoints.length > 0) {
                model.endpoints = endpoints;
            }
        }));
    }
}
export function buildChunks(models) {
    const chunks = [];
    let current = [];
    for (const model of models) {
        const candidate = [...current, model];
        const serialized = JSON.stringify(candidate);
        const byteSize = Buffer.byteLength(serialized, 'utf8');
        if (byteSize > MAX_CHUNK_BYTES && current.length > 0) {
            const prevSerialized = JSON.stringify(current);
            chunks.push({
                modelsJson: prevSerialized,
                count: current.length,
                byteSize: Buffer.byteLength(prevSerialized, 'utf8'),
            });
            current = [model];
        }
        else {
            current = candidate;
        }
    }
    if (current.length > 0) {
        const serialized = JSON.stringify(current);
        chunks.push({
            modelsJson: serialized,
            count: current.length,
            byteSize: Buffer.byteLength(serialized, 'utf8'),
        });
    }
    return chunks;
}
function initFirebaseAdmin() {
    if (getApps().length > 0)
        return;
    const rawEnv = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (rawEnv) {
        const parsed = JSON.parse(rawEnv);
        initializeApp({ credential: cert(parsed) });
        return;
    }
    const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (credPath) {
        const parsed = JSON.parse(readFileSync(credPath, 'utf8'));
        initializeApp({ credential: cert(parsed) });
        return;
    }
    throw new Error('Missing Firebase credentials. Set FIREBASE_SERVICE_ACCOUNT (JSON string) or GOOGLE_APPLICATION_CREDENTIALS (file path).');
}
async function commitInBatches(db, operations) {
    for (let i = 0; i < operations.length; i += MAX_BATCH_OPS) {
        const slice = operations.slice(i, i + MAX_BATCH_OPS);
        const batch = db.batch();
        for (const op of slice) {
            op(batch);
        }
        await batch.commit();
    }
}
async function main() {
    const startedAt = Date.now();
    const isDryRun = process.argv.includes('--dry-run');
    console.log(`[sync] Fetching models from ${OPENROUTER_MODELS_URL}...`);
    const [payload, zdrIds] = await Promise.all([
        fetchJson(OPENROUTER_MODELS_URL, 30_000),
        fetchZdrModelIds(),
    ]);
    const rawModels = payload?.data ?? [];
    if (!Array.isArray(rawModels) || rawModels.length === 0) {
        throw new Error('OpenRouter API returned an empty or invalid models list.');
    }
    const models = rawModels.map((raw) => {
        const m = normalizeModel(raw);
        m.zdr = zdrIds.has(m.id);
        return m;
    });
    console.log(`[sync] Normalized ${models.length} models (${zdrIds.size} ZDR). Enriching top ${ENRICH_TOP_N} models with endpoints...`);
    await enrichTopModels(models);
    const chunks = buildChunks(models);
    const uniqueProviders = Array.from(new Set(models.map((m) => m.provider))).sort();
    const freeModels = models.filter((m) => m.pricing.isFree).length;
    const inputModalityCounts = {};
    const outputModalityCounts = {};
    for (const m of models) {
        for (const mod of m.architecture.inputModalities) {
            inputModalityCounts[mod] = (inputModalityCounts[mod] ?? 0) + 1;
        }
        for (const mod of m.architecture.outputModalities) {
            outputModalityCounts[mod] = (outputModalityCounts[mod] ?? 0) + 1;
        }
    }
    const lastSyncedAt = new Date().toISOString();
    const statsDoc = {
        totalModels: models.length,
        freeModels,
        uniqueProviderCount: uniqueProviders.length,
        uniqueProviders,
        modalityBreakdown: {
            input: inputModalityCounts,
            output: outputModalityCounts,
        },
        totalChunks: chunks.length,
        lastSyncedAt,
        syncDurationMs: Date.now() - startedAt,
    };
    console.log(`[sync] Prepared ${chunks.length} chunk(s), ${models.length} total models (${freeModels} free), ${uniqueProviders.length} providers.`);
    if (isDryRun) {
        console.log('[sync] Dry run complete. Stats summary:', JSON.stringify(statsDoc, null, 2));
        return;
    }
    initFirebaseAdmin();
    const db = getFirestore();
    // 1. Write catalog_chunks
    const chunkOps = chunks.map((chunk, index) => (batch) => {
        const ref = db.collection('catalog_chunks').doc(`chunk_${index}`);
        batch.set(ref, {
            chunkIndex: index,
            totalChunks: chunks.length,
            modelCount: chunk.count,
            byteSize: chunk.byteSize,
            modelsJson: chunk.modelsJson,
            updatedAt: lastSyncedAt,
        });
    });
    // Clean up any leftover chunk docs if catalog shrank
    const existingChunksSnap = await db.collection('catalog_chunks').listDocuments();
    for (const docRef of existingChunksSnap) {
        const match = /^chunk_(\d+)$/.exec(docRef.id);
        if (match && Number.parseInt(match[1], 10) >= chunks.length) {
            chunkOps.push((batch) => batch.delete(docRef));
        }
    }
    await commitInBatches(db, chunkOps);
    // 2. Write individual model documents for deep-linking & SEO
    const modelOps = models.map((model) => (batch) => {
        const ref = db.collection('models').doc(model.sanitizedId);
        batch.set(ref, {
            ...model,
            updatedAt: lastSyncedAt,
        });
    });
    await commitInBatches(db, modelOps);
    // 3. Write meta/stats
    await db.collection('meta').doc('stats').set(statsDoc);
    console.log(`[sync] Firestore sync completed in ${Date.now() - startedAt}ms.`);
}
main().catch((err) => {
    console.error('[sync] Fatal error:', err);
    process.exit(1);
});
