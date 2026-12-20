import * as vscode from 'vscode';
import type { CatalogModel } from './types';

const CACHE_KEY = 'openrouterHub.catalogCache.v1';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes for live catalog freshness

interface CachedCatalog {
  models: CatalogModel[];
  fetchedAt: number;
  source: 'firestore-rest' | 'openrouter-api';
}

interface FirestoreDocument {
  name?: string;
  fields?: {
    chunkIndex?: { integerValue?: string };
    modelsJson?: { stringValue?: string };
  };
}

interface RawOpenRouterModel {
  id: string;
  name?: string;
  description?: string;
  created?: number;
  context_length?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
    image?: string;
    request?: string;
  };
  architecture?: {
    input_modalities?: string[];
    output_modalities?: string[];
  };
  top_provider?: {
    context_length?: number | null;
  };
  supported_parameters?: string[];
}

function toPerMillion(raw?: string): number {
  if (!raw) return 0;
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Number((parsed * 1_000_000).toFixed(6));
}

function normalizeRaw(raw: RawOpenRouterModel): CatalogModel {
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
      isFree:
        promptPerMillion === 0 &&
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

async function fetchFromFirestoreRest(projectId: string): Promise<CatalogModel[] | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId,
  )}/databases/(default)/documents/catalog_chunks?pageSize=50`;

  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return null;

  const json = (await res.json()) as { documents?: FirestoreDocument[] };
  const docs = json.documents ?? [];
  if (docs.length === 0) return null;

  const sorted = [...docs].sort((a, b) => {
    const idxA = Number(a.fields?.chunkIndex?.integerValue ?? 0);
    const idxB = Number(b.fields?.chunkIndex?.integerValue ?? 0);
    return idxA - idxB;
  });

  const models: CatalogModel[] = [];
  for (const doc of sorted) {
    const rawJson = doc.fields?.modelsJson?.stringValue;
    if (rawJson) {
      const parsed = JSON.parse(rawJson) as CatalogModel[];
      models.push(...parsed);
    }
  }

  return models.length > 0 ? models : null;
}

async function fetchFromOpenRouterApi(): Promise<CatalogModel[]> {
  const res = await fetch('https://openrouter.ai/api/v1/models?output_modalities=all', {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`OpenRouter API returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as { data?: RawOpenRouterModel[] };
  return (json.data ?? []).map(normalizeRaw);
}

export async function loadCatalogForExtension(
  context: vscode.ExtensionContext,
  forceRefresh = false,
): Promise<CachedCatalog> {
  if (!forceRefresh) {
    const cached = context.globalState.get<CachedCatalog>(CACHE_KEY);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS && cached.models.length > 0) {
      return cached;
    }
  }

  const projectId = vscode.workspace
    .getConfiguration('openrouterHub')
    .get<string>('firebaseProjectId', '')
    .trim();

  if (projectId) {
    try {
      const firestoreModels = await fetchFromFirestoreRest(projectId);
      if (firestoreModels && firestoreModels.length > 0) {
        const result: CachedCatalog = {
          models: firestoreModels,
          fetchedAt: Date.now(),
          source: 'firestore-rest',
        };
        await context.globalState.update(CACHE_KEY, result);
        return result;
      }
    } catch {
      // Fall back to OpenRouter public API
    }
  }

  const liveModels = await fetchFromOpenRouterApi();
  const result: CachedCatalog = {
    models: liveModels,
    fetchedAt: Date.now(),
    source: 'openrouter-api',
  };
  await context.globalState.update(CACHE_KEY, result);
  return result;
}
