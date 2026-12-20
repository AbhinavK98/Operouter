import type { CatalogModel } from '../types/catalog';

export function formatPricePerMillion(value: number): string {
  if (value <= 0) return 'Free';
  if (value < 0.01) return `$${value.toFixed(4)}/M`;
  if (value < 1) return `$${value.toFixed(3)}/M`;
  return `$${value.toFixed(2)}/M`;
}

export function formatContextLength(tokens: number): string {
  if (!tokens || tokens <= 0) return 'N/A';
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    const k = Math.round(tokens / 1_000);
    return `${k}K`;
  }
  return `${tokens}`;
}

export function formatTokensCompact(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return '0';
  if (tokens >= 1e12) {
    const t = tokens / 1e12;
    return `${t >= 100 ? t.toFixed(1) : t.toFixed(t >= 10 ? 1 : 2)}T`;
  }
  if (tokens >= 1e9) {
    const b = tokens / 1e9;
    return `${b >= 100 ? b.toFixed(0) : b.toFixed(1)}B`;
  }
  if (tokens >= 1e6) {
    const m = tokens / 1e6;
    return `${m >= 100 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (tokens >= 1e3) {
    return `${Math.round(tokens / 1e3)}K`;
  }
  return `${Math.round(tokens)}`;
}

export function formatGrowthPct(pct: number): string {
  const rounded = Math.round(pct);
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

export function formatRelativeTime(isoString?: string): string {
  if (!isoString) return 'Just now';
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return 'Recently';
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function getVsCodeDeepLink(modelId: string): string {
  return `vscode://openrouter-hub.openrouter-hub/select?model=${encodeURIComponent(modelId)}`;
}

export function sanitizeModelId(id: string): string {
  return id.replace(/\//g, '__');
}

export function estimateCostUsd(
  model: CatalogModel,
  inputTokens: number,
  outputTokens: number,
): number {
  const inputCost = (inputTokens / 1_000_000) * model.pricing.promptPerMillion;
  const outputCost = (outputTokens / 1_000_000) * model.pricing.completionPerMillion;
  return inputCost + outputCost;
}

export function downloadModelsAsJson(models: CatalogModel[], filename = 'openrouter-models.json'): void {
  const blob = new Blob([JSON.stringify(models, null, 2)], { type: 'application/json' });
  triggerDownload(blob, filename);
}

export function downloadModelsAsCsv(models: CatalogModel[], filename = 'openrouter-models.csv'): void {
  const headers = [
    'id',
    'name',
    'provider',
    'contextLength',
    'promptPerMillion',
    'completionPerMillion',
    'isFree',
    'inputModalities',
    'outputModalities',
    'supportedParameters',
  ];

  const escapeCsv = (val: string | number | boolean): string => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = models.map((m) =>
    [
      m.id,
      m.name,
      m.provider,
      m.contextLength,
      m.pricing.promptPerMillion,
      m.pricing.completionPerMillion,
      m.pricing.isFree,
      m.architecture.inputModalities.join('|'),
      m.architecture.outputModalities.join('|'),
      m.supportedParameters.join('|'),
    ]
      .map(escapeCsv)
      .join(','),
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
