import { useMemo, useState } from 'react';
import { ProviderIcon } from './ProviderIcon';

interface PolicyProviderDef {
  id: string;
  label: string;
  iconKey: string;
  zdr: boolean;
  trains: boolean;
  regions: Array<'EU' | 'US'>;
}

// Representative provider policy matrix matching OpenRouter's interactive Allowed providers strip
const POLICY_PROVIDERS: PolicyProviderDef[] = [
  { id: 'anthropic', label: 'Anthropic', iconKey: 'anthropic', zdr: false, trains: false, regions: ['US'] },
  { id: 'openai', label: 'OpenAI', iconKey: 'openai', zdr: false, trains: false, regions: ['US'] },
  { id: 'google-vertex', label: 'Google Vertex', iconKey: 'google', zdr: true, trains: false, regions: ['EU', 'US'] },
  { id: 'bedrock', label: 'Amazon Bedrock', iconKey: 'amazon', zdr: true, trains: false, regions: ['EU', 'US'] },
  { id: 'azure', label: 'Azure', iconKey: 'microsoft', zdr: true, trains: false, regions: ['EU', 'US'] },
  { id: 'mistral', label: 'Mistral', iconKey: 'mistralai', zdr: true, trains: false, regions: ['EU'] },
  { id: 'deepseek', label: 'DeepSeek', iconKey: 'deepseek', zdr: false, trains: true, regions: [] },
  { id: 'groq', label: 'Groq', iconKey: 'x-ai', zdr: true, trains: false, regions: ['US'] },
  { id: 'together', label: 'Together', iconKey: 'qwen', zdr: true, trains: false, regions: ['US'] },
  { id: 'fireworks', label: 'Fireworks', iconKey: 'nvidia', zdr: true, trains: false, regions: ['US'] },
  { id: 'cerebras', label: 'Cerebras', iconKey: 'cohere', zdr: true, trains: false, regions: ['US'] },
  { id: 'cloudflare', label: 'Cloudflare', iconKey: 'perplexity', zdr: true, trains: false, regions: ['EU', 'US'] },
  { id: 'deepinfra', label: 'DeepInfra', iconKey: 'meta-llama', zdr: true, trains: false, regions: ['US'] },
];

export function PolicyControlCard() {
  const [zdrOnly, setZdrOnly] = useState(false);
  const [allowTraining, setAllowTraining] = useState(true);
  const [region, setRegion] = useState<'Any' | 'EU' | 'US'>('Any');

  const statuses = useMemo(
    () =>
      POLICY_PROVIDERS.map((p) => {
        const allowed =
          (!zdrOnly || p.zdr) &&
          (allowTraining || !p.trains) &&
          (region === 'Any' || p.regions.includes(region));
        return { ...p, allowed };
      }),
    [zdrOnly, allowTraining, region],
  );

  const allowedCount = statuses.filter((p) => p.allowed).length;

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-5 dark:border-white/10 dark:bg-[#0D111A]">
      <div className="mb-4 flex items-center justify-between text-xs">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">Production</span>
        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
          Workspace policy
        </span>
      </div>

      <div className="space-y-3 text-xs">
        <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-white/10 dark:bg-[#121826]">
          <span className="text-zinc-700 dark:text-zinc-300">Zero data retention</span>
          <button
            type="button"
            role="switch"
            aria-checked={zdrOnly}
            aria-label="Zero data retention"
            onClick={() => setZdrOnly((v) => !v)}
            className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
              zdrOnly ? 'bg-[var(--brand)]' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
          >
            <div
              className={`h-4 w-4 rounded-full bg-white transition-transform dark:bg-[#07090E] ${
                zdrOnly ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-white/10 dark:bg-[#121826]">
          <span className="text-zinc-700 dark:text-zinc-300">Allow prompt training</span>
          <button
            type="button"
            role="switch"
            aria-checked={allowTraining}
            aria-label="Allow prompt training"
            onClick={() => setAllowTraining((v) => !v)}
            className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
              allowTraining ? 'bg-[var(--brand)]' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
          >
            <div
              className={`h-4 w-4 rounded-full bg-white transition-transform dark:bg-[#07090E] ${
                allowTraining ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-3.5 py-2 dark:border-white/10 dark:bg-[#121826]">
          <span className="text-zinc-700 dark:text-zinc-300">Processing region</span>
          <div
            role="radiogroup"
            aria-label="Processing region"
            className="flex rounded-md border border-zinc-200 p-0.5 dark:border-white/10"
          >
            {(['Any', 'EU', 'US'] as const).map((r) => {
              const active = region === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setRegion(r)}
                  className={`rounded px-2.5 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--brand-soft)] text-[var(--brand)]'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {r}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Allowed Providers Strip */}
        <div className="rounded-lg border border-zinc-200 bg-white px-3.5 py-3 dark:border-white/10 dark:bg-[#121826]">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-zinc-700 dark:text-zinc-300">Allowed providers</span>
            <span className="font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
              {allowedCount} / {statuses.length} allowed
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {statuses.map((p) => (
              <div
                key={p.id}
                title={`${p.label}${p.allowed ? ' — allowed' : ' — excluded by this policy'}`}
                className={`transition-all duration-200 ${
                  p.allowed ? 'opacity-100 scale-100' : 'opacity-20 grayscale scale-95'
                }`}
              >
                <ProviderIcon provider={p.iconKey} size="sm" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
