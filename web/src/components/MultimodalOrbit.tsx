import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AudioLines, FileText, Image as ImageIcon, Type, Video } from 'lucide-react';
import type { CatalogModel } from '../types/catalog';
import { formatContextLength, formatPricePerMillion } from '../lib/format';
import { ProviderIcon } from './ProviderIcon';

interface RingDef {
  id: string;
  rx: number;
  ry: number;
  durationSec: number;
  direction: 1 | -1;
  opacity: number;
}

interface LabNodeDef {
  id: string;
  ringId: string;
  angleDeg: number;
  provider: string;
  label: string;
  color: string;
  highlightRing?: string;
  baseSatellites: number;
  cloudRadius: number;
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

const VIEW_W = 1440;
const VIEW_H = 580;
const CX = 972;
const CY = 290;

const HERO_RINGS: RingDef[] = [
  { id: 'r1', rx: 132, ry: 76, durationSec: 54, direction: -1, opacity: 0.13 },
  { id: 'r2', rx: 222, ry: 128, durationSec: 70, direction: 1, opacity: 0.11 },
  { id: 'r3', rx: 324, ry: 186, durationSec: 88, direction: -1, opacity: 0.095 },
  { id: 'r4', rx: 438, ry: 250, durationSec: 112, direction: 1, opacity: 0.075 },
  { id: 'r5', rx: 566, ry: 320, durationSec: 136, direction: -1, opacity: 0.055 },
  { id: 'r6', rx: 710, ry: 396, durationSec: 164, direction: 1, opacity: 0.038 },
];

const LAB_NODES: LabNodeDef[] = [
  { id: 'deepseek', ringId: 'r1', angleDeg: 342, provider: 'deepseek', label: 'DeepSeek', color: '#3B82F6', highlightRing: '#22D3EE', baseSatellites: 18, cloudRadius: 68, glyph: 'wave' },
  { id: 'anthropic', ringId: 'r1', angleDeg: 52, provider: 'anthropic', label: 'Anthropic', color: '#F4F4F5', baseSatellites: 16, cloudRadius: 62, glyph: 'lambda' },
  { id: 'google', ringId: 'r1', angleDeg: 132, provider: 'google', label: 'Google', color: '#38BDF8', baseSatellites: 16, cloudRadius: 56, glyph: 'spark' },
  { id: 'openai', ringId: 'r2', angleDeg: 150, provider: 'openai', label: 'OpenAI', color: '#FFFFFF', highlightRing: '#22D3EE', baseSatellites: 22, cloudRadius: 76, glyph: 'burst' },
  { id: 'mistral', ringId: 'r2', angleDeg: 102, provider: 'mistralai', label: 'Mistral', color: '#F97316', highlightRing: '#22D3EE', baseSatellites: 14, cloudRadius: 50, glyph: 'bars' },
  { id: 'nvidia', ringId: 'r2', angleDeg: 256, provider: 'nvidia', label: 'NVIDIA', color: '#84CC16', baseSatellites: 16, cloudRadius: 60, glyph: 'orbit' },
  { id: 'meta', ringId: 'r2', angleDeg: 212, provider: 'meta-llama', label: 'Meta', color: '#60A5FA', baseSatellites: 18, cloudRadius: 64, glyph: 'infinity' },
  { id: 'z-ai', ringId: 'r3', angleDeg: 34, provider: 'z-ai', label: 'Z.AI', color: '#E4E4E7', baseSatellites: 14, cloudRadius: 48, glyph: 'letterZ' },
  { id: 'xai', ringId: 'r3', angleDeg: 232, provider: 'x-ai', label: 'xAI', color: '#F4F4F5', baseSatellites: 12, cloudRadius: 44, glyph: 'slash' },
  { id: 'qwen', ringId: 'r3', angleDeg: 312, provider: 'qwen', label: 'Qwen', color: '#A78BFA', baseSatellites: 16, cloudRadius: 52, glyph: 'hex' },
  { id: 'reka', ringId: 'r3', angleDeg: 118, provider: 'rekaai', label: 'Reka', color: '#E5E7EB', baseSatellites: 10, cloudRadius: 36, glyph: 'diamond' },
  { id: 'elevenlabs', ringId: 'r4', angleDeg: 136, provider: 'elevenlabs', label: 'ElevenLabs', color: '#F4F4F5', baseSatellites: 12, cloudRadius: 40, glyph: 'bars' },
  { id: 'minimax', ringId: 'r4', angleDeg: 182, provider: 'minimax', label: 'MiniMax', color: '#22D3EE', baseSatellites: 12, cloudRadius: 40, glyph: 'pulse' },
  { id: 'amazon', ringId: 'r4', angleDeg: 66, provider: 'amazon', label: 'Amazon', color: '#F59E0B', baseSatellites: 12, cloudRadius: 40, glyph: 'wave' },
  { id: 'cohere', ringId: 'r4', angleDeg: 344, provider: 'cohere', label: 'Cohere', color: '#34D399', baseSatellites: 12, cloudRadius: 42, glyph: 'rings' },
  { id: 'perplexity', ringId: 'r4', angleDeg: 286, provider: 'perplexity', label: 'Perplexity', color: '#2DD4BF', baseSatellites: 12, cloudRadius: 40, glyph: 'prism' },
  { id: 'moonshot', ringId: 'r5', angleDeg: 158, provider: 'moonshotai', label: 'Moonshot', color: '#E4E4E7', baseSatellites: 10, cloudRadius: 36, glyph: 'crescent' },
  { id: 'bytedance', ringId: 'r5', angleDeg: 96, provider: 'bytedance', label: 'ByteDance', color: '#38BDF8', baseSatellites: 12, cloudRadius: 40, glyph: 'grid' },
  { id: 'xiaomi', ringId: 'r5', angleDeg: 22, provider: 'xiaomi', label: 'Xiaomi', color: '#F97316', baseSatellites: 10, cloudRadius: 34, glyph: 'bolt' },
  { id: 'recraft', ringId: 'r5', angleDeg: 214, provider: 'recraft', label: 'Recraft', color: '#A3E635', baseSatellites: 10, cloudRadius: 38, glyph: 'diamond' },
];

const MODALITY_ICONS: Record<string, typeof Type> = {
  text: Type,
  image: ImageIcon,
  video: Video,
  audio: AudioLines,
  file: FileText,
};

function seeded(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function stripPrefix(name: string): string {
  const idx = name.indexOf(':');
  return idx !== -1 ? name.slice(idx + 1).trim() : name.trim();
}

interface SatelliteNode {
  index: number;
  dx: number;
  dy: number;
  r: number;
  o: number;
  drawLine: boolean;
  bright: boolean;
  model?: CatalogModel;
}

function makeMolecule(
  seedBase: number,
  node: LabNodeDef,
  providerModels: CatalogModel[],
): SatelliteNode[] {
  const count = Math.min(28, Math.max(node.baseSatellites, providerModels.length));
  const dots: SatelliteNode[] = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + (seeded(seedBase + i * 5) - 0.5) * 0.36;
    const isOuter = i % 3 === 0;
    const dist = isOuter
      ? node.cloudRadius * (0.58 + seeded(seedBase + i * 11) * 0.42)
      : node.cloudRadius * (0.28 + seeded(seedBase + i * 7) * 0.34);
    dots.push({
      index: i,
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist * 0.76,
      r: isOuter ? 1.5 + seeded(seedBase + i * 13) * 1.15 : 1.7 + seeded(seedBase + i * 17) * 1.35,
      o: 0.4 + seeded(seedBase + i * 19) * 0.55,
      drawLine: true,
      bright: i % 3 === 0,
      model: providerModels[i],
    });
  }
  return dots;
}

function SvgLabGlyph({
  glyph,
  color,
  className,
}: {
  glyph: LabNodeDef['glyph'];
  color: string;
  className?: string;
}) {
  const p = {
    x: -8,
    y: -8,
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    style: { pointerEvents: 'none' as const },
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

interface HoveredTarget {
  node: LabNodeDef;
  satelliteIdx: number | null;
  model: CatalogModel | undefined;
}

interface HeroOrbitStageProps {
  models: CatalogModel[];
  isPaused: boolean;
  darkMode?: boolean;
  onHoverChange?: (hoveredLabel: string | null) => void;
}

/**
 * Full-bleed interactive OpenRouter hero orbital constellation.
 * Every provider node AND every satellite dot in its molecular cloud is
 * mapped to a real live OpenRouter model. Hovering or clicking any node or
 * satellite illuminates the entire molecule in `#22D3EE`, pauses orbital
 * drift smoothly, displays a live model info popover, and links straight to
 * `/models/:author/:slug`.
 */
export function HeroOrbitStage({ models, isPaused, darkMode = true, onHoverChange }: HeroOrbitStageProps) {
  const brandHex = darkMode ? '#22D3EE' : '#0284C7';
  const shouldReduceMotion = useReducedMotion();
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const groupRefs = useRef<Map<string, SVGGElement>>(new Map());
  const phaseRef = useRef(0);
  const velocityRef = useRef(1);
  const pausedRef = useRef(isPaused);
  const hoveredNodeIdRef = useRef<string | null>(null);

  const [hovered, setHovered] = useState<HoveredTarget | null>(null);
  const [pinned, setPinned] = useState<HoveredTarget | null>(null);
  const [popoverPx, setPopoverPx] = useState<{ x: number; y: number } | null>(null);

  const activeTarget = hovered ?? pinned;
  pausedRef.current = isPaused;
  hoveredNodeIdRef.current = activeTarget?.node.id ?? null;

  const ringMap = useMemo(() => new Map(HERO_RINGS.map((r) => [r.id, r])), []);

  // Group real live models per provider (newest first, skipping ~ aliases)
  const providerModelsMap = useMemo(() => {
    const map = new Map<string, CatalogModel[]>();
    for (const node of LAB_NODES) {
      const list = models
        .filter(
          (m) =>
            !m.id.startsWith('~') &&
            m.provider.toLowerCase().includes(node.provider.toLowerCase()),
        )
        .sort((a, b) => b.created - a.created);
      map.set(node.id, list);
    }
    return map;
  }, [models]);

  const moleculesMap = useMemo(() => {
    const map = new Map<string, SatelliteNode[]>();
    LAB_NODES.forEach((node, idx) => {
      map.set(node.id, makeMolecule(idx * 41 + 13, node, providerModelsMap.get(node.id) ?? []));
    });
    return map;
  }, [providerModelsMap]);

  const applyPositions = (phase: number) => {
    for (const node of LAB_NODES) {
      const ring = ringMap.get(node.ringId) ?? HERO_RINGS[0];
      const rad =
        ((node.angleDeg + phase * (360 / ring.durationSec) * ring.direction) * Math.PI) / 180;
      const x = CX + ring.rx * Math.cos(rad);
      const y = CY + ring.ry * Math.sin(rad);

      const depth = (Math.sin(rad) + 1) / 2;
      const isActive = hoveredNodeIdRef.current === node.id;
      const scale = isActive ? 1.08 : 0.88 + depth * 0.2;
      const opacity = isActive ? 1 : 0.56 + depth * 0.44;

      const g = groupRefs.current.get(node.id);
      if (g) {
        g.setAttribute(
          'transform',
          `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(3)})`,
        );
        g.setAttribute('opacity', opacity.toFixed(3));
      }
    }
  };

  useEffect(() => {
    applyPositions(phaseRef.current);
    if (shouldReduceMotion) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const target = pausedRef.current || hoveredNodeIdRef.current ? 0 : 1;
      velocityRef.current += (target - velocityRef.current) * Math.min(1, dt * 5.5);

      if (velocityRef.current > 0.001) {
        phaseRef.current += dt * velocityRef.current;
      }

      applyPositions(phaseRef.current);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldReduceMotion]);

  const computePopoverPx = (el: SVGGElement | SVGCircleElement) => {
    const parentRect = containerRef.current?.getBoundingClientRect();
    const targetRect = el.getBoundingClientRect();
    if (!parentRect) return;
    setPopoverPx({
      x: targetRect.left + targetRect.width / 2 - parentRect.left,
      y: targetRect.top + targetRect.height / 2 - parentRect.top,
    });
  };

  const handleHoverTarget = (
    node: LabNodeDef,
    satelliteIdx: number | null,
    model: CatalogModel | undefined,
    el: SVGGElement | SVGCircleElement,
  ) => {
    setHovered({ node, satelliteIdx, model });
    onHoverChange?.(model ? stripPrefix(model.name) : node.label);
    computePopoverPx(el);
  };

  const handleClickTarget = (
    e: React.MouseEvent,
    node: LabNodeDef,
    satelliteIdx: number | null,
    model: CatalogModel | undefined,
    el: SVGGElement | SVGCircleElement,
  ) => {
    e.stopPropagation();
    // First click pins & shows exact molecule info popover; clicking the already-pinned model opens its page
    if (
      pinned &&
      pinned.node.id === node.id &&
      pinned.satelliteIdx === satelliteIdx &&
      model
    ) {
      navigate(`/models/${model.id}`);
      return;
    }
    setPinned({ node, satelliteIdx, model });
    computePopoverPx(el);
  };

  const clearSelection = () => {
    setHovered(null);
    setPinned(null);
    setPopoverPx(null);
    onHoverChange?.(null);
  };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 overflow-hidden"
      onClick={clearSelection}
    >
      {/* Atmospheric cyan-indigo sheen centered behind sculpted SwitchAI emblem */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: darkMode
            ? 'radial-gradient(ellipse 46% 58% at 67.5% 50%, rgba(34, 211, 238, 0.14), rgba(99, 102, 241, 0.08) 45%, transparent 74%)'
            : 'radial-gradient(ellipse 46% 58% at 67.5% 50%, rgba(2, 132, 199, 0.12), rgba(79, 70, 229, 0.06) 45%, transparent 74%)',
        }}
      />

      <svg
        className="h-full w-full"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id="orMetalFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={darkMode ? '#9CA3AF' : '#E4E4E7'} stopOpacity="0.95" />
            <stop offset="28%" stopColor={darkMode ? '#262A2E' : '#B4BAC4'} stopOpacity="0.96" />
            <stop offset="62%" stopColor={darkMode ? '#101214' : '#9CA3AF'} stopOpacity="0.98" />
            <stop offset="100%" stopColor={darkMode ? '#6B7280' : '#D4D4D8'} stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="orMetalEdge" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="35%" stopColor="#A1A1AA" stopOpacity="0.45" />
            <stop offset="68%" stopColor={brandHex} stopOpacity="0.42" />
            <stop offset="100%" stopColor={darkMode ? '#E4E4E7' : '#FFFFFF'} stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id="orCutout" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={darkMode ? '#07080A' : '#F4F4F5'} />
            <stop offset="100%" stopColor={darkMode ? '#14161A' : '#FFFFFF'} />
          </linearGradient>
        </defs>

        {HERO_RINGS.map((ring) => (
          <ellipse
            key={ring.id}
            cx={CX}
            cy={CY}
            rx={ring.rx}
            ry={ring.ry}
            stroke="currentColor"
            className="text-zinc-900 dark:text-white"
            strokeOpacity={ring.opacity}
            strokeWidth="1"
          />
        ))}

        {/* Frameless sculpted metallic SwitchAI dual-arrow emblem */}
        <g transform={`translate(${CX - 62}, ${CY - 62})`} pointerEvents="none">
          <defs>
            <linearGradient id="saCoreAccent" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={brandHex} />
              <stop offset="100%" stopColor={darkMode ? '#818CF8' : '#4F46E5'} />
            </linearGradient>
          </defs>
          <rect
            x="4"
            y="4"
            width="116"
            height="116"
            rx="34"
            fill="url(#orMetalFill)"
            stroke="url(#orMetalEdge)"
            strokeWidth="2.1"
          />
          <rect
            x="20"
            y="20"
            width="84"
            height="84"
            rx="22"
            fill="url(#orCutout)"
            stroke="url(#saCoreAccent)"
            strokeOpacity="0.45"
            strokeWidth="1.4"
          />
          <path
            d="M36 50 H86 L72 36 M88 74 H38 L52 88"
            stroke="url(#saCoreAccent)"
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M28 16 H84"
            stroke="#FFFFFF"
            strokeOpacity="0.6"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </g>

        {/* Render inactive molecules first, active molecule LAST so its lime glow sits on top */}
        {[...LAB_NODES]
          .sort((a, b) => {
            const aAct = activeTarget?.node.id === a.id ? 1 : 0;
            const bAct = activeTarget?.node.id === b.id ? 1 : 0;
            return aAct - bAct;
          })
          .map((node) => {
            const dots = moleculesMap.get(node.id) ?? [];
            const isClusterActive = activeTarget?.node.id === node.id;
            const centerModel = providerModelsMap.get(node.id)?.[0];

            return (
              <g
                key={node.id}
                ref={(el) => {
                  if (el) groupRefs.current.set(node.id, el);
                  else groupRefs.current.delete(node.id);
                }}
              >
                {/* Connecting stalks — illuminate bright brand accent when cluster is active! */}
                <g pointerEvents="none">
                  {dots.map((d) => (
                    <line
                      key={`stalk-${d.index}`}
                      x1="0"
                      y1="0"
                      x2={d.dx}
                      y2={d.dy}
                      stroke={isClusterActive ? brandHex : 'currentColor'}
                      className={isClusterActive ? undefined : 'text-zinc-400 dark:text-zinc-300'}
                      strokeOpacity={isClusterActive ? 0.85 : d.o * 0.16}
                      strokeWidth={isClusterActive ? 1.15 : 0.65}
                    />
                  ))}
                </g>

                {/* Interactive molecule / satellite dots (each maps to a real OpenRouter model!) */}
                {dots.map((d) => {
                  const isDotSelected =
                    isClusterActive && activeTarget?.satelliteIdx === d.index;
                  const fillColor = isClusterActive
                    ? brandHex
                    : d.bright
                      ? darkMode ? '#F4F4F5' : '#3F3F46'
                      : darkMode ? '#71717A' : '#A1A1AA';
                  return (
                    <g key={`dot-${d.index}`} className="cursor-pointer">
                      {isDotSelected && (
                        <circle
                          cx={d.dx}
                          cy={d.dy}
                          r={d.r + 5.5}
                          stroke={brandHex}
                          strokeWidth="1.4"
                          fill={darkMode ? 'rgba(34, 211, 238, 0.16)' : 'rgba(2, 132, 199, 0.14)'}
                          pointerEvents="none"
                        />
                      )}
                      {!isClusterActive && node.highlightRing && d.index === 3 && (
                        <circle
                          cx={d.dx}
                          cy={d.dy}
                          r={9.5}
                          stroke={brandHex}
                          strokeOpacity="0.45"
                          strokeWidth="0.9"
                          fill="none"
                          pointerEvents="none"
                        />
                      )}
                      <circle
                        cx={d.dx}
                        cy={d.dy}
                        r={isDotSelected ? d.r + 1.8 : isClusterActive ? d.r + 0.9 : d.r}
                        fill={fillColor}
                        opacity={isClusterActive ? 1 : d.o}
                        pointerEvents="none"
                      />
                      {/* Generous invisible hit circle so hovering/clicking tiny dots feels effortless */}
                      <circle
                        cx={d.dx}
                        cy={d.dy}
                        r={9}
                        fill="transparent"
                        onMouseEnter={(e) =>
                          handleHoverTarget(node, d.index, d.model ?? centerModel, e.currentTarget)
                        }
                        onMouseLeave={() => {
                          setHovered(null);
                          onHoverChange?.(null);
                        }}
                        onClick={(e) =>
                          handleClickTarget(
                            e,
                            node,
                            d.index,
                            d.model ?? centerModel,
                            e.currentTarget,
                          )
                        }
                      />
                    </g>
                  );
                })}

                {/* Center provider lab glyph */}
                <g
                  className="cursor-pointer"
                  onMouseEnter={(e) =>
                    handleHoverTarget(node, null, centerModel, e.currentTarget)
                  }
                  onMouseLeave={() => {
                    setHovered(null);
                    onHoverChange?.(null);
                  }}
                  onClick={(e) =>
                    handleClickTarget(e, node, null, centerModel, e.currentTarget)
                  }
                >
                  {/* Soft halo ring behind opaque center chip when active */}
                  {isClusterActive && (
                    <circle
                      cx="0"
                      cy="0"
                      r={20}
                      fill={darkMode ? 'rgba(34, 211, 238, 0.14)' : 'rgba(2, 132, 199, 0.12)'}
                      stroke={darkMode ? 'rgba(34, 211, 238, 0.45)' : 'rgba(2, 132, 199, 0.45)'}
                      strokeWidth="1"
                      pointerEvents="none"
                    />
                  )}
                  {/* Opaque center circle blocks converging stalk lines from obscuring the icon */}
                  <circle
                    cx="0"
                    cy="0"
                    r={isClusterActive ? 15.5 : 14}
                    className={
                      isClusterActive
                        ? 'fill-white stroke-[var(--brand)] dark:fill-[#0B0D10]'
                        : node.glyph === 'letterZ'
                          ? 'fill-zinc-900 stroke-zinc-700 dark:fill-zinc-100 dark:stroke-white/80'
                          : 'fill-white stroke-zinc-300 dark:fill-[#0B0D10] dark:stroke-white/15'
                    }
                    strokeWidth={isClusterActive ? 1.8 : 1}
                  />
                  {(() => {
                    const isMono =
                      node.color === '#FFFFFF' ||
                      node.color === '#F4F4F5' ||
                      node.color === '#E4E4E7' ||
                      node.color === '#E5E7EB';
                    const isZ = node.glyph === 'letterZ';
                    if (isClusterActive) {
                      return (
                        <SvgLabGlyph
                          glyph={node.glyph}
                          color={brandHex}
                        />
                      );
                    }
                    if (isZ) {
                      return (
                        <SvgLabGlyph
                          glyph={node.glyph}
                          color="currentColor"
                          className="text-white dark:text-zinc-900"
                        />
                      );
                    }
                    return (
                      <SvgLabGlyph
                        glyph={node.glyph}
                        color={isMono ? 'currentColor' : node.color}
                        className={isMono ? 'text-zinc-900 dark:text-zinc-100' : undefined}
                      />
                    );
                  })()}
                </g>
              </g>
            );
          })}
      </svg>

      {/* Left readability vignette */}
      <div
        className="pointer-events-none absolute inset-0 hidden dark:block"
        style={{
          background:
            'linear-gradient(90deg, #06080D 0%, #06080D 18%, rgba(6,8,13,0.82) 33%, rgba(6,8,13,0.22) 50%, rgba(6,8,13,0) 66%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 dark:hidden"
        style={{
          background:
            'linear-gradient(90deg, #ffffff 0%, #ffffff 18%, rgba(255,255,255,0.85) 34%, rgba(255,255,255,0.2) 52%, rgba(255,255,255,0) 68%)',
        }}
      />

      {/* Interactive model info popover — outer wrapper handles centering so Framer Motion never overrides translate */}
      <AnimatePresence>
        {activeTarget && popoverPx && (() => {
          const placeBelow = popoverPx.y < 195;
          const clampedX = Math.max(
            125,
            Math.min(popoverPx.x, (containerRef.current?.clientWidth ?? 1200) - 125),
          );
          const anchorY = placeBelow ? popoverPx.y + 24 : popoverPx.y - 24;
          return (
            <div
              key={`${activeTarget.node.id}-${activeTarget.satelliteIdx ?? 'center'}`}
              style={{
                left: `${clampedX}px`,
                top: `${anchorY}px`,
              }}
              className={`pointer-events-none absolute z-[80] -translate-x-1/2 ${
                placeBelow ? '' : '-translate-y-full'
              }`}
            >
              <motion.div
                initial={{ opacity: 0, y: placeBelow ? -6 : 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: placeBelow ? -4 : 4, scale: 0.96 }}
                transition={{ duration: 0.14, ease: 'easeOut' }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (activeTarget.model) navigate(`/models/${activeTarget.model.id}`);
                }}
                className="pointer-events-auto w-56 cursor-pointer rounded-lg border border-zinc-200 bg-white/95 p-3 shadow-2xl backdrop-blur-md transition-colors hover:border-[var(--brand-border)] dark:border-white/15 dark:bg-[#141518]/95"
              >
                {(() => {
                  const m = activeTarget.model;
                  const outputs = m?.architecture.outputModalities ?? ['text'];
                  return (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2 text-zinc-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1.5">
                          <ProviderIcon
                            provider={activeTarget.node.provider}
                            size="sm"
                            className="h-5 w-5 rounded"
                          />
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">
                            {activeTarget.node.label}
                          </span>
                        </span>
                        {m?.zdr && (
                          <span className="rounded border border-zinc-200 px-1 font-mono text-[9px] dark:border-zinc-700">
                            ZDR
                          </span>
                        )}
                      </div>

                      <div className="truncate text-[13px] font-semibold text-zinc-900 dark:text-white">
                        {m ? stripPrefix(m.name) : `${activeTarget.node.label} models`}
                      </div>

                      <div className="flex items-center justify-between pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span>Context</span>
                        <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-200">
                          {m ? formatContextLength(m.contextLength) : '—'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span>Pricing</span>
                        <span className="font-mono tabular-nums text-emerald-600 dark:text-[var(--brand)]">
                          {m
                            ? m.pricing.isFree
                              ? 'Free'
                              : formatPricePerMillion(m.pricing.promptPerMillion)
                            : '—'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span>Outputs</span>
                        <span className="flex items-center gap-1.5">
                          {outputs.slice(0, 3).map((mod) => {
                            const ModIcon = MODALITY_ICONS[mod] ?? Type;
                            return (
                              <ModIcon
                                key={mod}
                                className="h-3.5 w-3.5 text-zinc-700 dark:text-zinc-300"
                                aria-label={mod}
                              />
                            );
                          })}
                        </span>
                      </div>

                      {m && (
                        <div className="border-t border-zinc-200 pt-1.5 font-mono text-[10px] text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                          {pinned ? 'Click card to open model →' : 'Click dot to pin · open →'}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
