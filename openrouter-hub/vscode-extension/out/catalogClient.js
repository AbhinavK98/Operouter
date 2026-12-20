"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadCatalogForExtension = loadCatalogForExtension;
const vscode = __importStar(require("vscode"));
const CACHE_KEY = 'openrouterHub.catalogCache.v1';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes for live catalog freshness
function toPerMillion(raw) {
    if (!raw)
        return 0;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed < 0)
        return 0;
    return Number((parsed * 1_000_000).toFixed(6));
}
function normalizeRaw(raw) {
    const [provider = 'unknown'] = raw.id.split('/');
    const promptPerMillion = toPerMillion(raw.pricing?.prompt);
    const completionPerMillion = toPerMillion(raw.pricing?.completion);
    const imageCost = Number.parseFloat(raw.pricing?.image ?? '0') || 0;
    const requestCost = Number.parseFloat(raw.pricing?.request ?? '0') || 0;
    return {
        id: raw.id,
        sanitizedId: raw.id.replace(/\//g, '__'),
        name: raw.name || raw.id,
        provider,
        description: (raw.description ?? '').trim(),
        created: raw.created ?? 0,
        contextLength: raw.context_length ?? raw.top_provider?.context_length ?? 0,
        pricing: {
            promptPerMillion,
            completionPerMillion,
            isFree: promptPerMillion === 0 &&
                completionPerMillion === 0 &&
                imageCost === 0 &&
                requestCost === 0,
        },
        architecture: {
            inputModalities: raw.architecture?.input_modalities ?? ['text'],
            outputModalities: raw.architecture?.output_modalities ?? ['text'],
        },
        supportedParameters: Array.isArray(raw.supported_parameters)
            ? raw.supported_parameters
            : [],
    };
}
async function fetchFromFirestoreRest(projectId) {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/catalog_chunks?pageSize=50`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok)
        return null;
    const json = (await res.json());
    const docs = json.documents ?? [];
    if (docs.length === 0)
        return null;
    const sorted = [...docs].sort((a, b) => {
        const idxA = Number(a.fields?.chunkIndex?.integerValue ?? 0);
        const idxB = Number(b.fields?.chunkIndex?.integerValue ?? 0);
        return idxA - idxB;
    });
    const models = [];
    for (const doc of sorted) {
        const rawJson = doc.fields?.modelsJson?.stringValue;
        if (rawJson) {
            const parsed = JSON.parse(rawJson);
            models.push(...parsed);
        }
    }
    return models.length > 0 ? models : null;
}
async function fetchFromOpenRouterApi() {
    const res = await fetch('https://openrouter.ai/api/v1/models?output_modalities=all', {
        headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
        throw new Error(`OpenRouter API returned HTTP ${res.status}`);
    }
    const json = (await res.json());
    return (json.data ?? []).map(normalizeRaw);
}
async function loadCatalogForExtension(context, forceRefresh = false) {
    if (!forceRefresh) {
        const cached = context.globalState.get(CACHE_KEY);
        if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS && cached.models.length > 0) {
            return cached;
        }
    }
    const projectId = vscode.workspace
        .getConfiguration('openrouterHub')
        .get('firebaseProjectId', '')
        .trim();
    if (projectId) {
        try {
            const firestoreModels = await fetchFromFirestoreRest(projectId);
            if (firestoreModels && firestoreModels.length > 0) {
                const result = {
                    models: firestoreModels,
                    fetchedAt: Date.now(),
                    source: 'firestore-rest',
                };
                await context.globalState.update(CACHE_KEY, result);
                return result;
            }
        }
        catch {
            // Fall back to OpenRouter public API
        }
    }
    const liveModels = await fetchFromOpenRouterApi();
    const result = {
        models: liveModels,
        fetchedAt: Date.now(),
        source: 'openrouter-api',
    };
    await context.globalState.update(CACHE_KEY, result);
    return result;
}
//# sourceMappingURL=catalogClient.js.map