import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, ArrowRight, Terminal, MessageSquare, Layers } from 'lucide-react';
import type { CatalogModel } from '../types/catalog';
import { ProviderIcon } from './ProviderIcon';
import { formatContextLength, formatPricePerMillion } from '../lib/format';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  models: CatalogModel[];
}

export function CommandPalette({ open, onClose, models }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return models.slice(0, 8);
    return models
      .filter((m) => `${m.name} ${m.id} ${m.provider}`.toLowerCase().includes(q))
      .slice(0, 10);
  }, [models, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (results.length > 0 ? (i + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) =>
          results.length > 0 ? (i - 1 + results.length) % results.length : 0,
        );
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        navigate(`/models/${results[activeIndex].id}`);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, results, activeIndex, navigate, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[6vh] sm:px-4 sm:pt-[14vh]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#18181B]"
          >
            <div className="flex items-center border-b border-zinc-200 px-3.5 dark:border-zinc-800">
              <Search className="h-4 w-4 shrink-0 text-zinc-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search models by name, provider, or author/slug..."
                className="h-11 w-full bg-transparent px-3 text-sm text-zinc-900 placeholder-zinc-400 outline-none dark:text-zinc-100"
              />
              <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-1.5">
              {results.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  No models matching &ldquo;{query}&rdquo;
                </div>
              ) : (
                results.map((model, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        navigate(`/models/${model.id}`);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left transition-colors duration-100 ${
                        selected
                          ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5 pr-3">
                        <ProviderIcon provider={model.provider} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{model.name}</div>
                          <div className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                            {model.id}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                        <span>{formatContextLength(model.contextLength)}</span>
                        <span
                          className={
                            model.pricing.isFree
                              ? 'rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-400'
                              : ''
                          }
                        >
                          {formatPricePerMillion(model.pricing.promptPerMillion)}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 opacity-60" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-3.5 py-2 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    navigate('/models');
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-200"
                >
                  <Layers className="h-3 w-3" />
                  All Models
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/chat');
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-200"
                >
                  <MessageSquare className="h-3 w-3" />
                  Chat Playground
                </button>
              </div>
              <span className="hidden items-center gap-1 sm:inline-flex">
                <Terminal className="h-3 w-3" />
                ↑↓ to navigate, ↵ to open
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
