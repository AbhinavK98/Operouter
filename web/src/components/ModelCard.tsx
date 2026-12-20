import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Check, Copy, GitCompare, Terminal } from 'lucide-react';
import type { CatalogModel } from '../types/catalog';
import { ProviderIcon } from './ProviderIcon';
import {
  formatContextLength,
  formatGrowthPct,
  formatPricePerMillion,
  formatTokensCompact,
} from '../lib/format';
import { useEditorModal } from './AddToEditorModal';

interface ModelCardProps {
  model: CatalogModel;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  isCompared: boolean;
  onToggleCompare: (id: string) => void;
}

export function ModelCard({
  model,
  isFavorite,
  onToggleFavorite,
  isCompared,
  onToggleCompare,
}: ModelCardProps) {
  const [copied, setCopied] = useState(false);
  const { openEditorModal } = useEditorModal();

  const handleCopyId = () => {
    void navigator.clipboard.writeText(model.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const addedDate = model.created
    ? new Date(model.created * 1000).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  return (
    <div
      className={`rounded-lg border bg-white px-4 py-3.5 transition-colors duration-150 dark:bg-[#0D111A] sm:px-5 sm:py-4 ${
        isCompared
          ? 'border-zinc-900 dark:border-[var(--brand)]'
          : 'border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/70 dark:border-zinc-800 dark:hover:border-zinc-700 dark:hover:bg-[#16171B]'
      }`}
    >
      {/* Top Line */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ProviderIcon provider={model.provider} size="sm" />
          <Link
            to={`/models/${model.id}`}
            className="truncate text-sm font-semibold text-zinc-900 hover:underline dark:text-white"
          >
            {model.name}
          </Link>

          {model.pricing.isFree && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-[var(--brand)]">
              free
            </span>
          )}
          {model.zdr && (
            <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              ZDR
            </span>
          )}

          <button
            type="button"
            onClick={handleCopyId}
            title={`Copy ${model.id}`}
            className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono text-[11px] text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <span className="max-w-[200px] truncate">{model.id}</span>
            {copied ? (
              <Check className="h-3 w-3 text-emerald-600 dark:text-[var(--brand)]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>

          {/* Modality flow micro-badge */}
          <span className="hidden items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 sm:inline-flex">
            {model.architecture.inputModalities.join('+')} →{' '}
            {model.architecture.outputModalities.join('+')}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleFavorite(model.id)}
            title={isFavorite ? 'Remove bookmark' : 'Bookmark'}
            className={`rounded-md p-1.5 transition-colors ${
              isFavorite
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onToggleCompare(model.id)}
            title={isCompared ? 'Remove from comparison' : 'Compare'}
            className={`rounded-md p-1.5 transition-colors ${
              isCompared
                ? 'bg-zinc-900 text-white dark:bg-[var(--brand)] dark:text-[var(--brand-fg)]'
                : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openEditorModal(model)}
            className="hidden items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#18191D] dark:text-zinc-200 dark:hover:border-zinc-600 sm:inline-flex"
          >
            <Terminal className="h-3 w-3" />
            Add to Editor
          </button>
        </div>
      </div>

      {/* Middle: Description */}
      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
        {model.description || 'No description provided.'}
      </p>

      {/* Bottom Metadata Line (matching openrouter.ai/models with live weekly usage & perf) */}
      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
        <span>by {model.provider}</span>
        {addedDate && (
          <>
            <span>·</span>
            <span>{addedDate}</span>
          </>
        )}
        <span>·</span>
        <span>{formatContextLength(model.contextLength)} context</span>
        <span>·</span>
        <span>
          {model.pricing.isFree
            ? '$0/M in'
            : `${formatPricePerMillion(model.pricing.promptPerMillion)} in`}
        </span>
        <span>·</span>
        <span>
          {model.pricing.isFree
            ? '$0/M out'
            : `${formatPricePerMillion(model.pricing.completionPerMillion)} out`}
        </span>
        {model.weeklyTokens ? (
          <>
            <span>·</span>
            <span className="font-medium text-zinc-800 dark:text-zinc-200">
              {formatTokensCompact(model.weeklyTokens)}/wk
            </span>
            {model.weeklyGrowthPct != null && model.weeklyGrowthPct !== 0 && (
              <span
                className={
                  model.weeklyGrowthPct > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {formatGrowthPct(model.weeklyGrowthPct)}
              </span>
            )}
          </>
        ) : null}
        {model.throughputP50Tps ? (
          <>
            <span>·</span>
            <span>{Math.round(model.throughputP50Tps)} tok/s</span>
          </>
        ) : null}
        {model.latencyP50Ms ? (
          <>
            <span>·</span>
            <span>{(model.latencyP50Ms / 1000).toFixed(2)}s TTFT</span>
          </>
        ) : null}
        {model.topCategories?.slice(0, 2).map((c) => (
          <span
            key={c.category}
            className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] capitalize text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
          >
            #{c.rank} {c.category}
          </span>
        ))}
      </div>
    </div>
  );
}
