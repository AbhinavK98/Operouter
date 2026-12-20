interface ProviderStyle {
  color: string;
  bg: string;
  colorClass?: string;
  bgClass?: string;
  glyph:
    | 'lambda'
    | 'wave'
    | 'spark'
    | 'burst'
    | 'prism'
    | 'infinity'
    | 'diamond'
    | 'bars'
    | 'orbit'
    | 'bolt'
    | 'hex'
    | 'crescent'
    | 'grid'
    | 'slash'
    | 'rings'
    | 'cross'
    | 'pulse'
    | 'letterZ';
}

const MONO_STYLE = {
  color: 'currentColor',
  bg: '',
  colorClass: 'text-zinc-900 dark:text-zinc-100',
  bgClass: 'bg-zinc-100 dark:bg-white/10',
};

const INVERTED_STYLE = {
  color: 'currentColor',
  bg: '',
  colorClass: 'text-white dark:text-zinc-900',
  bgClass: 'bg-zinc-900 dark:bg-zinc-100',
};

const PROVIDER_MAP: Record<string, ProviderStyle> = {
  anthropic: { ...MONO_STYLE, glyph: 'lambda' },
  openai: { ...MONO_STYLE, glyph: 'burst' },
  deepseek: { color: '#3B82F6', bg: 'rgba(59,130,246,0.14)', glyph: 'wave' },
  google: { color: '#38BDF8', bg: 'rgba(56,189,248,0.14)', glyph: 'spark' },
  meta: { color: '#60A5FA', bg: 'rgba(96,165,250,0.14)', glyph: 'infinity' },
  'meta-llama': { color: '#60A5FA', bg: 'rgba(96,165,250,0.14)', glyph: 'infinity' },
  mistralai: { color: '#FB923C', bg: 'rgba(251,146,60,0.14)', glyph: 'bars' },
  'x-ai': { ...MONO_STYLE, glyph: 'slash' },
  'z-ai': { ...INVERTED_STYLE, glyph: 'letterZ' },
  qwen: { color: '#A78BFA', bg: 'rgba(167,139,250,0.14)', glyph: 'hex' },
  alibaba: { color: '#FB923C', bg: 'rgba(251,146,60,0.14)', glyph: 'hex' },
  cohere: { color: '#34D399', bg: 'rgba(52,211,153,0.14)', glyph: 'rings' },
  nvidia: { color: '#84CC16', bg: 'rgba(132,204,22,0.14)', glyph: 'orbit' },
  perplexity: { color: '#2DD4BF', bg: 'rgba(45,212,191,0.14)', glyph: 'prism' },
  elevenlabs: { ...MONO_STYLE, glyph: 'bars' },
  minimax: { color: '#84CC16', bg: 'rgba(34,211,238,0.16)', colorClass: 'text-sky-700 dark:text-[var(--brand)]', glyph: 'pulse' },
  bytedance: { color: '#38BDF8', bg: 'rgba(56,189,248,0.14)', glyph: 'grid' },
  'bytedance-seed': { color: '#38BDF8', bg: 'rgba(56,189,248,0.14)', glyph: 'grid' },
  amazon: { color: '#F59E0B', bg: 'rgba(245,158,11,0.14)', glyph: 'wave' },
  moonshotai: { ...MONO_STYLE, glyph: 'crescent' },
  rekaai: { ...MONO_STYLE, glyph: 'diamond' },
  recraft: { color: '#A3E635', bg: 'rgba(163,230,53,0.14)', colorClass: 'text-sky-700 dark:text-cyan-400', glyph: 'diamond' },
  'black-forest-labs': { color: '#F472B6', bg: 'rgba(244,114,182,0.14)', glyph: 'prism' },
  xiaomi: { color: '#F97316', bg: 'rgba(249,115,22,0.14)', glyph: 'bolt' },
  liquid: { color: '#22D3EE', bg: 'rgba(34,211,238,0.14)', glyph: 'rings' },
  nousresearch: { color: '#C084FC', bg: 'rgba(192,132,252,0.14)', glyph: 'spark' },
  microsoft: { color: '#38BDF8', bg: 'rgba(56,189,248,0.14)', glyph: 'grid' },
  'ibm-granite': { color: '#60A5FA', bg: 'rgba(96,165,250,0.14)', glyph: 'bars' },
  'prime-intellect': { color: '#22D3EE', bg: 'rgba(34,211,238,0.14)', colorClass: 'text-sky-700 dark:text-[var(--brand)]', glyph: 'orbit' },
  tencent: { color: '#60A5FA', bg: 'rgba(96,165,250,0.14)', glyph: 'wave' },
  baidu: { color: '#3B82F6', bg: 'rgba(59,130,246,0.14)', glyph: 'rings' },
  stepfun: { color: '#34D399', bg: 'rgba(52,211,153,0.14)', glyph: 'bolt' },
  openrouter: { color: '#22D3EE', bg: 'rgba(34,211,238,0.14)', colorClass: 'text-sky-700 dark:text-[var(--brand)]', glyph: 'orbit' },
};

const FALLBACK_COLORS = ['#60A5FA', '#34D399', '#A78BFA', '#38BDF8', '#FB923C', '#F472B6', '#22D3EE'];
const FALLBACK_GLYPHS: ProviderStyle['glyph'][] = ['diamond', 'hex', 'rings', 'prism', 'pulse', 'cross', 'spark'];

function resolveProviderStyle(provider: string): ProviderStyle {
  const clean = provider.replace(/^~/, '').toLowerCase();
  if (PROVIDER_MAP[clean]) return PROVIDER_MAP[clean];

  for (const [key, style] of Object.entries(PROVIDER_MAP)) {
    if (clean.includes(key)) return style;
  }

  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  const color = FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
  const glyph = FALLBACK_GLYPHS[hash % FALLBACK_GLYPHS.length];
  return { color, bg: `${color}20`, glyph };
}

function renderGlyph(glyph: ProviderStyle['glyph'], color: string, size: number) {
  const p = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (glyph) {
    case 'lambda':
      return <svg {...p}><path d="M5 19L11 5l6 14M8.5 14h5" /></svg>;
    case 'wave':
      return <svg {...p}><path d="M3 13c2.5-5 5-5 7.5 0s5 5 7.5 0 3-3 3-3" /></svg>;
    case 'spark':
      return <svg {...p}><path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" fill={color} fillOpacity="0.35" /></svg>;
    case 'burst':
      return <svg {...p}><circle cx="12" cy="12" r="2.8" /><path d="M12 3v4.5M12 16.5V21M4.2 7.5l3.9 2.2M15.9 14.3l3.9 2.2M19.8 7.5l-3.9 2.2M8.1 14.3l-3.9 2.2" /></svg>;
    case 'prism':
      return <svg {...p}><path d="M12 3L4 19h16L12 3z" /><path d="M12 3v16" strokeOpacity="0.5" /></svg>;
    case 'infinity':
      return <svg {...p}><path d="M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z" /></svg>;
    case 'diamond':
      return <svg {...p}><path d="M12 3l9 9-9 9-9-9z" fill={color} fillOpacity="0.22" /></svg>;
    case 'bars':
      return <svg {...p}><path d="M6 16V8M10 19V5M14 17V7M18 14v-4" /></svg>;
    case 'orbit':
      return <svg {...p}><circle cx="12" cy="12" r="3" fill={color} /><ellipse cx="12" cy="12" rx="9" ry="4.5" transform="rotate(-25 12 12)" /></svg>;
    case 'bolt':
      return <svg {...p}><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill={color} fillOpacity="0.25" /></svg>;
    case 'hex':
      return <svg {...p}><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /></svg>;
    case 'crescent':
      return <svg {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill={color} fillOpacity="0.25" /></svg>;
    case 'grid':
      return <svg {...p}><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></svg>;
    case 'slash':
      return <svg {...p}><path d="M5 19L19 5M14 5l5 5M5 14l5 5" /></svg>;
    case 'rings':
      return <svg {...p}><circle cx="9.5" cy="12" r="5" /><circle cx="14.5" cy="12" r="5" strokeOpacity="0.65" /></svg>;
    case 'cross':
      return <svg {...p}><path d="M12 4v16M4 12h16M7 7l10 10M17 7L7 17" strokeOpacity="0.7" /></svg>;
    case 'pulse':
      return <svg {...p}><path d="M3 12h4l2.5-6 4 12 2.5-6H21" /></svg>;
    case 'letterZ':
      return <svg {...p} strokeWidth={2.6}><path d="M6 7h12L6 17h12" /></svg>;
  }
}

interface ProviderIconProps {
  provider: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Clean-room geometric SVG provider icon with distinct color identity per lab.
 */
export function ProviderIcon({ provider, size = 'md', className = '' }: ProviderIconProps) {
  const style = resolveProviderStyle(provider);
  const boxClass =
    size === 'sm' ? 'h-6 w-6 rounded-md' : size === 'lg' ? 'h-10 w-10 rounded-lg' : 'h-8 w-8 rounded-md';
  const iconSize = size === 'sm' ? 13 : size === 'lg' ? 20 : 16;
  const strokeColor = style.colorClass ? 'currentColor' : style.color;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-zinc-200 dark:border-white/10 ${boxClass} ${style.bgClass ?? ''} ${style.colorClass ?? ''} ${className}`}
      style={style.bgClass ? undefined : { backgroundColor: style.bg }}
      aria-hidden="true"
    >
      {renderGlyph(style.glyph, strokeColor, iconSize)}
    </span>
  );
}
