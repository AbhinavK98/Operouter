import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  ActivityPoint,
  CatalogModel,
  HourlyUptimeBucket,
  PercentileKey,
  ProviderDailyUptime,
  RichEndpointStat,
} from '../../types/catalog';
import {
  formatContextLength,
  formatPricePerMillion,
  formatTokensCompact,
} from '../../lib/format';
import { ProviderIcon } from '../ProviderIcon';
import { AvailabilityBlockBar, StackedBarChart } from './TelemetryCharts';

function getEndpointLatency(ep: RichEndpointStat, pct: PercentileKey): number | null {
  switch (pct) {
    case 'p50':
      return ep.p50LatencyMs;
    case 'p75':
      return ep.p75LatencyMs;
    case 'p90':
      return ep.p90LatencyMs;
    case 'p95':
      return ep.p95LatencyMs;
    case 'p99':
      return ep.p99LatencyMs;
  }
}

function getEndpointThroughput(ep: RichEndpointStat, pct: PercentileKey): number | null {
  switch (pct) {
    case 'p50':
      return ep.p50ThroughputTps;
    case 'p75':
      return ep.p75ThroughputTps;
    case 'p90':
      return ep.p90ThroughputTps;
    case 'p95':
      return ep.p95ThroughputTps;
    case 'p99':
      return ep.p99ThroughputTps;
  }
}

function computeAvgUptime(rows: ProviderDailyUptime[] | undefined): number | null {
  if (!rows || rows.length === 0) return null;
  let weightedSum = 0;
  let totalMin = 0;
  for (const r of rows) {
    if (typeof r.uptime === 'number' && r.judgedMinutes > 0) {
      weightedSum += r.uptime * r.judgedMinutes;
      totalMin += r.judgedMinutes;
    }
  }
  if (totalMin > 0) return weightedSum / totalMin;
  const valid = rows.map((r) => r.uptime).filter((v): v is number => typeof v === 'number');
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

function formatLatencySec(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  return `${(ms / 1000).toFixed(2)}s`;
}

function humanizeParam(p: string): string {
  return p
    .split('_')
    .map((w) => (w === 'p' ? 'P' : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

interface ProviderDetailDrawerProps {
  model: CatalogModel;
  endpoints: RichEndpointStat[];
  selectedId: string | null;
  percentile: PercentileKey;
  hourlyUptime: HourlyUptimeBucket[];
  providerDailyUptime: Record<string, ProviderDailyUptime[]>;
  activity: ActivityPoint[];
  onClose: () => void;
  onSelectEndpoint: (id: string) => void;
}

export function ProviderDetailDrawer({
  model,
  endpoints,
  selectedId,
  percentile,
  hourlyUptime,
  providerDailyUptime,
  activity,
  onClose,
  onSelectEndpoint,
}: ProviderDetailDrawerProps) {
  const [copiedSlug, setCopiedSlug] = useState(false);
  const currentIdx = endpoints.findIndex((e) => e.id === selectedId);
  const ep = currentIdx >= 0 ? endpoints[currentIdx] : null;

  useEffect(() => {
    if (!ep) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ep, onClose]);

  const uptimePct = useMemo(() => {
    if (!ep) return null;
    return computeAvgUptime(providerDailyUptime[ep.id]);
  }, [ep, providerDailyUptime]);

  const activitySummary = useMemo(() => {
    if (activity.length === 0) return null;
    const totalPrompt = activity.reduce((s, r) => s + r.promptTokens, 0);
    const totalCompletion = activity.reduce((s, r) => s + r.completionTokens, 0);
    const totalCached = activity.reduce((s, r) => s + r.cachedTokens, 0);
    const cacheHitPct = totalPrompt > 0 ? (totalCached / totalPrompt) * 100 : null;
    return {
      totalTokens: totalPrompt + totalCompletion,
      cacheHitPct,
    };
  }, [activity]);

  const activityBars = useMemo(
    () =>
      activity.map((a) => ({
        date: a.date,
        values: {
          prompt: a.promptTokens,
          reasoning: a.reasoningTokens,
          completion: Math.max(0, a.completionTokens - a.reasoningTokens),
        },
      })),
    [activity],
  );

  const trains = Boolean(ep?.dataPolicy.training || ep?.dataPolicy.trainingOpenRouter);
  const isPrivate = ep && !trains && !ep.dataPolicy.retainsPrompts;

  const uptimeRangeLabel = useMemo(() => {
    if (hourlyUptime.length === 0) return '';
    const parse = (s: string) => new Date(s.includes('T') ? s : `${s.replace(' ', 'T')}Z`);
    const fmt = (d: Date) =>
      d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric' });
    return `${fmt(parse(hourlyUptime[0].timestamp))} - ${fmt(
      parse(hourlyUptime[hourlyUptime.length - 1].timestamp),
    )}`;
  }, [hourlyUptime]);

  const latencyVal = ep ? getEndpointLatency(ep, percentile) : null;
  const throughputVal = ep ? getEndpointThroughput(ep, percentile) : null;
  const endpointSlug = ep ? ep.providerSlug || ep.providerName.toLowerCase() : '';

  return (
    <AnimatePresence>
      {ep && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
          />

          <motion.aside
            role="dialog"
            aria-label={`${ep.providerDisplayName} endpoint details`}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0A0E17]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-4 dark:border-white/10 sm:gap-4 sm:px-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  {ep.providerIconUrl ? (
                    <img
                      src={ep.providerIconUrl}
                      alt={ep.providerDisplayName}
                      className="h-6 w-6 rounded-md border border-zinc-200 bg-white object-contain dark:border-white/10"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <ProviderIcon provider={ep.providerName} size="sm" />
                  )}
                  <Link
                    to="/providers"
                    onClick={onClose}
                    className="inline-flex items-center gap-1 text-base font-semibold text-zinc-900 hover:underline dark:text-zinc-100"
                  >
                    {ep.providerDisplayName}
                    <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
                  </Link>
                  {trains ? (
                    <span className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <ShieldAlert className="h-3 w-3" />
                      Trains
                    </span>
                  ) : isPrivate ? (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="h-3 w-3" />
                      {ep.isZdr ? 'ZDR' : 'Private'}
                    </span>
                  ) : null}
                </div>

                <div className="mt-1.5 flex items-center gap-2 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  <span>{endpointSlug}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(endpointSlug);
                      setCopiedSlug(true);
                      setTimeout(() => setCopiedSlug(false), 1400);
                    }}
                    className="rounded p-0.5 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-zinc-100"
                    title="Copy endpoint slug"
                  >
                    {copiedSlug ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close provider details"
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
              <div>
                <Link
                  to={`/chat?model=${encodeURIComponent(model.id)}`}
                  className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--brand)] px-4 text-xs font-semibold text-[var(--brand-fg)] transition-opacity hover:opacity-90"
                >
                  Use this endpoint directly
                </Link>
              </div>

              {/* 3x2 KPI Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <KpiCard
                  label={`Latency (${percentile.toUpperCase()})`}
                  value={formatLatencySec(latencyVal)}
                />
                <KpiCard
                  label={`Throughput (${percentile.toUpperCase()})`}
                  value={throughputVal !== null ? `${Math.round(throughputVal)} tok/s` : '—'}
                />
                <KpiCard
                  label="Uptime"
                  value={uptimePct !== null ? `${uptimePct.toFixed(2)}%` : '—'}
                />
                <KpiCard
                  label="Input"
                  value={ep.isFree ? 'Free' : formatPricePerMillion(ep.promptPerMillion)}
                />
                <KpiCard
                  label="Output"
                  value={ep.isFree ? 'Free' : formatPricePerMillion(ep.completionPerMillion)}
                />
                <KpiCard
                  label="Context"
                  value={
                    ep.contextLength
                      ? formatContextLength(ep.contextLength)
                      : formatContextLength(model.contextLength)
                  }
                />
              </div>

              {/* Recent Uptime */}
              {hourlyUptime.length > 0 && (
                <section className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-white/10 dark:bg-white/[0.02]">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Recent uptime
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">{uptimeRangeLabel}</p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {uptimePct !== null ? `${uptimePct.toFixed(2)}%` : '—'}
                    </span>
                  </div>
                  <AvailabilityBlockBar buckets={hourlyUptime} mode="uptime" />
                </section>
              )}

              {/* Pricing */}
              <DetailSection title="Pricing">
                <DetailRow
                  label="Input"
                  value={ep.isFree ? 'Free' : formatPricePerMillion(ep.promptPerMillion)}
                />
                <DetailRow
                  label="Output"
                  value={ep.isFree ? 'Free' : formatPricePerMillion(ep.completionPerMillion)}
                />
                {ep.cacheReadPerMillion > 0 && (
                  <DetailRow
                    label="Cache read"
                    value={formatPricePerMillion(ep.cacheReadPerMillion)}
                  />
                )}
                {ep.cacheWritePerMillion > 0 && (
                  <DetailRow
                    label="Cache write"
                    value={formatPricePerMillion(ep.cacheWritePerMillion)}
                  />
                )}
                {ep.internalReasoningPerMillion > 0 && (
                  <DetailRow
                    label="Reasoning"
                    value={formatPricePerMillion(ep.internalReasoningPerMillion)}
                  />
                )}
                {ep.requestPerUnit > 0 && (
                  <DetailRow label="Per request" value={`$${ep.requestPerUnit}`} />
                )}
                {ep.discountToUser > 0 && (
                  <DetailRow label="Discount" value={`${(ep.discountToUser * 100).toFixed(1)}%`} />
                )}
              </DetailSection>

              {/* Specifications */}
              <DetailSection title="Specifications">
                <DetailRow
                  label="Context"
                  value={
                    ep.contextLength
                      ? `${formatContextLength(ep.contextLength)} (${ep.contextLength.toLocaleString()})`
                      : '—'
                  }
                />
                <DetailRow
                  label="Max output"
                  value={
                    ep.maxCompletionTokens
                      ? `${formatContextLength(ep.maxCompletionTokens)} (${ep.maxCompletionTokens.toLocaleString()})`
                      : '—'
                  }
                />
                <DetailRow label="Region" value={ep.region ?? '—'} />
                <DetailRow
                  label="Precision"
                  value={ep.quantization ? ep.quantization.toUpperCase() : '—'}
                />
                {ep.providerModelId && (
                  <DetailRow label="Provider model ID" value={ep.providerModelId} mono />
                )}
                {ep.serviceTier && <DetailRow label="Service tier" value={ep.serviceTier} />}
                {(ep.limitRpm !== null || ep.limitRpd !== null) && (
                  <DetailRow
                    label="Rate limits"
                    value={[
                      ep.limitRpm !== null ? `${ep.limitRpm} RPM` : null,
                      ep.limitRpd !== null ? `${ep.limitRpd} RPD` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                )}
                {ep.deprecationDate && (
                  <DetailRow label="Deprecation date" value={ep.deprecationDate} />
                )}
              </DetailSection>

              {/* Data Policy */}
              <DetailSection title="Data policy">
                <DetailRow
                  label="Prompt training"
                  value={trains ? 'Yes' : 'No'}
                  tone={trains ? 'danger' : 'good'}
                />
                <DetailRow
                  label="Retention"
                  value={
                    ep.dataPolicy.verifiedZdr
                      ? 'Zero data retention (verified)'
                      : ep.dataPolicy.retainsPrompts
                        ? 'May retain prompts'
                        : ep.dataPolicy.safetyRetention
                          ? 'Safety retention'
                          : 'No retention reported'
                  }
                />
                <DetailRow
                  label="ZDR compatible"
                  value={ep.isZdr ? 'Yes' : 'No'}
                  tone={ep.isZdr ? 'good' : 'default'}
                />
                <DetailRow
                  label="Moderation"
                  value={ep.isModerated ? 'Provider moderated' : 'Responsibility of developer'}
                />
                {ep.isHipaaEligible && <DetailRow label="HIPAA eligible" value="Yes" tone="good" />}
                {ep.dataPolicy.termsOfServiceUrl && (
                  <DetailRow
                    label="Terms of service"
                    value={
                      <a
                        href={ep.dataPolicy.termsOfServiceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-zinc-700 underline decoration-zinc-300 hover:text-zinc-900 dark:text-zinc-300 dark:decoration-zinc-600 dark:hover:text-white"
                      >
                        View terms <ExternalLink className="h-3 w-3" />
                      </a>
                    }
                  />
                )}
                {ep.dataPolicy.privacyPolicyUrl && (
                  <DetailRow
                    label="Privacy policy"
                    value={
                      <a
                        href={ep.dataPolicy.privacyPolicyUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-zinc-700 underline decoration-zinc-300 hover:text-zinc-900 dark:text-zinc-300 dark:decoration-zinc-600 dark:hover:text-white"
                      >
                        View policy <ExternalLink className="h-3 w-3" />
                      </a>
                    }
                  />
                )}
              </DetailSection>

              {/* Features */}
              <DetailSection title="Features">
                <DetailRow
                  label="Stream cancellation"
                  value={ep.canAbort ? 'Supported' : 'Not supported'}
                />
                <DetailRow
                  label="Chat completions"
                  value={ep.hasChatCompletions ? 'Supported' : 'Not supported'}
                />
                <DetailRow
                  label="Legacy completions"
                  value={ep.hasCompletions ? 'Supported' : 'Not supported'}
                />
                <DetailRow
                  label="Tool calling"
                  value={ep.supportsToolParameters ? 'Supported' : 'Not supported'}
                />
                <DetailRow
                  label="Reasoning"
                  value={ep.supportsReasoning ? 'Supported' : 'Not supported'}
                />
                <DetailRow
                  label="Multipart input"
                  value={ep.supportsMultipart ? 'Supported' : 'Not supported'}
                />
              </DetailSection>

              {/* Supported Parameters */}
              <section className="space-y-2.5">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Supported parameters
                </h3>
                {ep.supportedParameters.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {ep.supportedParameters.map((p) => (
                      <span
                        key={p}
                        className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs text-zinc-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300"
                      >
                        {humanizeParam(p)}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">Standard chat parameters.</p>
                )}
                {ep.excludedParameters.length > 0 && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Excluded: {ep.excludedParameters.map(humanizeParam).join(', ')}
                  </p>
                )}
              </section>

              {/* Usage */}
              {(ep.requestCount30m !== null || activitySummary) && (
                <DetailSection title="Usage">
                  {ep.requestCount30m !== null && (
                    <DetailRow
                      label={`Requests (${ep.windowMinutes ?? 30}m)`}
                      value={ep.requestCount30m.toLocaleString()}
                    />
                  )}
                  {activitySummary?.cacheHitPct != null && (
                    <DetailRow
                      label="Cache hit rate"
                      value={`${activitySummary.cacheHitPct.toFixed(1)}%`}
                    />
                  )}
                  {endpoints.length === 1 && activitySummary && (
                    <>
                      <DetailRow
                        label="Token share"
                        value="100.0%"
                      />
                      <DetailRow
                        label="Tokens served"
                        value={formatTokensCompact(activitySummary.totalTokens)}
                      />
                    </>
                  )}
                </DetailSection>
              )}

              {/* Provider Info */}
              <DetailSection title="Provider info">
                <DetailRow
                  label="Custom API keys"
                  value={ep.byokEnabled ? 'BYOK supported' : ep.isByokOnly ? 'BYOK only' : 'Not supported'}
                />
                <DetailRow label="Headquarters" value={ep.headquarters ?? '—'} />
                {ep.statusPageUrl && (
                  <DetailRow
                    label="Status page"
                    value={
                      <a
                        href={ep.statusPageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline decoration-zinc-300 dark:decoration-zinc-600"
                      >
                        Open status <ExternalLink className="h-3 w-3" />
                      </a>
                    }
                  />
                )}
              </DetailSection>

              {/* Tokens processed bar chart */}
              {activityBars.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Tokens processed on SwitchAI
                  </h3>
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50/40 p-3 dark:border-white/10 dark:bg-white/[0.02]">
                    <StackedBarChart
                      data={activityBars}
                      series={[
                        { key: 'prompt', label: 'Prompt', color: '#3B82F6' },
                        { key: 'reasoning', label: 'Reasoning', color: '#F43F5E' },
                        { key: 'completion', label: 'Completion', color: '#A855F7' },
                      ]}
                      height={180}
                    />
                  </div>
                </section>
              )}
            </div>

            {/* Sticky Footer Pagination */}
            <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400 sm:px-6">
              <span className="font-mono tabular-nums">
                {currentIdx + 1} / {endpoints.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentIdx <= 0}
                  onClick={() => onSelectEndpoint(endpoints[currentIdx - 1].id)}
                  aria-label="Previous provider"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={currentIdx >= endpoints.length - 1}
                  onClick={() => onSelectEndpoint(endpoints[currentIdx + 1].id)}
                  aria-label="Next provider"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50/60 px-3.5 py-3 dark:border-white/10 dark:bg-white/[0.03]">
      <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">{label}</div>
      <div className="mt-1 font-mono text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
        {value}
      </div>
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h3>
      <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-white/10 dark:border-white/10">
        {children}
      </div>
    </section>
  );
}

function DetailRow({
  label,
  value,
  tone = 'default',
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'default' | 'good' | 'danger';
  mono?: boolean;
}) {
  const toneClass =
    tone === 'good'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'danger'
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-zinc-900 dark:text-zinc-100';
  return (
    <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs">
      <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className={`text-right font-medium ${mono ? 'font-mono text-[11px]' : ''} ${toneClass}`}>
        {value}
      </span>
    </div>
  );
}
