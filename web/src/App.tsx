import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import type { CatalogModel, CatalogStats, DataSourceMode, LiveProviderInfo } from './types/catalog';
import { loadCatalog } from './lib/catalogService';
import { fetchCatalogEnrichment } from './lib/publicStatsService';
import { useLocalStorage } from './hooks/useLocalStorage';
import { Navbar } from './components/Navbar';
import { CommandPalette } from './components/CommandPalette';
import { CompareDrawer } from './components/CompareDrawer';
import { EditorModalProvider } from './components/AddToEditorModal';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ModelDetailPage } from './pages/ModelDetailPage';
import { PlaygroundPage } from './pages/PlaygroundPage';
import { RankingsPage } from './pages/RankingsPage';
import { BenchmarksPage } from './pages/BenchmarksPage';
import { AppsPage } from './pages/AppsPage';
import { ProvidersPage } from './pages/ProvidersPage';

export type ThemeMode = 'light' | 'dark' | 'system';

const LIVE_POLL_INTERVAL_MS = 60_000;

export function App() {
  const [themeMode, setThemeMode] = useLocalStorage<ThemeMode>('openrouter_hub_theme', 'dark');
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : true,
  );
  const darkMode = themeMode === 'system' ? systemPrefersDark : themeMode === 'dark';
  const [favorites, setFavorites] = useLocalStorage<string[]>('openrouter_hub_favorites', []);
  const [compareIds, setCompareIds] = useLocalStorage<string[]>('openrouter_hub_compare', []);
  const [compareOpen, setCompareOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [models, setModels] = useState<CatalogModel[]>([]);
  const [stats, setStats] = useState<CatalogStats | null>(null);
  const [providers, setProviders] = useState<LiveProviderInfo[]>([]);
  const [source, setSource] = useState<DataSourceMode>('openrouter-live');
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchAll = useCallback(async (isBackground = false) => {
    try {
      setError(null);
      if (isBackground) setIsRefreshing(true);
      else setLoading(true);
      const data = await loadCatalog(true);
      setModels(data.models);
      setStats(data.stats);
      setProviders(data.providers);
      setSource(data.source);
      setLoading(false);

      // Non-blocking enrichment from OpenRouter public catalog/models/find
      void fetchCatalogEnrichment().then((enrichment) => {
        if (!enrichment) return;
        setModels((prev) =>
          prev.map((m) => {
            const extra = enrichment.bySlug[m.id];
            return extra ? { ...m, ...extra } : m;
          }),
        );
        setStats((prev) =>
          prev && Object.keys(enrichment.modalityCounts).length > 0
            ? { ...prev, modalityCounts: enrichment.modalityCounts }
            : prev,
        );
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch live SwitchAI catalog.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAll(true);
      }
    }, LIVE_POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [fetchAll]);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const comparedModels = useMemo(
    () => models.filter((m) => compareIds.includes(m.id)),
    [models, compareIds],
  );

  return (
    <BrowserRouter>
      <EditorModalProvider models={models}>
        <div className="min-h-screen overflow-x-clip bg-white text-zinc-900 dark:bg-[#07090E] dark:text-zinc-100">
        <Navbar
          darkMode={darkMode}
          onToggleDarkMode={() => setThemeMode(darkMode ? 'light' : 'dark')}
          compareCount={comparedModels.length}
          onOpenCompare={() => setCompareOpen(true)}
          onOpenSearch={() => setPaletteOpen(true)}
          dataSource={source}
        />

        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                models={models}
                stats={stats}
                loading={loading}
                isRefreshing={isRefreshing}
                onRefresh={() => void fetchAll(true)}
                darkMode={darkMode}
                themeMode={themeMode}
                onSetThemeMode={setThemeMode}
              />
            }
          />
          <Route
            path="/models"
            element={
              <CatalogPage
                models={models}
                stats={stats}
                loading={loading}
                error={error}
                favorites={favorites}
                onToggleFavorite={toggleFavorite}
                compareIds={compareIds}
                onToggleCompare={toggleCompare}
              />
            }
          />
          <Route
            path="/models/:author/*"
            element={
              <ModelDetailPage
                models={models}
                favorites={favorites}
                onToggleFavorite={toggleFavorite}
                compareIds={compareIds}
                onToggleCompare={toggleCompare}
                onOpenCompare={() => setCompareOpen(true)}
              />
            }
          />
          <Route
            path="/rankings"
            element={<RankingsPage models={models} stats={stats} loading={loading} />}
          />
          <Route
            path="/rankings/:modality"
            element={<RankingsPage models={models} stats={stats} loading={loading} />}
          />
          <Route
            path="/benchmarks"
            element={<BenchmarksPage models={models} loading={loading} />}
          />
          <Route path="/apps" element={<AppsPage models={models} />} />
          <Route
            path="/providers"
            element={<ProvidersPage providers={providers} models={models} loading={loading} />}
          />
          <Route path="/chat" element={<PlaygroundPage models={models} />} />
        </Routes>

        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          models={models}
        />

        <CompareDrawer
          open={compareOpen}
          onClose={() => setCompareOpen(false)}
          models={comparedModels}
          onRemoveModel={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
          onClearAll={() => setCompareIds([])}
        />
        </div>
      </EditorModalProvider>
    </BrowserRouter>
  );
}
export default App;
