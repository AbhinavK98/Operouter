"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.estimateTokens = estimateTokens;
exports.matchGlob = matchGlob;
exports.ruleMatchesContext = ruleMatchesContext;
exports.evaluateRoutingRules = evaluateRoutingRules;
exports.buildRoutingHeaders = buildRoutingHeaders;
const CHARS_PER_TOKEN = 4;
/**
 * Fast, deterministic character-based token estimate suitable for live IDE routing.
 */
function estimateTokens(text) {
    if (!text)
        return 0;
    return Math.max(1, Math.ceil(text.length / CHARS_PER_TOKEN));
}
/**
 * Normalizes path separators to POSIX forward slashes for consistent glob matching.
 */
function normalizePath(filePath) {
    return filePath.replace(/\\/g, '/').replace(/^\.\//, '');
}
/**
 * Lightweight, safe glob matcher supporting `**`, `*`, `?`, and simple `{a,b}` braces.
 * Avoids regex injection by escaping all non-glob metacharacters.
 */
function matchGlob(pattern, filePath) {
    const normPattern = normalizePath(pattern);
    const normPath = normalizePath(filePath);
    let regexStr = '^';
    let i = 0;
    while (i < normPattern.length) {
        const ch = normPattern[i];
        if (ch === '*') {
            if (normPattern[i + 1] === '*') {
                if (normPattern[i + 2] === '/') {
                    // `**/` matches zero or more directories
                    regexStr += '(?:.*/)?';
                    i += 3;
                }
                else {
                    regexStr += '.*';
                    i += 2;
                }
            }
            else {
                regexStr += '[^/]*';
                i += 1;
            }
            continue;
        }
        if (ch === '?') {
            regexStr += '[^/]';
            i += 1;
            continue;
        }
        if (ch === '{') {
            const closeIdx = normPattern.indexOf('}', i + 1);
            if (closeIdx !== -1) {
                const inner = normPattern
                    .slice(i + 1, closeIdx)
                    .split(',')
                    .map((part) => escapeRegex(part.trim()));
                regexStr += `(?:${inner.join('|')})`;
                i = closeIdx + 1;
                continue;
            }
        }
        regexStr += escapeRegex(ch);
        i += 1;
    }
    regexStr += '$';
    return new RegExp(regexStr).test(normPath);
}
function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function matchesIntent(ruleIntent, actual) {
    if (!ruleIntent)
        return true;
    return Array.isArray(ruleIntent) ? ruleIntent.includes(actual) : ruleIntent === actual;
}
/**
 * Checks whether a single routing rule matches the collected editor context.
 */
function ruleMatchesContext(rule, ctx) {
    const { match } = rule;
    if (match.languages && match.languages.length > 0) {
        const langLower = ctx.languageId.toLowerCase();
        const matched = match.languages.some((l) => l.toLowerCase() === langLower);
        if (!matched)
            return false;
    }
    if (match.globs && match.globs.length > 0) {
        const matched = match.globs.some((pattern) => matchGlob(pattern, ctx.relativePath));
        if (!matched)
            return false;
    }
    if (typeof match.minTokens === 'number' && ctx.estimatedTokens < match.minTokens) {
        return false;
    }
    if (typeof match.maxTokens === 'number' && ctx.estimatedTokens > match.maxTokens) {
        return false;
    }
    const totalDiagnostics = ctx.diagnosticErrors + ctx.diagnosticWarnings;
    if (typeof match.minDiagnostics === 'number' && totalDiagnostics < match.minDiagnostics) {
        return false;
    }
    if (!matchesIntent(match.taskIntent, ctx.taskIntent)) {
        return false;
    }
    if (typeof match.minDirtyFiles === 'number') {
        const dirty = ctx.git?.dirtyFileCount ?? 0;
        if (dirty < match.minDirtyFiles)
            return false;
    }
    return true;
}
/**
 * Evaluates declarative routing rules in priority order (higher priority first,
 * preserving declaration order on ties), honoring session manual override.
 */
function evaluateRoutingRules(ctx, rules, defaultModel, overrideModel) {
    if (overrideModel && overrideModel.trim().length > 0) {
        return {
            model: overrideModel.trim(),
            fallbackModels: [],
            ruleId: 'manual-override',
            reason: 'Pinned manually for current session',
            isOverride: true,
        };
    }
    const indexed = rules.map((rule, index) => ({
        rule,
        index,
        priority: rule.priority ?? 0,
    }));
    indexed.sort((a, b) => b.priority - a.priority || a.index - b.index);
    for (const { rule } of indexed) {
        if (ruleMatchesContext(rule, ctx)) {
            return {
                model: rule.model,
                fallbackModels: rule.fallbackModels ? [...rule.fallbackModels] : [],
                ruleId: rule.id,
                reason: rule.reason,
                isOverride: false,
            };
        }
    }
    return {
        model: defaultModel,
        fallbackModels: [],
        ruleId: 'default',
        reason: 'No routing rule matched; using default model',
        isOverride: false,
    };
}
/**
 * Builds standard outbound transparency headers for context-aware routing.
 */
function buildRoutingHeaders(decision) {
    return {
        'X-OpenRouter-Route-Rule-Id': decision.ruleId,
        'X-OpenRouter-Route-Reason': decision.reason.replace(/[\r\n]+/g, ' ').slice(0, 240),
    };
}
//# sourceMappingURL=engine.js.map