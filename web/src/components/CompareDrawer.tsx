import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Terminal, Trash2 } from 'lucide-react';
import type { CatalogModel } from '../types/catalog';
import {
  estimateCostUsd,
  formatContextLength,
  formatPricePerMillion,
} from '../lib/format';
import { useEditorModal } from './AddToEditorModal';

interface CompareDrawerProps {
  open: boolean;
  onClose: () => void;
  models: CatalogModel[];
  onRemoveModel: (id: string) => void;
  onClearAll: () => void;
}

export function CompareDrawer({
  open,
  onClose,
  models,
  onRemoveModel,
  onClearAll,
}: CompareDrawerProps) {
  const [inputTokens, setInputTokens] = useState(10_000);
  const [outputTokens, setOutputTokens] = useState(2_000);
  const { openEditorModal } = useEditorModal();

  const minPromptPrice =
    models.length > 0 ? Math.min(...models.map((m) => m.pricing.promptPerMillion)) : 0;
  const maxContext =
    models.length > 0 ? Math.max(...models.map((m) => m.contextLength)) : 0;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="relative z-10 flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#18181B]"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Compare Models ({models.length}/4)
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Side-by-side pricing, context window, and run cost comparison.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {models.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 px-2.5 text-xs text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-5">
              {models.length === 0 ? (
                <div className="py-16 text-center text-xs text-zinc-500">
                  Select up to 4 models from the catalog to compare them side-by-side.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Prompt Cost Estimator
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-1.5 text-zinc-500">
                        <span>Input tokens</span>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={inputTokens}
                          onChange={(e) => setInputTokens(Math.max(0, Number(e.target.value)))}
                          className="h-7 w-24 rounded border border-zinc-200 bg-white px-2 font-mono tabular-nums text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-zinc-500">
                        <span>Output tokens</span>
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={outputTokens}
                          onChange={(e) => setOutputTokens(Math.max(0, Number(e.target.value)))}
                          className="h-7 w-24 rounded border border-zinc-200 bg-white px-2 font-mono tabular-nums text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/60">
                        <tr>
                          <th className="w-40 px-3.5 py-2.5 font-medium text-zinc-500">Metric</th>
                          {models.map((m) => (
                            <th key={m.id} className="min-w-[180px] px-3.5 py-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                                    {m.name}
                                  </div>
                                  <div className="font-mono text-[11px] font-normal text-zinc-500">
                                    {m.id}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onRemoveModel(m.id)}
                                  className="rounded p-0.5 text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                        <tr>
                          <td className="px-3.5 py-2.5 text-zinc-500">Est. Run Cost</td>
                          {models.map((m) => {
                            const cost = estimateCostUsd(m, inputTokens, outputTokens);
                            return (
                              <td key={m.id} className="px-3.5 py-2.5 font-mono font-semibold tabular-nums">
                                {cost === 0 ? '$0.00' : `$${cost.toFixed(6)}`}
                              </td>
                            );
                          })}
                        </tr>
                        <tr>
                          <td className="px-3.5 py-2.5 text-zinc-500">Input ($/M)</td>
                          {models.map((m) => {
                            const best = m.pricing.promptPerMillion === minPromptPrice;
                            return (
                              <td
                                key={m.id}
                                className={`px-3.5 py-2.5 font-mono tabular-nums ${
                                  best ? 'bg-emerald-500/10 font-semibold text-emerald-700 dark:text-emerald-400' : ''
                                }`}
                              >
                                {formatPricePerMillion(m.pricing.promptPerMillion)}
                              </td>
                            );
                          })}
                        </tr>
                        <tr>
                          <td className="px-3.5 py-2.5 text-zinc-500">Output ($/M)</td>
                          {models.map((m) => (
                            <td key={m.id} className="px-3.5 py-2.5 font-mono tabular-nums">
                              {formatPricePerMillion(m.pricing.completionPerMillion)}
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="px-3.5 py-2.5 text-zinc-500">Context Window</td>
                          {models.map((m) => {
                            const best = m.contextLength === maxContext;
                            return (
                              <td
                                key={m.id}
                                className={`px-3.5 py-2.5 font-mono tabular-nums ${
                                  best ? 'bg-zinc-100 font-semibold dark:bg-zinc-800/70' : ''
                                }`}
                              >
                                {formatContextLength(m.contextLength)}
                              </td>
                            );
                          })}
                        </tr>
                        <tr>
                          <td className="px-3.5 py-2.5 text-zinc-500">Editor</td>
                          {models.map((m) => (
                            <td key={m.id} className="px-3.5 py-2.5">
                              <button
                                type="button"
                                onClick={() => openEditorModal(m)}
                                className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                              >
                                <Terminal className="h-3 w-3" />
                                Add to Editor
                              </button>
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
