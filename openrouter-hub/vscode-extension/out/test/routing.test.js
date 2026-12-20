"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const assert = __importStar(require("node:assert/strict"));
const node_test_1 = require("node:test");
const engine_1 = require("../routing/engine");
const baseCtx = {
    languageId: 'typescript',
    relativePath: 'src/services/auth.ts',
    selectionLength: 400,
    estimatedTokens: 1200,
    diagnosticErrors: 2,
    diagnosticWarnings: 1,
    taskIntent: 'refactor',
    git: {
        dirtyFileCount: 4,
        stagedFileCount: 1,
        diffLines: 140,
    },
};
(0, node_test_1.describe)('routing engine', () => {
    (0, node_test_1.it)('estimates tokens deterministically from text length', () => {
        assert.equal((0, engine_1.estimateTokens)(''), 0);
        assert.equal((0, engine_1.estimateTokens)('a'), 1);
        assert.equal((0, engine_1.estimateTokens)('abcd'), 1);
        assert.equal((0, engine_1.estimateTokens)('abcdefgh'), 2);
        assert.equal((0, engine_1.estimateTokens)('x'.repeat(400)), 100);
    });
    (0, node_test_1.it)('matches globs safely including **, *, ?, and braces', () => {
        assert.equal((0, engine_1.matchGlob)('**/*.ts', 'src/services/auth.ts'), true);
        assert.equal((0, engine_1.matchGlob)('**/*.ts', 'auth.ts'), true);
        assert.equal((0, engine_1.matchGlob)('src/**/*.test.{ts,tsx}', 'src/ui/button.test.tsx'), true);
        assert.equal((0, engine_1.matchGlob)('src/**/*.test.{ts,tsx}', 'src/ui/button.ts'), false);
        assert.equal((0, engine_1.matchGlob)('src/*/auth.ts', 'src/services/auth.ts'), true);
        assert.equal((0, engine_1.matchGlob)('src/*/auth.ts', 'src/a/b/auth.ts'), false);
        assert.equal((0, engine_1.matchGlob)('file?.ts', 'file1.ts'), true);
        assert.equal((0, engine_1.matchGlob)('file?.ts', 'file12.ts'), false);
    });
    (0, node_test_1.it)('respects priority ordering and declaration order on ties', () => {
        const rules = [
            {
                id: 'low-priority',
                priority: 10,
                match: { languages: ['typescript'] },
                model: 'openai/gpt-4o-mini',
                reason: 'Default TS rule',
            },
            {
                id: 'high-priority-errors',
                priority: 50,
                match: { minDiagnostics: 2, taskIntent: 'refactor' },
                model: 'anthropic/claude-3.7-sonnet',
                fallbackModels: ['openai/gpt-4o', 'deepseek/deepseek-chat'],
                reason: 'High diagnostic count on refactor',
            },
            {
                id: 'tied-priority-second',
                priority: 50,
                match: { languages: ['typescript'] },
                model: 'google/gemini-2.5-pro',
                reason: 'Tied priority second rule',
            },
        ];
        const decision = (0, engine_1.evaluateRoutingRules)(baseCtx, rules, 'openai/gpt-4o-mini');
        assert.equal(decision.ruleId, 'high-priority-errors');
        assert.equal(decision.model, 'anthropic/claude-3.7-sonnet');
        assert.deepEqual(decision.fallbackModels, ['openai/gpt-4o', 'deepseek/deepseek-chat']);
        assert.equal(decision.isOverride, false);
    });
    (0, node_test_1.it)('filters accurately by token bounds and task intent array', () => {
        const rules = [
            {
                id: 'small-context',
                priority: 20,
                match: { maxTokens: 500 },
                model: 'openai/gpt-4o-mini',
                reason: 'Small file',
            },
            {
                id: 'large-review',
                priority: 20,
                match: { minTokens: 1000, taskIntent: ['review', 'refactor'] },
                model: 'google/gemini-2.5-pro',
                reason: 'Large context review/refactor',
            },
        ];
        const decision = (0, engine_1.evaluateRoutingRules)(baseCtx, rules, 'fallback/default');
        assert.equal(decision.ruleId, 'large-review');
        assert.equal(decision.model, 'google/gemini-2.5-pro');
    });
    (0, node_test_1.it)('falls back deterministically to default model when no rule matches', () => {
        const rules = [
            {
                id: 'python-only',
                match: { languages: ['python'] },
                model: 'deepseek/deepseek-coder',
                reason: 'Python rule',
            },
        ];
        const decision = (0, engine_1.evaluateRoutingRules)(baseCtx, rules, 'openai/gpt-4o-mini');
        assert.equal(decision.ruleId, 'default');
        assert.equal(decision.model, 'openai/gpt-4o-mini');
        assert.equal(decision.isOverride, false);
    });
    (0, node_test_1.it)('honors manual session override over all rules', () => {
        const rules = [
            {
                id: 'always-match',
                priority: 100,
                match: {},
                model: 'anthropic/claude-3.7-sonnet',
                reason: 'Always matches',
            },
        ];
        const decision = (0, engine_1.evaluateRoutingRules)(baseCtx, rules, 'openai/gpt-4o-mini', 'deepseek/deepseek-r1');
        assert.equal(decision.ruleId, 'manual-override');
        assert.equal(decision.model, 'deepseek/deepseek-r1');
        assert.equal(decision.isOverride, true);
    });
    (0, node_test_1.it)('emits sanitized routing transparency headers', () => {
        const headers = (0, engine_1.buildRoutingHeaders)({
            model: 'openai/gpt-4o-mini',
            fallbackModels: [],
            ruleId: 'ts-fast',
            reason: 'Fast lane\nfor TypeScript',
            isOverride: false,
        });
        assert.equal(headers['X-OpenRouter-Route-Rule-Id'], 'ts-fast');
        assert.equal(headers['X-OpenRouter-Route-Reason'], 'Fast lane for TypeScript');
    });
});
//# sourceMappingURL=routing.test.js.map