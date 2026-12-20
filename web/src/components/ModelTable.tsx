import { Link } from 'react-router-dom';
import { Bookmark, GitCompare, Terminal } from 'lucide-react';
import type { CatalogModel } from '../types/catalog';
import { ProviderIcon } from './ProviderIcon';
import {
  formatContextLength,
  formatGrowthPct,
  formatPricePerMillion,
  formatTokensCompact,
} from '../lib/format';
import { useEditorModal } from './AddToEditorModal';

interface ModelTableProps {
  models: CatalogModel[];
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  compareIds: string[];
  onToggleCompare: (id: string) => void;
}

export function ModelTable({
  models,
  favorites,
  onToggleFavorite,
  compareIds,
  onToggleCompare,
}: ModelTableProps) {
  const { openEditorModal } = useEditorModal();
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#18181B]">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
            <tr>
              <th className="px-3.5 py-2.5">Model Name &amp; ID</th>
              <th className="px-3.5 py-2.5 text-right">Context</th>
              <th className="px-3.5 py-2.5 text-right">Weekly</th>
              <th className="px-3.5 py-2.5 text-right">Speed</th>
              <th className="px-3.5 py-2.5 text-right">Input ($/M)</th>
              <th className="px-3.5 py-2.5 text-right">Output ($/M)</th>
              <th className="px-3.5 py-2.5">Modality</th>
              <th className="px-3.5 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {models.map((model) => {
              const isFav = favorites.includes(model.id);
              const isComp = compareIds.includes(model.id);
              return (
                <tr
                  key={model.id}
                  className="transition-colors duration-100 hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                >
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <ProviderIcon provider={model.provider} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/models/${model.id}`}
                            className="font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                          >
                            {model.name}
                          </Link>
                          {model.pricing.isFree && (
                            <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                              free
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {model.id}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatContextLength(model.contextLength)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                    {model.weeklyTokens ? (
                      <div className="flex flex-col items-end">
                        <span className="text-zinc-900 dark:text-zinc-100">
                          {formatTokensCompact(model.weeklyTokens)}
                        </span>
                        {model.weeklyGrowthPct != null && model.weeklyGrowthPct !== 0 && (
                          <span
                            className={`text-[10px] ${
                              model.weeklyGrowthPct > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {formatGrowthPct(model.weeklyGrowthPct)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                    {model.throughputP50Tps ? (
                      <div className="flex flex-col items-end">
                        <span>{Math.round(model.throughputP50Tps)} t/s</span>
                        {model.latencyP50Ms ? (
                          <span className="text-[10px] text-zinc-400">
                            {(model.latencyP50Ms / 1000).toFixed(2)}s
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {model.pricing.isFree
                      ? '$0.00'
                      : formatPricePerMillion(model.pricing.promptPerMillion)}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {model.pricing.isFree
                      ? '$0.00'
                      : formatPricePerMillion(model.pricing.completionPerMillion)}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {model.architecture.inputModalities.join('+')} →{' '}
                    {model.architecture.outputModalities.join('+')}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(model.id)}
                        className={`rounded p-1 ${
                          isFav
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                        title="Bookmark"
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleCompare(model.id)}
                        className={`rounded p-1 ${
                          isComp
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                        title="Compare"
                      >
                        <GitCompare className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditorModal(model)}
                        className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                      >
                        <Terminal className="h-3 w-3" />
                        Editor
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
