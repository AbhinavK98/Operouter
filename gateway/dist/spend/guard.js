export class BudgetExceededError extends Error {
    statusCode = 402;
    originalModel;
    projectedUsd;
    limitUsd;
    constructor(originalModel, projectedUsd, limitUsd, windowName) {
        super(`Budget exceeded for ${windowName} window: projected $${projectedUsd.toFixed(4)} > limit $${limitUsd.toFixed(2)} (model: ${originalModel})`);
        this.name = 'BudgetExceededError';
        this.originalModel = originalModel;
        this.projectedUsd = projectedUsd;
        this.limitUsd = limitUsd;
    }
}
export const DEFAULT_MODEL_PRICING = {
    'anthropic/claude-3.7-sonnet': { promptPerMillion: 3.0, completionPerMillion: 15.0 },
    'openai/gpt-4o': { promptPerMillion: 2.5, completionPerMillion: 10.0 },
    'google/gemini-2.5-pro': { promptPerMillion: 1.25, completionPerMillion: 5.0 },
    'deepseek/deepseek-chat': { promptPerMillion: 0.27, completionPerMillion: 1.1 },
    'openai/gpt-4o-mini': { promptPerMillion: 0.15, completionPerMillion: 0.6 },
    'google/gemini-2.0-flash-001': { promptPerMillion: 0.1, completionPerMillion: 0.4 },
};
export const DEFAULT_DOWNGRADE_CHAIN = [
    'anthropic/claude-3.7-sonnet',
    'openai/gpt-4o',
    'deepseek/deepseek-chat',
    'openai/gpt-4o-mini',
];
export const DEFAULT_BUDGET_CONFIG = {
    sessionUsd: 5.0,
    dailyUsd: 10.0,
    monthlyUsd: 50.0,
    warningPct: 80,
    hardPct: 100,
    downgradeChain: DEFAULT_DOWNGRADE_CHAIN,
};
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_MS = 30 * DAY_MS;
function safeUnitCost(model, pricingMap) {
    return pricingMap[model] ?? { promptPerMillion: 1.0, completionPerMillion: 3.0 };
}
/**
 * Estimates USD cost for prompt and completion tokens.
 */
export function estimateCostUsd(model, promptTokens, completionTokens, pricingMap = DEFAULT_MODEL_PRICING) {
    const unit = safeUnitCost(model, pricingMap);
    const inputUsd = (Math.max(0, promptTokens) / 1_000_000) * unit.promptPerMillion;
    const outputUsd = (Math.max(0, completionTokens) / 1_000_000) * unit.completionPerMillion;
    return Number((inputUsd + outputUsd).toFixed(8));
}
/**
 * Picks the next cheaper candidate model in the configured downgrade chain.
 */
export function getNextDowngradeModel(currentModel, chain, pricingMap = DEFAULT_MODEL_PRICING) {
    const currentIdx = chain.indexOf(currentModel);
    if (currentIdx !== -1 && currentIdx < chain.length - 1) {
        return chain[currentIdx + 1];
    }
    const currentCost = safeUnitCost(currentModel, pricingMap).promptPerMillion +
        safeUnitCost(currentModel, pricingMap).completionPerMillion;
    const cheaper = chain
        .filter((candidate) => candidate !== currentModel)
        .map((candidate) => ({
        candidate,
        score: safeUnitCost(candidate, pricingMap).promptPerMillion +
            safeUnitCost(candidate, pricingMap).completionPerMillion,
    }))
        .filter((entry) => entry.score < currentCost)
        .sort((a, b) => b.score - a.score);
    return cheaper[0]?.candidate ?? null;
}
/**
 * Builds standard downgrade transparency headers for HTTP responses.
 */
export function buildDowngradeHeaders(decision) {
    return {
        'X-OpenRouter-Downgraded': decision.downgraded ? 'true' : 'false',
        'X-OpenRouter-Original-Model': decision.originalModel,
        'X-OpenRouter-Effective-Model': decision.effectiveModel,
        'X-OpenRouter-Downgrade-Reason': decision.downgradeReason || 'none',
    };
}
/**
 * In-memory atomic spend guard enforcing rolling session, daily, and monthly
 * budgets via synchronous worst-case reservation + post-completion reconciliation.
 */
export class SpendGuard {
    ledger;
    reservations = new Map();
    sessionStartTs;
    budget;
    pricingMap;
    nowFn;
    onLedgerChange;
    nextSeq = 1;
    constructor(options) {
        this.ledger = options?.initialLedger ?? new Map();
        this.onLedgerChange = options?.onLedgerChange;
        this.budget = {
            ...DEFAULT_BUDGET_CONFIG,
            ...options?.budget,
            downgradeChain: options?.budget?.downgradeChain ?? DEFAULT_DOWNGRADE_CHAIN,
        };
        this.pricingMap = {
            ...DEFAULT_MODEL_PRICING,
            ...options?.pricingMap,
        };
        this.nowFn = options?.nowFn ?? (() => Date.now());
        this.sessionStartTs = this.nowFn();
    }
    /**
     * Merges updated live pricing entries (e.g. from OpenRouter's public catalog).
     */
    updatePricing(entries) {
        this.pricingMap = {
            ...this.pricingMap,
            ...entries,
        };
    }
    getSummary(workspaceKey) {
        const now = this.nowFn();
        const entries = this.ledger.get(workspaceKey) ?? [];
        const byModel = {};
        let sessionUsd = 0;
        let dailyUsd = 0;
        let monthlyUsd = 0;
        for (const entry of entries) {
            if (entry.timestamp >= now - MONTH_MS) {
                monthlyUsd += entry.costUsd;
                byModel[entry.model] = Number(((byModel[entry.model] ?? 0) + entry.costUsd).toFixed(8));
            }
            if (entry.timestamp >= now - DAY_MS) {
                dailyUsd += entry.costUsd;
            }
            if (entry.timestamp >= this.sessionStartTs) {
                sessionUsd += entry.costUsd;
            }
        }
        let reservedUsd = 0;
        for (const res of this.reservations.values()) {
            if (res.workspaceKey === workspaceKey) {
                reservedUsd += res.reservedUsd;
            }
        }
        return {
            workspaceKey,
            sessionUsd: Number(sessionUsd.toFixed(8)),
            dailyUsd: Number(dailyUsd.toFixed(8)),
            monthlyUsd: Number(monthlyUsd.toFixed(8)),
            reservedUsd: Number(reservedUsd.toFixed(8)),
            budget: this.budget,
            byModel,
        };
    }
    /**
     * Atomically reserves worst-case cost (prompt tokens + max_tokens) before forwarding
     * a request. Walks the downgrade chain when a soft threshold would be breached unless
     * `optOutDowngrade` is true.
     */
    reserve(params) {
        const summary = this.getSummary(params.workspaceKey);
        const softRatio = this.budget.warningPct / 100;
        const hardRatio = this.budget.hardPct / 100;
        const evaluateCandidate = (candidate) => {
            const worstCaseUsd = estimateCostUsd(candidate, params.estimatedPromptTokens, params.maxTokens, this.pricingMap);
            const windows = [
                { name: 'session', used: summary.sessionUsd + summary.reservedUsd, limit: this.budget.sessionUsd },
                { name: 'daily', used: summary.dailyUsd + summary.reservedUsd, limit: this.budget.dailyUsd },
                { name: 'monthly', used: summary.monthlyUsd + summary.reservedUsd, limit: this.budget.monthlyUsd },
            ];
            let breachesSoft = false;
            let breachesHard = false;
            let failingWindow = 'session';
            let failingProjected = 0;
            let failingLimit = 0;
            for (const w of windows) {
                if (w.limit <= 0)
                    continue;
                const projected = w.used + worstCaseUsd;
                if (projected > w.limit * hardRatio) {
                    breachesHard = true;
                    failingWindow = w.name;
                    failingProjected = projected;
                    failingLimit = w.limit;
                    break;
                }
                if (projected >= w.limit * softRatio) {
                    breachesSoft = true;
                    failingWindow = w.name;
                    failingProjected = projected;
                    failingLimit = w.limit;
                }
            }
            return { worstCaseUsd, breachesSoft, breachesHard, failingWindow, failingProjected, failingLimit };
        };
        let effectiveModel = params.model;
        let downgraded = false;
        let downgradeReason = '';
        let check = evaluateCandidate(effectiveModel);
        if ((check.breachesSoft || check.breachesHard) && !params.optOutDowngrade) {
            let next = getNextDowngradeModel(effectiveModel, this.budget.downgradeChain, this.pricingMap);
            while (next && (check.breachesSoft || check.breachesHard)) {
                effectiveModel = next;
                downgraded = true;
                downgradeReason = check.breachesHard ? 'hard-budget-threshold' : 'soft-budget-threshold';
                check = evaluateCandidate(effectiveModel);
                if (!check.breachesSoft && !check.breachesHard)
                    break;
                next = getNextDowngradeModel(effectiveModel, this.budget.downgradeChain, this.pricingMap);
            }
        }
        if (check.breachesHard) {
            throw new BudgetExceededError(params.model, check.failingProjected, check.failingLimit, check.failingWindow);
        }
        const reservationId = `res_${this.nextSeq++}`;
        this.reservations.set(reservationId, {
            id: reservationId,
            workspaceKey: params.workspaceKey,
            originalModel: params.model,
            effectiveModel,
            reservedUsd: check.worstCaseUsd,
            createdAt: this.nowFn(),
        });
        const thresholdState = downgraded
            ? 'warning'
            : check.breachesSoft
                ? 'warning'
                : 'normal';
        return {
            reservationId,
            originalModel: params.model,
            effectiveModel,
            downgraded,
            downgradeReason,
            reservedUsd: check.worstCaseUsd,
            thresholdState,
        };
    }
    /**
     * Reconciles a reservation with actual provider usage and releases any unused funds.
     */
    reconcile(params) {
        const reservation = this.reservations.get(params.reservationId);
        if (!reservation)
            return 0;
        this.reservations.delete(params.reservationId);
        const model = params.actualModel ?? reservation.effectiveModel;
        const finalCost = typeof params.actualCostUsd === 'number' && Number.isFinite(params.actualCostUsd)
            ? params.actualCostUsd
            : estimateCostUsd(model, params.promptTokens, params.completionTokens, this.pricingMap);
        const list = this.ledger.get(reservation.workspaceKey) ?? [];
        list.push({
            timestamp: this.nowFn(),
            model,
            costUsd: finalCost,
            promptTokens: params.promptTokens,
            completionTokens: params.completionTokens,
        });
        this.ledger.set(reservation.workspaceKey, list);
        this.onLedgerChange?.(this.ledger);
        return finalCost;
    }
    /**
     * Releases an active reservation without recording spend (e.g., on upstream abort/error).
     */
    release(reservationId) {
        this.reservations.delete(reservationId);
    }
}
