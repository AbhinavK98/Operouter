import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import type { PercentileKey, PercentilePoint, ProviderSeriesPoint } from '../../types/catalog';
import {
  LATENCY_COLORS,
  PERCENTILE_KEYS,
  PercentileLineChart,
  ProviderLineChart,
  THROUGHPUT_COLORS,
  type ProviderLineSeries,
} from './TelemetryCharts';

export type ExpandableChartConfig =
  | {
      kind: 'percentile';
      title: string;
      unitLabel: string;
      palette: 'throughput' | 'latency';
      data: PercentilePoint[];
      formatValue: (v: number) => string;
      formatCell: (v: number) => string;
    }
  | {
      kind: 'provider';
      title: string;
      unitLabel: string;
      data: ProviderSeriesPoint[];
      series: ProviderLineSeries[];
      formatValue: (v: number) => string;
      formatCell: (v: number) => string;
    };

type SortCol = 'label' | 'min' | 'max' | 'avg';

interface StatRow {
  id: string;
  label: string;
  color: string;
  min: number | null;
  max: number | null;
  avg: number | null;
}

function summarize(values: number[]): { min: number | null; max: number | null; avg: number | null } {
  if (values.length === 0) return { min: null, max: null, avg: null };
  let min = values[0];
  let max = values[0];
  let sum = 0;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  return { min, max, avg: sum / values.length };
}

export function ChartExpandModal({
  config,
  onClose,
}: {
  config: ExpandableChartConfig | null;
  onClose: () => void;
}) {
  const [sortCol, setSortCol] = useState<SortCol>('avg');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  useEffect(() => {
    setHidden(new Set());
  }, [config]);

  useEffect(() => {
    if (!config) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [config, onClose]);

  const rows = useMemo<StatRow[]>(() => {
    if (!config) return [];
    let list: StatRow[] = [];
    if (config.kind === 'percentile') {
      const colors = config.palette === 'throughput' ? THROUGHPUT_COLORS : LATENCY_COLORS;
      list = PERCENTILE_KEYS.map((key) => {
        const vals = config.data
          .map((d) => d[key])
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
        const stats = summarize(vals);
        return {
          id: key,
          label: key.toUpperCase(),
          color: colors[key],
          ...stats,
        };
      });
    } else {
      list = config.series.map((s) => {
        const vals = config.data
          .map((d) => d.values[s.id])
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
        const stats = summarize(vals);
        return {
          id: s.id,
          label: s.label,
          color: s.color,
          ...stats,
        };
      });
    }
    return list.sort((a, b) => {
      if (sortCol === 'label') {
        return sortDir === 'asc'
          ? a.label.localeCompare(b.label)
          : b.label.localeCompare(a.label);
      }
      const av = a[sortCol] ?? -Infinity;
      const bv = b[sortCol] ?? -Infinity;
      return sortDir === 'asc' ? av - bv : bv - av;
    });
  }, [config, sortCol, sortDir]);

  const toggleSort = (col: SortCol) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir(col === 'label' ? 'asc' : 'desc');
    }
  };

  const toggleSeries = (id: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const SortIcon = ({ col }: { col: SortCol }) =>
    sortCol === col ? (
      sortDir === 'desc' ? (
        <ArrowDown className="h-3 w-3" />
      ) : (
        <ArrowUp className="h-3 w-3" />
      )
    ) : null;

  return (
    <AnimatePresence>
      {config && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-[1px]"
          />

          <motion.div
            role="dialog"
            aria-label={config.title}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0B0D0F]"
          >
            <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-6 py-4 dark:border-white/10">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {config.title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close chart modal"
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/40 p-4 dark:border-white/10 dark:bg-white/[0.02]">
                {config.kind === 'percentile' ? (
                  <PercentileLineChart
                    data={config.data}
                    colors={
                      config.palette === 'throughput' ? THROUGHPUT_COLORS : LATENCY_COLORS
                    }
                    formatValue={config.formatValue}
                    unitLabel={config.unitLabel}
                    height={260}
                    showAxes
                    hiddenKeys={hidden as Set<PercentileKey>}
                  />
                ) : (
                  <ProviderLineChart
                    data={config.data}
                    series={config.series}
                    formatValue={config.formatValue}
                    unitLabel={config.unitLabel}
                    height={260}
                    showAxes
                    hiddenIds={hidden}
                  />
                )}
              </div>

              <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400">
                    <tr>
                      <th className="w-10 px-4 py-2.5" />
                      <th className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('label')}
                          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          {config.kind === 'percentile' ? 'Percentile' : 'Provider'}
                          <SortIcon col="label" />
                        </button>
                      </th>
                      <th className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('min')}
                          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          Min <SortIcon col="min" />
                        </button>
                      </th>
                      <th className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('max')}
                          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          Max <SortIcon col="max" />
                        </button>
                      </th>
                      <th className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('avg')}
                          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          Avg <SortIcon col="avg" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-white/10">
                    {rows.map((r) => {
                      const isHidden = hidden.has(r.id);
                      return (
                        <tr
                          key={r.id}
                          onClick={() => toggleSeries(r.id)}
                          className={`cursor-pointer transition-opacity hover:bg-zinc-50 dark:hover:bg-white/[0.03] ${
                            isHidden ? 'opacity-40' : ''
                          }`}
                        >
                          <td className="px-4 py-2.5">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: r.color }}
                            />
                          </td>
                          <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                            {r.label}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                            {r.min === null ? '—' : config.formatCell(r.min)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                            {r.max === null ? '—' : config.formatCell(r.max)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                            {r.avg === null ? '—' : config.formatCell(r.avg)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
