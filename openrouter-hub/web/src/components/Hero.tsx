import { motion } from 'framer-motion';
import { Sparkles, Terminal, Zap, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CatalogStats } from '../types/catalog';
import { formatRelativeTime } from '../lib/format';

interface HeroProps {
  stats: CatalogStats | null;
}

export function Hero({ stats }: HeroProps) {
  return (
    <section className="relative overflow-hidden border-b border-slate-200/80 bg-slate-50/70 dark:border-slate-800/80 dark:bg-surface-950">
      <div className="bg-grid-pattern pointer-events-none absolute inset-0 opacity-70" />
      <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-indigo-500/15 blur-3xl dark:bg-indigo-500/20" />

      <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center"
        >
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.05, duration: 0.35 }}
              className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span>
                {stats
                  ? `${stats.totalModels} models synced • ${stats.freeModels} free • Updated ${formatRelativeTime(stats.lastSyncedAt)}`
                  : 'Syncing OpenRouter public catalog...'}
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.4 }}
              className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-5xl"
            >
              Every AI Model.{' '}
              <span className="bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 bg-clip-text text-transparent">
                Zero-Cost Stack.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.16, duration: 0.4 }}
              className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base"
            >
              Explore OpenRouter&apos;s full model catalog, compare pricing and context windows side-by-side,
              test prompts in the BYOK playground, and launch any model directly in VS Code.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22, duration: 0.4 }}
              className="mt-6 flex flex-wrap items-center gap-3"
            >
              <Link
                to="/chat"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
              >
                <Sparkles className="h-4 w-4" />
                Open BYOK Playground
              </Link>
              <a
                href="#catalog"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-surface-900 dark:text-slate-200 dark:hover:border-slate-700"
              >
                <Terminal className="h-4 w-4 text-indigo-500" />
                Browse {stats?.totalModels ?? '300+'} Models
              </a>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.4 }}
            className="grid w-full grid-cols-3 gap-3 lg:w-auto lg:min-w-[360px]"
          >
            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur dark:border-slate-800/80 dark:bg-surface-900/70">
              <Layers className="h-4 w-4 text-indigo-500" />
              <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {stats?.totalModels ?? '—'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Models</div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur dark:border-slate-800/80 dark:bg-surface-900/70">
              <Zap className="h-4 w-4 text-emerald-500" />
              <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {stats?.freeModels ?? '—'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Free Models</div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur dark:border-slate-800/80 dark:bg-surface-900/70">
              <Terminal className="h-4 w-4 text-cyan-500" />
              <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {stats?.uniqueProviderCount ?? '—'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Providers</div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
