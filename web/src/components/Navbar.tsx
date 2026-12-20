import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, GitCompare, Moon, Search, Sun } from 'lucide-react';
import type { DataSourceMode } from '../types/catalog';

interface NavbarProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  compareCount: number;
  onOpenCompare: () => void;
  onOpenSearch: () => void;
  dataSource: DataSourceMode;
}

export function Navbar({
  darkMode,
  onToggleDarkMode,
  compareCount,
  onOpenCompare,
  onOpenSearch,
  dataSource,
}: NavbarProps) {
  const location = useLocation();
  const isModels = location.pathname.startsWith('/models');
  const isRankings =
    location.pathname.startsWith('/rankings') ||
    location.pathname.startsWith('/benchmarks') ||
    location.pathname.startsWith('/apps');
  const isChat = location.pathname.startsWith('/chat');

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-zinc-200 bg-white/90 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#07090E]/90">
      <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: SwitchAI cyan-indigo geometric switch emblem */}
        <Link to="/" className="flex shrink-0 items-center gap-2.5 text-slate-900 dark:text-white">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white shadow-sm"
            style={{ background: 'linear-gradient(135deg, var(--brand) 0%, var(--brand-secondary) 100%)' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M7 8h10l-3-3M17 16H7l3 3"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="font-display text-[17px] font-bold tracking-tight">
            Switch<span className="text-[var(--brand)]">AI</span>
          </span>
          <span
            className="hidden rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400 sm:inline-block"
            title={
              dataSource === 'firestore'
                ? 'Synced via Firestore'
                : 'Live SwitchAI catalog feed'
            }
          >
            router
          </span>
        </Link>

        {/* Right: Search + Dropdown Nav + Theme + Primary CTA */}
        <div className="flex items-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex h-8 w-36 items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-xs text-zinc-500 transition-colors hover:border-zinc-300 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-400 dark:hover:border-white/20 sm:w-52"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span>Search</span>
            </span>
            <kbd className="hidden rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-400 sm:inline-block">
              ⌘ K
            </kbd>
          </button>

          <nav className="flex items-center gap-3 sm:gap-4">
            {/* Models hover dropdown */}
            <div className="group relative">
              <Link
                to="/models"
                className={`inline-flex items-center gap-1 py-2 text-xs font-medium transition-colors sm:text-[13px] ${
                  isModels
                    ? 'text-zinc-900 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <span>Models</span>
                <ChevronDown className="hidden h-3 w-3 opacity-70 sm:inline-block" />
              </Link>
              <div className="invisible absolute right-0 top-full w-48 pt-1 opacity-0 transition-all duration-150 group-hover:visible group-hover:opacity-100">
                <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white p-1 shadow-xl dark:border-white/10 dark:bg-[#101317]">
                  <Link
                    to="/models"
                    className="flex items-center justify-between rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    <span>All models</span>
                    <span className="font-mono text-[10px] text-zinc-400">Live</span>
                  </Link>
                  <Link
                    to="/models?free=true"
                    className="block rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    Free models
                  </Link>
                  <Link
                    to="/models?modality=embeddings"
                    className="block rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    Embeddings
                  </Link>
                  <Link
                    to="/models?zdr=true"
                    className="block rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    ZDR endpoints
                  </Link>
                  <Link
                    to="/providers"
                    className="block rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    Providers
                  </Link>
                  <button
                    type="button"
                    onClick={onOpenCompare}
                    className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    <span>Compare</span>
                    {compareCount > 0 && (
                      <span className="font-mono text-[10px] text-[var(--brand)]">
                        {compareCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Rankings hover dropdown (100% internal routes) */}
            <div className="group relative">
              <Link
                to="/rankings"
                className={`inline-flex items-center gap-1 py-2 text-xs font-medium transition-colors sm:text-[13px] ${
                  isRankings
                    ? 'text-zinc-900 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <span>Rankings</span>
                <ChevronDown className="hidden h-3 w-3 opacity-70 sm:inline-block" />
              </Link>
              <div className="invisible absolute right-0 top-full w-52 pt-1 opacity-0 transition-all duration-150 group-hover:visible group-hover:opacity-100">
                <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white p-1 shadow-xl dark:border-white/10 dark:bg-[#101317]">
                  <Link
                    to="/rankings"
                    className="block rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    Model rankings
                  </Link>
                  <Link
                    to="/rankings/embeddings"
                    className="block rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    Embedding rankings
                  </Link>
                  <Link
                    to="/apps"
                    className="block rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    App rankings
                  </Link>
                  <Link
                    to="/benchmarks"
                    className="block rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    Benchmarks
                  </Link>
                  <Link
                    to="/providers"
                    className="block rounded-md px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-white/[0.06]"
                  >
                    Providers
                  </Link>
                </div>
              </div>
            </div>

            <a
              href="https://openrouter.ai/docs"
              target="_blank"
              rel="noreferrer"
              className="hidden text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white md:inline-block"
            >
              Docs
            </a>

            <Link
              to="/chat"
              className={`text-xs font-medium transition-colors sm:text-[13px] ${
                isChat
                  ? 'text-zinc-900 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              Chat
            </Link>

            <a
              href="vscode:extension/openrouter-hub.openrouter-hub"
              className="hidden text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white lg:inline-block"
            >
              VS Code
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {compareCount > 0 && (
              <button
                type="button"
                onClick={onOpenCompare}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-200 dark:hover:bg-white/10"
              >
                <GitCompare className="h-3.5 w-3.5" />
                <span className="tabular-nums">{compareCount}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <Link
              to="/chat"
              className="hidden h-8 items-center rounded-md bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--brand-fg)] transition-opacity hover:opacity-90 sm:inline-flex"
            >
              Playground
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
