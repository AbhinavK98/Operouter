import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, RotateCcw, X } from 'lucide-react';
import type { FilterState } from '../types/catalog';
import { formatContextLength } from '../lib/format';

interface FilterSidebarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  availableProviders: string[];
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const MODALITIES = ['text', 'image', 'audio', 'video', 'file'];
const PARAMETERS = ['tools', 'reasoning', 'structured_outputs', 'temperature', 'top_p', 'response_format'];

function toggleArrayItem(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function AccordionSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border-b border-zinc-200 py-3.5 dark:border-zinc-800">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between text-left text-xs font-semibold text-zinc-900 dark:text-zinc-100"
      >
        <span>{title}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-zinc-500 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="pt-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FilterContent({
  filters,
  onChange,
  onReset,
  availableProviders,
}: Omit<FilterSidebarProps, 'mobileOpen' | 'onCloseMobile'>) {
  return (
    <div>
      <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          Filters
        </span>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 text-xs text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      <AccordionSection title="Input Modalities">
        <div className="flex flex-wrap gap-1.5">
          {MODALITIES.map((mod) => {
            const active = filters.inputModalities.includes(mod);
            return (
              <button
                key={`in-${mod}`}
                type="button"
                onClick={() =>
                  onChange({
                    ...filters,
                    inputModalities: toggleArrayItem(filters.inputModalities, mod),
                  })
                }
                className={`rounded-md border px-2 py-1 text-xs capitalize transition-colors ${
                  active
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-700'
                }`}
              >
                {mod}
              </button>
            );
          })}
        </div>
      </AccordionSection>

      <AccordionSection title="Output Modalities" defaultOpen={false}>
        <div className="flex flex-wrap gap-1.5">
          {MODALITIES.map((mod) => {
            const active = filters.outputModalities.includes(mod);
            return (
              <button
                key={`out-${mod}`}
                type="button"
                onClick={() =>
                  onChange({
                    ...filters,
                    outputModalities: toggleArrayItem(filters.outputModalities, mod),
                  })
                }
                className={`rounded-md border px-2 py-1 text-xs capitalize transition-colors ${
                  active
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-700'
                }`}
              >
                {mod}
              </button>
            );
          })}
        </div>
      </AccordionSection>

      <AccordionSection title="Context Length">
        <div className="mb-2 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
          <span>Minimum</span>
          <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {filters.minContext === 0 ? 'Any' : `${formatContextLength(filters.minContext)}+`}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={2_000_000}
          step={8_000}
          value={filters.minContext}
          onChange={(e) => onChange({ ...filters, minContext: Number(e.target.value) })}
          className="w-full accent-zinc-900 dark:accent-zinc-100"
        />
        <div className="mt-1 flex justify-between font-mono text-[10px] text-zinc-400">
          <span>Any</span>
          <span>128K</span>
          <span>1M</span>
          <span>2M</span>
        </div>
      </AccordionSection>

      <AccordionSection title="Prompt Pricing">
        <div className="mb-2 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
          <span>Max $/M tokens</span>
          <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
            {filters.maxPricePerMillion >= 30 ? 'Any' : `$${filters.maxPricePerMillion}/M`}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={30}
          step={0.5}
          value={filters.maxPricePerMillion}
          onChange={(e) => onChange({ ...filters, maxPricePerMillion: Number(e.target.value) })}
          className="w-full accent-zinc-900 dark:accent-zinc-100"
        />
      </AccordionSection>

      <AccordionSection title="Supported Parameters">
        <div className="flex flex-wrap gap-1.5">
          {PARAMETERS.map((param) => {
            const active = filters.parameters.includes(param);
            return (
              <button
                key={param}
                type="button"
                onClick={() =>
                  onChange({
                    ...filters,
                    parameters: toggleArrayItem(filters.parameters, param),
                  })
                }
                className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                  active
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                }`}
              >
                {param}
              </button>
            );
          })}
        </div>
      </AccordionSection>

      <AccordionSection title="Zero Data Retention" defaultOpen={false}>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={filters.zdrOnly}
            onChange={(e) => onChange({ ...filters, zdrOnly: e.target.checked })}
            className="h-3.5 w-3.5 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-500 dark:border-zinc-700"
          />
          <span>ZDR endpoints only</span>
        </label>
      </AccordionSection>

      <AccordionSection title={`Series / Provider (${availableProviders.length})`} defaultOpen={false}>
        <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
          {availableProviders.map((provider) => {
            const active = filters.providers.includes(provider);
            return (
              <label
                key={provider}
                className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() =>
                    onChange({
                      ...filters,
                      providers: toggleArrayItem(filters.providers, provider),
                    })
                  }
                  className="h-3.5 w-3.5 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-500 dark:border-zinc-700"
                />
                <span className="truncate font-mono text-[11px]">{provider}</span>
              </label>
            );
          })}
        </div>
      </AccordionSection>
    </div>
  );
}

export function FilterSidebar(props: FilterSidebarProps) {
  return (
    <>
      <aside className="hidden w-60 shrink-0 lg:block">
        <div className="sticky top-20 pr-2">
          <FilterContent {...props} />
        </div>
      </aside>

      <AnimatePresence>
        {props.mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={props.onCloseMobile}
              className="fixed inset-0 z-50 bg-black/40 lg:hidden"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] overflow-y-auto border-r border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#07090E] lg:hidden"
            >
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={props.onCloseMobile}
                  className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <FilterContent {...props} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
