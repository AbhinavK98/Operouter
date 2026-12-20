import { useState } from 'react';

const PROVIDER_DOMAINS: Record<string, string> = {
  openai: 'https://openai.com',
  anthropic: 'https://www.anthropic.com',
  deepseek: 'https://www.deepseek.com',
  google: 'https://gemini.google.com',
  'google-vertex': 'https://cloud.google.com',
  meta: 'https://ai.meta.com',
  'meta-llama': 'https://ai.meta.com',
  mistralai: 'https://mistral.ai',
  mistral: 'https://mistral.ai',
  'x-ai': 'https://x.ai',
  xai: 'https://x.ai',
  'z-ai': 'https://z.ai',
  zai: 'https://z.ai',
  qwen: 'https://qwen.ai',
  alibaba: 'https://www.alibabacloud.com',
  cohere: 'https://cohere.com',
  nvidia: 'https://www.nvidia.com',
  perplexity: 'https://www.perplexity.ai',
  elevenlabs: 'https://elevenlabs.io',
  minimax: 'https://www.minimax.io',
  bytedance: 'https://seed.bytedance.com',
  'bytedance-seed': 'https://seed.bytedance.com',
  amazon: 'https://aws.amazon.com',
  bedrock: 'https://aws.amazon.com/bedrock',
  'amazon-bedrock': 'https://aws.amazon.com/bedrock',
  moonshotai: 'https://www.moonshot.ai',
  moonshot: 'https://www.moonshot.ai',
  rekaai: 'https://www.reka.ai',
  reka: 'https://www.reka.ai',
  recraft: 'https://www.recraft.ai',
  'black-forest-labs': 'https://bfl.ai',
  xiaomi: 'https://www.mi.com',
  liquid: 'https://www.liquid.ai',
  nousresearch: 'https://nousresearch.com',
  microsoft: 'https://azure.microsoft.com',
  azure: 'https://azure.microsoft.com',
  'ibm-granite': 'https://www.ibm.com',
  ibm: 'https://www.ibm.com',
  'prime-intellect': 'https://www.primeintellect.ai',
  primeintellect: 'https://www.primeintellect.ai',
  tencent: 'https://hunyuan.tencent.com',
  baidu: 'https://www.baidu.com',
  stepfun: 'https://www.stepfun.com',
  groq: 'https://groq.com',
  together: 'https://www.together.ai',
  fireworks: 'https://fireworks.ai',
  cerebras: 'https://www.cerebras.ai',
  cloudflare: 'https://www.cloudflare.com',
  deepinfra: 'https://deepinfra.com',
  ai21: 'https://www.ai21.com',
  allenai: 'https://allenai.org',
  arcee: 'https://www.arcee.ai',
  writer: 'https://writer.com',
  inflection: 'https://inflection.ai',
  openrouter: 'https://openrouter.ai',
};

export function getProviderLogoUrl(provider: string, size = 128): string | null {
  const clean = provider.replace(/^~/, '').toLowerCase().split('/')[0].trim();
  let domain = PROVIDER_DOMAINS[clean];
  if (!domain) {
    for (const [key, url] of Object.entries(PROVIDER_DOMAINS)) {
      if (clean.includes(key)) {
        domain = url;
        break;
      }
    }
  }
  if (!domain) return null;
  return `https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(domain)}&size=${size}`;
}

const FALLBACK_COLORS = ['#3B82F6', '#10B981', '#8B5CF6', '#0EA5E9', '#F97316', '#EC4899', '#22D3EE'];

function resolveFallbackColor(provider: string): string {
  const clean = provider.replace(/^~/, '').toLowerCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

interface ProviderIconProps {
  provider: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Renders the authentic full-color official logo for each AI lab/provider
 * inside a crisp neutral white badge so both vibrant and monochrome marks
 * stay sharp and original on dark and light themes without ever being tinted.
 */
export function ProviderIcon({ provider, size = 'md', className = '' }: ProviderIconProps) {
  const [failed, setFailed] = useState(false);
  const logoUrl = getProviderLogoUrl(provider, size === 'lg' ? 256 : 128);

  const boxClass =
    size === 'xs'
      ? 'h-4 w-4 rounded-[4px] p-[1px]'
      : size === 'sm'
        ? 'h-6 w-6 rounded-md p-[2px]'
        : size === 'lg'
          ? 'h-10 w-10 rounded-lg p-1'
          : 'h-8 w-8 rounded-md p-[3px]';

  if (logoUrl && !failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:border-white/15 dark:bg-white ${boxClass} ${className}`}
        aria-hidden="true"
      >
        <img
          src={logoUrl}
          alt={provider}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  const color = resolveFallbackColor(provider);
  const letter = provider.replace(/^~/, '').slice(0, 1).toUpperCase() || '?';
  const textSize = size === 'xs' ? 'text-[9px]' : size === 'sm' ? 'text-[11px]' : size === 'lg' ? 'text-sm' : 'text-xs';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-slate-200 font-mono font-bold dark:border-white/15 ${boxClass} ${textSize} ${className}`}
      style={{ backgroundColor: `${color}1F`, color }}
      aria-hidden="true"
    >
      {letter}
    </span>
  );
}
