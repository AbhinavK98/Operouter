import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildRoutingHeaders,
  estimateTokens,
  evaluateRoutingRules,
  matchGlob,
} from '../routing/engine';
import type { EditorContextSnapshot, RoutingRule } from '../routing/types';

const baseCtx: EditorContextSnapshot = {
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

describe('routing engine', () => {
  it('estimates tokens deterministically from text length', () => {
    assert.equal(estimateTokens(''), 0);
    assert.equal(estimateTokens('a'), 1);
    assert.equal(estimateTokens('abcd'), 1);
    assert.equal(estimateTokens('abcdefgh'), 2);
    assert.equal(estimateTokens('x'.repeat(400)), 100);
  });

  it('matches globs safely including **, *, ?, and braces', () => {
    assert.equal(matchGlob('**/*.ts', 'src/services/auth.ts'), true);
    assert.equal(matchGlob('**/*.ts', 'auth.ts'), true);
    assert.equal(matchGlob('src/**/*.test.{ts,tsx}', 'src/ui/button.test.tsx'), true);
    assert.equal(matchGlob('src/**/*.test.{ts,tsx}', 'src/ui/button.ts'), false);
    assert.equal(matchGlob('src/*/auth.ts', 'src/services/auth.ts'), true);
    assert.equal(matchGlob('src/*/auth.ts', 'src/a/b/auth.ts'), false);
    assert.equal(matchGlob('file?.ts', 'file1.ts'), true);
    assert.equal(matchGlob('file?.ts', 'file12.ts'), false);
  });

  it('respects priority ordering and declaration order on ties', () => {
    const rules: RoutingRule[] = [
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

    const decision = evaluateRoutingRules(baseCtx, rules, 'openai/gpt-4o-mini');
    assert.equal(decision.ruleId, 'high-priority-errors');
    assert.equal(decision.model, 'anthropic/claude-3.7-sonnet');
    assert.deepEqual(decision.fallbackModels, ['openai/gpt-4o', 'deepseek/deepseek-chat']);
    assert.equal(decision.isOverride, false);
  });

  it('filters accurately by token bounds and task intent array', () => {
    const rules: RoutingRule[] = [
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

    const decision = evaluateRoutingRules(baseCtx, rules, 'fallback/default');
    assert.equal(decision.ruleId, 'large-review');
    assert.equal(decision.model, 'google/gemini-2.5-pro');
  });

  it('falls back deterministically to default model when no rule matches', () => {
    const rules: RoutingRule[] = [
      {
        id: 'python-only',
        match: { languages: ['python'] },
        model: 'deepseek/deepseek-coder',
        reason: 'Python rule',
      },
    ];

    const decision = evaluateRoutingRules(baseCtx, rules, 'openai/gpt-4o-mini');
    assert.equal(decision.ruleId, 'default');
    assert.equal(decision.model, 'openai/gpt-4o-mini');
    assert.equal(decision.isOverride, false);
  });

  it('honors manual session override over all rules', () => {
    const rules: RoutingRule[] = [
      {
        id: 'always-match',
        priority: 100,
        match: {},
        model: 'anthropic/claude-3.7-sonnet',
        reason: 'Always matches',
      },
    ];

    const decision = evaluateRoutingRules(
      baseCtx,
      rules,
      'openai/gpt-4o-mini',
      'deepseek/deepseek-r1',
    );
    assert.equal(decision.ruleId, 'manual-override');
    assert.equal(decision.model, 'deepseek/deepseek-r1');
    assert.equal(decision.isOverride, true);
  });

  it('emits sanitized routing transparency headers', () => {
    const headers = buildRoutingHeaders({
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

