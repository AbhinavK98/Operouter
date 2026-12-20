export type SpendAlertState = 'normal' | 'warning' | 'critical';

export interface ModelSpendRow {
  model: string;
  costUsd: number;
  sharePct: number;
}

/**
 * Computes spend guard alert level from spend vs. budget and configured thresholds.
 */
export function computeSpendAlertState(
  spendUsd: number,
  budgetUsd: number,
  warningPct = 80,
  hardPct = 100,
): SpendAlertState {
  if (budgetUsd <= 0) return 'normal';
  const pct = (spendUsd / budgetUsd) * 100;
  if (pct >= hardPct) return 'critical';
  if (pct >= warningPct) return 'warning';
  return 'normal';
}

/**
 * Formats the VS Code status bar text displaying live spend vs. budget and guard state.
 */
export function formatSpendStatusBarText(
  spendUsd: number,
  budgetUsd: number,
  state: SpendAlertState,
  snoozed = false,
): string {
  const formattedSpend = `$${spendUsd.toFixed(2)}`;
  const formattedBudget = `$${budgetUsd.toFixed(2)}`;
  const suffix = snoozed ? ' (snoozed)' : state === 'critical' ? ' (downgraded)' : '';

  switch (state) {
    case 'critical':
      return `$(error) ${formattedSpend} / ${formattedBudget}${suffix}`;
    case 'warning':
      return `$(warning) ${formattedSpend} / ${formattedBudget}${suffix}`;
    case 'normal':
    default:
      return `$(shield) ${formattedSpend} / ${formattedBudget}${suffix}`;
  }
}

/**
 * Converts a per-model spend map into sorted rows with percentage share.
 */
export function formatPerModelBreakdown(byModel: Record<string, number>): ModelSpendRow[] {
  const entries = Object.entries(byModel).filter(([, cost]) => cost > 0);
  const total = entries.reduce((sum, [, cost]) => sum + cost, 0);

  return entries
    .map(([model, costUsd]) => ({
      model,
      costUsd: Number(costUsd.toFixed(6)),
      sharePct: total > 0 ? Number(((costUsd / total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.costUsd - a.costUsd);
}

