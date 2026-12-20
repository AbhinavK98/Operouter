import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, GitCompare, Menu, Moon, Search, Sun, X } from 'lucide-react';
import type { DataSourceMode } from '../types/catalog';
import { useEditorModal } from './AddToEditorModal';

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const { openEditorModal } = useEditorModal();

  const isModels = location.pathname.startsWith('/models');
  const isRankings =
    location.pathname.startsWith('/rankings') ||
    location.pathname.startsWith('/benchmarks') ||
    location.pathname.startsWith('/apps');
  const isChat = location.pathname.startsWith('/chat');

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#07090E]/95">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
        {/* Left: SwitchAI cyan-indigo geometric switch emblem */}
        <Link to="/" className="flex shrink-0 items-center gap-2 text-slate-900 dark:text-white sm:gap-2.5">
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

        {/* Right: Desktop full bar / Mobile compact icons + hamburger */}
        <div className="flex items-center gap-2 sm:gap-4">
          {/* Desktop Search */}
          <button
            type="button"
            onClick={onOpenSearch}
            className="hidden h-8 w-44 items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-xs text-zinc-500 transition-colors hover:border-zinc-300 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-400 dark:hover:border-white/20 md:flex lg:w-52"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span>Search</span>
            </span>
            <kbd className="hidden rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-400 lg:inline-block">
              ⌘ K
            </kbd>
          </button>

          {/* Desktop Nav */}
          <nav className="hidden items-center gap-4 md:flex">
            <div className="group relative">
              <Link
                to="/models"
                className={`inline-flex items-center gap-1 py-2 text-[13px] font-medium transition-colors ${
                  isModels
                    ? 'text-zinc-900 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <span>Models</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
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

            <div className="group relative">
              <Link
                to="/rankings"
                className={`inline-flex items-center gap-1 py-2 text-[13px] font-medium transition-colors ${
                  isRankings
                    ? 'text-zinc-900 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <span>Rankings</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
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
              className="hidden text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white lg:inline-block"
            >
              Docs
            </a>

            <Link
              to="/chat"
              className={`text-[13px] font-medium transition-colors ${
                isChat
                  ? 'text-zinc-900 dark:text-white'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
              }`}
            >
              Chat
            </Link>

            <button
              type="button"
              onClick={() => openEditorModal()}
              className="hidden text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white lg:inline-block"
            >
              Editors
            </button>
          </nav>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Mobile Search Icon */}
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search models"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/[0.06] md:hidden"
            >
              <Search className="h-4 w-4" />
            </button>

            {compareCount > 0 && (
              <button
                type="button"
                onClick={onOpenCompare}
                aria-label={`Compare ${compareCount} models`}
                className="inline-flex h-9 items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-white/10 dark:bg-[#111622] dark:text-zinc-200 dark:hover:bg-white/10 md:h-8 md:px-2.5"
              >
                <GitCompare className="h-3.5 w-3.5" />
                <span className="tabular-nums">{compareCount}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/[0.06] dark:hover:text-zinc-100 md:h-8 md:w-8"
            >
              {darkMode ? <Sun className="h-4 w-4 md:h-3.5 md:w-3.5" /> : <Moon className="h-4 w-4 md:h-3.5 md:w-3.5" />}
            </button>

            <Link
              to="/chat"
              className="hidden h-8 items-center rounded-md bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--brand-fg)] transition-opacity hover:opacity-90 md:inline-flex"
            >
              Playground
            </Link>

            {/* Mobile Hamburger Menu Button */}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200 text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-white/10 dark:text-zinc-200 dark:hover:bg-white/[0.06] md:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            aria-label="Mobile navigation"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="overflow-hidden border-t border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-[#07090E] md:hidden"
          >
            <div className="max-h-[calc(100dvh-3.5rem)] space-y-5 overflow-y-auto px-4 py-5">
              <div>
                <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Models
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-sm">
                  <MobileLink to="/models" label="All models" />
                  <MobileLink to="/models?free=true" label="Free models" />
                  <MobileLink to="/models?modality=embeddings" label="Embeddings" />
                  <MobileLink to="/models?zdr=true" label="ZDR endpoints" />
                </div>
              </div>

              <div>
                <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Rankings &amp; Directory
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-sm">
                  <MobileLink to="/rankings" label="Model rankings" />
                  <MobileLink to="/rankings/embeddings" label="Embedding rankings" />
                  <MobileLink to="/apps" label="App rankings" />
                  <MobileLink to="/benchmarks" label="Benchmarks" />
                  <MobileLink to="/providers" label="Providers" />
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenCompare();
                    }}
                    className="rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-2.5 text-left text-xs font-medium text-zinc-800 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-200"
                  >
                    Compare{compareCount > 0 ? ` (${compareCount})` : ''}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2 border-t border-zinc-200 pt-4 dark:border-white/[0.08]">
                <Link
                  to="/chat"
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-fg)]"
                >
                  Open Playground
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href="https://openrouter.ai/docs"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 dark:border-white/10 dark:text-zinc-300"
                  >
                    API Docs
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      openEditorModal();
                    }}
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 dark:border-white/10 dark:text-zinc-300"
                  >
                    Add to Editor
                  </button>
                </div>
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

function MobileLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="rounded-lg border border-zinc-200/80 bg-zinc-50 px-3 py-2.5 text-xs font-medium text-zinc-800 active:bg-zinc-100 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-200"
    >
      {label}
    </Link>
  );
}
