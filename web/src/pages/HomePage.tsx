import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpDown,
  AudioLines,
  Binary,
  Check,
  GitBranch,
  Image as ImageIcon,
  Mic,
  Monitor,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Sun,
  Terminal,
  Type,
  Video,
  Volume2,
} from 'lucide-react';
import type { CatalogModel, CatalogStats } from '../types/catalog';
import {
  formatContextLength,
  formatGrowthPct,
  formatPricePerMillion,
  formatTokensCompact,
} from '../lib/format';
import { useEditorModal } from '../components/AddToEditorModal';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { HeroOrbitStage } from '../components/MultimodalOrbit';
import { RoutingFlowCard } from '../components/RoutingFlowCard';
import { ProviderFailoverCard } from '../components/ProviderFailoverCard';
import { UsageDashboardCard } from '../components/UsageDashboardCard';
import { PolicyControlCard } from '../components/PolicyControlCard';
import { UseYourAgentButton } from '../components/AgentPromptDialog';
import { ProviderIcon } from '../components/ProviderIcon';
import type { ThemeMode } from '../App';

interface HomePageProps {
  models: CatalogModel[];
  stats: CatalogStats | null;
  loading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  darkMode: boolean;
  themeMode: ThemeMode;
  onSetThemeMode: (mode: ThemeMode) => void;
}

type ModalityTab =
  | 'text'
  | 'image'
  | 'video'
  | 'speech'
  | 'transcription'
  | 'embeddings'
  | 'rerank'
  | 'decisions'
  | 'audio';

const MODALITY_TABS: { id: ModalityTab; label: string; icon: typeof Type }[] = [
  { id: 'text', label: 'Text', icon: Type },
  { id: 'image', label: 'Image', icon: ImageIcon },
  { id: 'video', label: 'Video', icon: Video },
  { id: 'speech', label: 'Speech', icon: Volume2 },
  { id: 'transcription', label: 'Transcription', icon: Mic },
  { id: 'embeddings', label: 'Embeddings', icon: Binary },
  { id: 'rerank', label: 'Rerank', icon: ArrowUpDown },
  { id: 'decisions', label: 'Decisions', icon: GitBranch },
  { id: 'audio', label: 'Audio', icon: AudioLines },
];

const SUPPORTED_LABS = [
  { name: 'OpenAI', accentClass: 'group-hover:text-zinc-900 dark:group-hover:text-white' },
  { name: 'Anthropic', accentClass: 'group-hover:text-amber-600 dark:group-hover:text-amber-200' },
  { name: 'Google', accentClass: 'group-hover:text-sky-600 dark:group-hover:text-sky-400' },
  { name: 'DeepSeek', accentClass: 'group-hover:text-blue-600 dark:group-hover:text-blue-400' },
  { name: 'NVIDIA', accentClass: 'group-hover:text-lime-600 dark:group-hover:text-[#84CC16]' },
  { name: 'Meta', accentClass: 'group-hover:text-blue-600 dark:group-hover:text-blue-400' },
  { name: 'Mistral', accentClass: 'group-hover:text-orange-600 dark:group-hover:text-orange-400' },
  { name: 'Qwen', accentClass: 'group-hover:text-violet-600 dark:group-hover:text-violet-400' },
];

const POLICY_CHECKLIST = [
  'SSO and SCIM',
  'Zero data retention',
  'EU & US in-region routing',
  'Workspaces and budgets',
  'Bring your own keys',
  'Audit logs',
  'Private endpoints & providers',
  'Uptime SLAs',
];

function stripProviderName(name: string): string {
  const idx = name.indexOf(':');
  return idx !== -1 ? name.slice(idx + 1).trim() : name.trim();
}

export function HomePage({
  models,
  stats,
  loading,
  isRefreshing,
  onRefresh,
  darkMode,
  themeMode,
  onSetThemeMode,
}: HomePageProps) {
  const [activeModality, setActiveModality] = useState<ModalityTab>('text');
  const [orbitPaused, setOrbitPaused] = useState(false);
  const { openEditorModal } = useEditorModal();

  const modalityCounts = useMemo(() => {
    const counts: Record<ModalityTab, number> = {
      text: 0,
      image: 0,
      video: 0,
      speech: 0,
      transcription: 0,
      embeddings: 0,
      rerank: 0,
      decisions: 0,
      audio: 0,
    };
    if (stats?.modalityCounts) {
      for (const key of Object.keys(counts) as ModalityTab[]) {
        counts[key] = stats.modalityCounts[key] ?? 0;
      }
      return counts;
    }
    for (const m of models) {
      if (m.id.startsWith('~')) continue;
      for (const mod of m.architecture.outputModalities) {
        if (mod in counts) {
          counts[mod as ModalityTab] += 1;
        }
      }
    }
    return counts;
  }, [models, stats]);

  const tabModels = useMemo(() => {
    const clean = models.filter(
      (m) =>
        !m.id.startsWith('~') &&
        !m.id.endsWith(':batch') &&
        !m.id.endsWith(':tee') &&
        (activeModality !== 'text' || m.contextLength > 0),
    );
    const matching = clean.filter((m) => m.architecture.outputModalities.includes(activeModality));
    const hasUsage = matching.some((m) => (m.weeklyTokens ?? 0) > 0);
    return matching
      .sort((a, b) => {
        if (hasUsage) {
          const diff = (b.weeklyTokens ?? 0) - (a.weeklyTokens ?? 0);
          if (diff !== 0) return diff;
        }
        return b.created - a.created;
      })
      .slice(0, 6);
  }, [models, activeModality]);

  const totalWeeklyTokens = useMemo(
    () => models.reduce((sum, m) => sum + (m.weeklyTokens ?? 0), 0),
    [models],
  );

  return (
    <div className="bg-white text-zinc-900 dark:bg-[#07090E] dark:text-[#FCFCFE]">
      {/* 1. Full-Bleed Hero with Sweeping Orbital Constellation */}
      <section className="relative min-h-[500px] overflow-hidden border-b border-zinc-200 bg-white dark:border-white/[0.06] dark:bg-[#06080D] sm:min-h-[590px] lg:min-h-[640px]">
        <HeroOrbitStage models={models} isPaused={orbitPaused} darkMode={darkMode} />
        {/* Extra mobile readability scrim so text pops crisply over orbit rings on phones */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-b from-white/90 via-white/80 to-white/65 dark:from-[#06080D]/85 dark:via-[#06080D]/75 dark:to-[#06080D]/60 lg:hidden"
        />

        <div className="pointer-events-none relative z-30 mx-auto flex min-h-[500px] max-w-[1320px] items-center px-5 py-12 sm:min-h-[590px] sm:px-8 sm:py-16 lg:min-h-[640px] lg:px-10">
          <div className="pointer-events-auto w-full max-w-lg">
            <h1 className="text-[36px] font-bold leading-[1.04] tracking-tight text-zinc-900 dark:text-white sm:text-[48px] lg:text-[58px]">
              The future is
              <br />
              multi-model
            </h1>
            <p className="mt-4 max-w-md text-[14px] leading-relaxed text-zinc-600 dark:text-zinc-400 sm:mt-5 sm:text-[15px]">
              Run all your AI workloads securely on one neutral platform, with the best model at
              the best intelligence per dollar.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:mt-7 sm:gap-3">
              <Link
                to="/chat"
                className="inline-flex h-10 items-center rounded-md bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-fg)] transition-opacity hover:opacity-90 sm:px-5"
              >
                Open Playground
              </Link>
              <UseYourAgentButton totalModels={stats?.totalModels ?? models.length} />
            </div>

            {/* Inline 3-column KPI strip matching openrouter.ai hero */}
            <dl className="mt-8 grid max-w-sm grid-cols-3 gap-4 sm:mt-9 sm:max-w-none sm:flex sm:flex-wrap sm:items-baseline sm:gap-12">
              <div>
                <dd className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-white sm:text-[22px]">
                  {totalWeeklyTokens > 0
                    ? `${formatTokensCompact(totalWeeklyTokens)}+`
                    : `${stats?.freeModels ?? 0}`}
                </dd>
                <dt className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 sm:text-xs">
                  {totalWeeklyTokens > 0 ? 'weekly tokens' : 'free models'}
                </dt>
              </div>
              <div>
                <dd className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-white sm:text-[22px]">
                  <AnimatedNumber value={stats?.uniqueProviderCount ?? 0} suffix="+" />
                </dd>
                <dt className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 sm:text-xs">providers</dt>
              </div>
              <div>
                <dd className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-white sm:text-[22px]">
                  <AnimatedNumber value={stats?.totalModels ?? 0} suffix="+" />
                </dd>
                <dt className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 sm:text-xs">models</dt>
              </div>
            </dl>

            {/* Whisper-quiet live sync & orbit controls + VS Code link */}
            <div className="mt-6 flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${orbitPaused ? 'bg-zinc-500' : 'bg-emerald-500'}`}
                />
                {stats ? `${stats.zdrCount ?? 0} ZDR · ${stats.syncDurationMs ?? 0} ms` : 'Syncing live API'}
              </span>
              <button
                type="button"
                onClick={() => setOrbitPaused((p) => !p)}
                aria-label={orbitPaused ? 'Resume orbit animation' : 'Pause orbit animation'}
                className="inline-flex items-center gap-1 rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] hover:text-zinc-900 dark:border-white/10 dark:hover:text-zinc-200"
              >
                {orbitPaused ? <Play className="h-2.5 w-2.5" /> : <Pause className="h-2.5 w-2.5" />}
                {orbitPaused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                aria-label="Refresh live SwitchAI catalog data"
                className="inline-flex items-center gap-1 rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] hover:text-zinc-900 disabled:opacity-50 dark:border-white/10 dark:hover:text-zinc-200"
              >
                <RefreshCw className={`h-2.5 w-2.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Sync
              </button>
              <button
                type="button"
                onClick={() => openEditorModal()}
                className="inline-flex items-center gap-1 text-[10px] underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900 dark:decoration-white/20 dark:hover:text-zinc-200"
              >
                <Terminal className="h-2.5 w-2.5" />
                Add to editor
              </button>
              <span className="hidden text-[10px] text-zinc-400 dark:text-zinc-500 sm:inline">
                · Drag orbit to rotate
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Supported Labs Monochrome Strip (hover highlights brand color) */}
      <section className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
          {SUPPORTED_LABS.map((lab) => (
            <Link
              key={lab.name}
              to={`/models?q=${encodeURIComponent(lab.name)}`}
              className="group inline-flex items-center gap-2 text-zinc-400 transition-colors dark:text-zinc-600"
            >
              <span
                className={`text-[15px] font-semibold tracking-tight transition-colors ${lab.accentClass}`}
              >
                {lab.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. "One API for every model" Section (3x2 grid) */}
      <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-16">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
              One API for every model
            </h2>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              {stats ? `${stats.totalModels}+` : '700+'} models for text, images, video, audio,
              and more from {stats ? `${stats.uniqueProviderCount}+` : '100+'} providers.
            </p>
          </div>
          <Link
            to="/models"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
          >
            Discover models
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-7 flex items-center gap-6 overflow-x-auto border-b border-zinc-200 dark:border-white/10">
          {MODALITY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeModality === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveModality(tab.id)}
                className={`relative flex shrink-0 items-center gap-1.5 pb-3 text-xs font-medium transition-colors ${
                  active
                    ? 'text-[var(--brand)]'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">
                  {modalityCounts[tab.id]}
                </span>
                {active && (
                  <motion.span
                    layoutId="home-modality-underline"
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="absolute inset-x-0 -bottom-px h-0.5 bg-[var(--brand)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-20 rounded-xl border border-zinc-200 skeleton-shimmer dark:border-white/10"
              />
            ))}
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {tabModels.map((model) => (
              <Link
                key={model.id}
                to={`/models/${model.id}`}
                className="group flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/40 px-4 py-3.5 transition-colors duration-150 hover:border-zinc-300 hover:bg-zinc-50 dark:border-white/[0.08] dark:bg-[#0D111A] dark:hover:border-white/20 dark:hover:bg-[#13171C]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ProviderIcon provider={model.provider} size="md" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-zinc-900 group-hover:underline dark:text-zinc-100">
                      {stripProviderName(model.name)}
                    </div>
                    <div className="truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {model.id}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-0.5 text-right font-mono text-[11px] tabular-nums">
                  {model.weeklyTokens ? (
                    <>
                      <span className="font-medium text-zinc-900 dark:text-zinc-100">
                        {formatTokensCompact(model.weeklyTokens)}
                      </span>
                      {model.weeklyGrowthPct != null && model.weeklyGrowthPct !== 0 ? (
                        <span
                          className={
                            model.weeklyGrowthPct > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {formatGrowthPct(model.weeklyGrowthPct)}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <span className="text-zinc-800 dark:text-zinc-200">
                        {formatContextLength(model.contextLength)}
                      </span>
                      <span
                        className={
                          model.pricing.isFree
                            ? 'text-emerald-600 dark:text-[var(--brand)]'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }
                      >
                        {model.pricing.isFree
                          ? 'Free'
                          : formatPricePerMillion(model.pricing.promptPerMillion)}
                      </span>
                    </>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 4. Feature Row 1: Better, faster, cheaper. Get all three. */}
      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 sm:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-zinc-900 dark:text-white">
              Better, faster,
              <br />
              cheaper. Get all three.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              SwitchAI picks the model and provider for each request using live data from across
              the marketplace, so your responses come back faster, fail less, and only cost what
              the task needs.
            </p>
            <Link
              to="/models"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              Compare models <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="lg:col-span-7">
            <RoutingFlowCard models={models} />
          </div>
        </div>
      </section>

      {/* 5. Feature Row 2: Stay up through outages and rate limits */}
      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 sm:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="order-2 lg:order-1 lg:col-span-7">
            <ProviderFailoverCard />
          </div>

          <div className="order-1 lg:order-2 lg:col-span-5">
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-zinc-900 dark:text-white">
              Stay up through
              <br />
              outages and rate limits
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Failover is on by default, so you don&apos;t write retry logic or pay for failed
              requests. You can also add your own provider keys for extra capacity.
            </p>
            <Link
              to="/models/anthropic/claude-opus-5.5#providers"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              See how failover works <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 6. Feature Row 3: Your usage, models, and spend all in one place */}
      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 sm:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-zinc-900 dark:text-white">
              Your usage, models, and
              <br />
              spend all in one place
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Bring your own provider keys and keep the deals you&apos;ve already negotiated. Every
              request, model, and token shows up live in one dashboard for your whole team.
            </p>
            <Link
              to="/chat"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              Open BYOK Playground <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="lg:col-span-7">
            <UsageDashboardCard models={models} stats={stats} />
          </div>
        </div>
      </section>

      {/* 7. Feature Row 4: Your data, your policies */}
      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 sm:py-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="order-2 lg:order-1 lg:col-span-6">
            <PolicyControlCard />
          </div>

          <div className="order-1 lg:order-2 lg:col-span-6">
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-zinc-900 dark:text-white">
              Your data, your policies
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Choose which providers can see your prompts, whether they can keep them, and which
              region processes them. Enforce rules on every request, whatever model you use.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs text-zinc-700 dark:text-zinc-300">
              {POLICY_CHECKLIST.map((item) => (
                <div key={item} className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
            <Link
              to="/models?zdr=true"
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              Explore ZDR models <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* 8. "Built on SwitchAI" 3-Column App Showcase */}
      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">
              Built on SwitchAI
            </h2>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              Explore top apps and autonomous agents powered by SwitchAI
            </p>
          </div>
          <Link
            to="/apps"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Replit */}
          <a
            href="https://replit.com/"
            target="_blank"
            rel="noreferrer"
            className="group overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/40 transition-colors hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#0D111A] dark:hover:border-white/20"
          >
            <div className="flex h-44 items-center justify-center bg-[#101214]">
              <div className="flex items-center gap-2.5 text-white transition-transform duration-200 group-hover:scale-105">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="#F26207" aria-hidden="true">
                  <rect x="4" y="3" width="8" height="6" rx="1.5" />
                  <rect x="12" y="9" width="8" height="6" rx="1.5" />
                  <rect x="4" y="15" width="8" height="6" rx="1.5" />
                </svg>
                <span className="text-2xl font-semibold tracking-tight">Replit</span>
              </div>
            </div>
            <div className="flex items-center gap-3 border-t border-zinc-200 px-4 py-3.5 dark:border-white/[0.06]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#1D2330]">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="#F26207" aria-hidden="true">
                  <rect x="4" y="3" width="8" height="6" rx="1.5" />
                  <rect x="12" y="9" width="8" height="6" rx="1.5" />
                  <rect x="4" y="15" width="8" height="6" rx="1.5" />
                </svg>
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Replit</div>
                <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                  The easiest way to go from idea to app
                </div>
              </div>
            </div>
          </a>

          {/* Hermes Agent */}
          <a
            href="https://hermes-agent.nousresearch.com/"
            target="_blank"
            rel="noreferrer"
            className="group overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/40 transition-colors hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#0D111A] dark:hover:border-white/20"
          >
            <div className="flex h-44 items-center justify-center bg-[#0C0B0A]">
              <span className="font-mono text-lg font-black tracking-[0.08em] text-amber-400 drop-shadow-[0_2px_10px_rgba(245,158,11,0.35)] transition-transform duration-200 group-hover:scale-105">
                HERMES-AGENT
              </span>
            </div>
            <div className="flex items-center gap-3 border-t border-zinc-200 px-4 py-3.5 dark:border-white/[0.06]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-zinc-100 font-mono text-xs font-bold text-zinc-900 dark:bg-white dark:text-zinc-900">
                H
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Hermes Agent
                </div>
                <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                  An autonomous agent that grows with you
                </div>
              </div>
            </div>
          </a>

          {/* Cline */}
          <a
            href="https://cline.bot/"
            target="_blank"
            rel="noreferrer"
            className="group overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/40 transition-colors hover:border-zinc-300 dark:border-white/[0.08] dark:bg-[#0D111A] dark:hover:border-white/20"
          >
            <div
              className="flex h-44 items-center justify-center bg-[#181B22]"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
            >
              <div className="flex items-center gap-2.5 text-white transition-transform duration-200 group-hover:scale-105">
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <rect x="4" y="7" width="16" height="11" rx="4" />
                  <path d="M12 4v3M9 12v1M15 12v1" strokeLinecap="round" />
                </svg>
                <span className="font-mono text-2xl font-medium tracking-[0.2em]">CLINE</span>
              </div>
            </div>
            <div className="flex items-center gap-3 border-t border-zinc-200 px-4 py-3.5 dark:border-white/[0.06]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#111317] text-white">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="4" y="7" width="16" height="11" rx="4" />
                  <path d="M12 4v3M9 12v1M15 12v1" strokeLinecap="round" />
                </svg>
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Cline</div>
                <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                  The open-source AI coding agent
                </div>
              </div>
            </div>
          </a>
        </div>
      </section>

      {/* 9. Bottom CTA Banner with Concentric Orbit Rings + SwitchAI Monogram */}
      <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 sm:py-16">
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-sky-50/50 px-8 py-12 dark:border-white/10 dark:from-[#0D111A] dark:to-[#0E1322] sm:px-12">
          {/* Concentric elliptical rings + glowing cyan-indigo SwitchAI emblem */}
          <svg
            aria-hidden="true"
            viewBox="0 0 520 260"
            className="pointer-events-none absolute -right-10 top-1/2 hidden h-[280px] w-[520px] -translate-y-1/2 opacity-90 md:block"
            fill="none"
          >
            <defs>
              <linearGradient id="saCtaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="var(--brand)" />
                <stop offset="100%" stopColor="var(--brand-secondary)" />
              </linearGradient>
            </defs>
            <ellipse cx="320" cy="130" rx="88" ry="44" stroke="currentColor" className="text-slate-300 dark:text-cyan-300/15" />
            <ellipse cx="320" cy="130" rx="150" ry="74" stroke="currentColor" className="text-slate-300 dark:text-indigo-300/12" />
            <ellipse cx="320" cy="130" rx="220" ry="108" stroke="currentColor" className="text-slate-300 dark:text-white/[0.06]" />
            <g transform="translate(292, 102)">
              <rect x="0" y="0" width="56" height="56" rx="16" fill="url(#saCtaGrad)" />
              <path
                d="M15 21h26l-7-7M41 35H15l7 7"
                stroke="#FFFFFF"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </svg>

          <div className="relative z-10 max-w-lg">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white sm:text-3xl">
              One API key, {stats ? `${stats.totalModels}+` : '700+'} models.
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Send your first request in a few minutes. Pay as you go, no subscriptions.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to="/chat"
                className="inline-flex h-10 items-center rounded-md bg-[var(--brand)] px-5 text-sm font-semibold text-[var(--brand-fg)] transition-opacity hover:opacity-90"
              >
                Get started for free
              </Link>
              <UseYourAgentButton totalModels={stats?.totalModels ?? models.length} />
            </div>
          </div>
        </div>
      </section>

      {/* 10. Full 6-Column Footer + 3-Way Theme Toggle */}
      <footer className="mt-8 border-t border-zinc-200 dark:border-white/[0.08]">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6">
          <div className="grid grid-cols-2 gap-10 md:grid-cols-6">
            {/* Brand + 3-way Theme Toggle */}
            <div className="col-span-2 md:col-span-1">
              <Link to="/" className="inline-flex items-center gap-2 text-slate-900 dark:text-white">
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-md text-white"
                  style={{ background: 'linear-gradient(135deg, var(--brand) 0%, var(--brand-secondary) 100%)' }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M7 8h10l-3-3M17 16H7l3 3"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span className="font-display text-sm font-bold tracking-tight">
                  Switch<span className="text-[var(--brand)]">AI</span>
                </span>
              </Link>
              <p className="mt-3 text-xs text-zinc-500">© 2026 SwitchAI</p>

              <div
                role="radiogroup"
                aria-label="Theme mode"
                className="mt-4 inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-white/10 dark:bg-white/[0.03]"
              >
                {([
                  { id: 'light', icon: Sun, label: 'Light theme' },
                  { id: 'dark', icon: Moon, label: 'Dark theme' },
                  { id: 'system', icon: Monitor, label: 'System theme' },
                ] as const).map((item) => {
                  const Icon = item.icon;
                  const active = themeMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      aria-label={item.label}
                      onClick={() => onSetThemeMode(item.id)}
                      className={`rounded-md p-1.5 transition-colors ${
                        active
                          ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                          : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>

            <FooterColumn
              title="Product"
              links={[
                { label: 'Chat', to: '/chat' },
                { label: 'Models', to: '/models' },
                { label: 'Pricing', href: 'https://openrouter.ai/pricing' },
                { label: 'VS Code / Editors', onClick: () => openEditorModal() },
                { label: 'Enterprise', href: 'https://openrouter.ai/enterprise' },
              ]}
            />

            <FooterColumn
              title="Explore"
              links={[
                { label: 'Rankings', to: '/rankings' },
                { label: 'Embeddings', to: '/rankings/embeddings' },
                { label: 'Free Models', to: '/models?free=true' },
                { label: 'ZDR Models', to: '/models?zdr=true' },
                { label: 'Apps', to: '/apps' },
                { label: 'Providers', to: '/providers' },
                { label: 'Benchmarks', to: '/benchmarks' },
              ]}
            />

            <FooterColumn
              title="Company"
              links={[
                { label: 'About', href: 'https://openrouter.ai/about' },
                { label: 'Blog', href: 'https://openrouter.ai/blog' },
                { label: 'Careers', href: 'https://openrouter.ai/careers', badge: 'Hiring' },
                { label: 'Privacy', href: 'https://openrouter.ai/privacy' },
                { label: 'Terms of Service', href: 'https://openrouter.ai/terms' },
              ]}
            />

            <FooterColumn
              title="Developer"
              links={[
                { label: 'Documentation', href: 'https://openrouter.ai/docs' },
                { label: 'API Reference', href: 'https://openrouter.ai/docs/api/reference/overview' },
                { label: 'Endpoints API', href: 'https://openrouter.ai/docs/api/reference/list-endpoints-for-a-model' },
                { label: 'Status', href: 'https://status.openrouter.ai/' },
              ]}
            />

            <FooterColumn
              title="Connect"
              links={[
                { label: 'Discord', href: 'https://discord.gg/fVyRaUDgxW' },
                { label: 'GitHub', href: 'https://github.com/OpenRouterTeam' },
                { label: 'LinkedIn', href: 'https://www.linkedin.com/company/openrouter' },
                { label: 'X', href: 'https://twitter.com/OpenRouterAI' },
                { label: 'YouTube', href: 'https://www.youtube.com/@OpenRouterAI' },
              ]}
            />
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-zinc-200 pt-8 dark:border-white/[0.08] sm:flex-row sm:items-center">
            <div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Stay up to date with SwitchAI
              </div>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Model usage data, product updates, and research reports. One email each week.
              </p>
            </div>
            <Link
              to="/models"
              className="inline-flex h-9 w-full shrink-0 items-center justify-center rounded-md bg-[var(--brand)] px-4 text-xs font-semibold text-[var(--brand-fg)] transition-opacity hover:opacity-90 sm:w-auto"
            >
              Explore live models
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

interface FooterLinkItem {
  label: string;
  to?: string;
  href?: string;
  onClick?: () => void;
  badge?: string;
}

function FooterColumn({ title, links }: { title: string; links: FooterLinkItem[] }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{title}</h3>
      <ul className="mt-3 space-y-2.5 text-xs text-zinc-500 dark:text-zinc-400">
        {links.map((item) => (
          <li key={item.label}>
            {item.to ? (
              <Link to={item.to} className="hover:text-zinc-900 dark:hover:text-zinc-100">
                {item.label}
              </Link>
            ) : item.onClick ? (
              <button
                type="button"
                onClick={item.onClick}
                className="inline-flex items-center gap-1.5 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <span>{item.label}</span>
              </button>
            ) : (
              <a
                href={item.href}
                target={item.href?.startsWith('http') ? '_blank' : undefined}
                rel={item.href?.startsWith('http') ? 'noreferrer' : undefined}
                className="inline-flex items-center gap-1.5 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span className="rounded-full bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-300">
                    {item.badge}
                  </span>
                )}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
