export type TaskIntent = 'autocomplete' | 'chat' | 'refactor' | 'review' | 'explain' | 'tests';

export interface GitContextSnapshot {
  dirtyFileCount: number;
  stagedFileCount: number;
  diffLines: number;
}

export interface EditorContextSnapshot {
  languageId: string;
  relativePath: string;
  selectionLength: number;
  estimatedTokens: number;
  diagnosticErrors: number;
  diagnosticWarnings: number;
  taskIntent: TaskIntent;
  revision?: number;
  git?: GitContextSnapshot;
}

export interface RoutingMatcher {
  globs?: string[];
  languages?: string[];
  minTokens?: number;
  maxTokens?: number;
  minDiagnostics?: number;
  taskIntent?: TaskIntent | TaskIntent[];
  minDirtyFiles?: number;
}

export interface RoutingRule {
  id: string;
  priority?: number;
  match: RoutingMatcher;
  model: string;
  fallbackModels?: string[];
  reason: string;
}

export interface RepoRoutingConfig {
  defaultModel?: string;
  routingRules?: RoutingRule[];
  downgradeChain?: string[];
  budget?: {
    dailyUsd?: number;
    monthlyUsd?: number;
    sessionUsd?: number;
    warningPct?: number;
    hardPct?: number;
  };
}

export interface RoutingDecision {
  model: string;
  fallbackModels: string[];
  ruleId: string;
  reason: string;
  isOverride: boolean;
}

