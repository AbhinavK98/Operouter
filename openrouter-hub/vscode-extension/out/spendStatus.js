"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeSpendAlertState = computeSpendAlertState;
exports.formatSpendStatusBarText = formatSpendStatusBarText;
exports.formatPerModelBreakdown = formatPerModelBreakdown;
/**
 * Computes spend guard alert level from spend vs. budget and configured thresholds.
 */
function computeSpendAlertState(spendUsd, budgetUsd, warningPct = 80, hardPct = 100) {
    if (budgetUsd <= 0)
        return 'normal';
    const pct = (spendUsd / budgetUsd) * 100;
    if (pct >= hardPct)
        return 'critical';
    if (pct >= warningPct)
        return 'warning';
    return 'normal';
}
/**
 * Formats the VS Code status bar text displaying live spend vs. budget and guard state.
 */
function formatSpendStatusBarText(spendUsd, budgetUsd, state, snoozed = false) {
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
function formatPerModelBreakdown(byModel) {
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
//# sourceMappingURL=spendStatus.js.map