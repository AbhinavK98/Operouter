import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { promisify } from 'node:util';
import * as vscode from 'vscode';
import { estimateTokens } from './engine';
import type {
  EditorContextSnapshot,
  GitContextSnapshot,
  RepoRoutingConfig,
  RoutingRule,
  TaskIntent,
} from './types';

const execFileAsync = promisify(execFile);

interface CacheEntry {
  revision: number;
  selectionHash: string;
  snapshot: EditorContextSnapshot;
  collectedAt: number;
}

const CONTEXT_CACHE_TTL_MS = 2_000;
const GIT_CACHE_TTL_MS = 10_000;
const GIT_TIMEOUT_MS = 1_200;

/**
 * Collects live VS Code editor and optional Git workspace context with
 * debouncing and per-file/revision caching to keep request latency minimal.
 */
export class EditorContextCollector {
  private readonly cache = new Map<string, CacheEntry>();
  private gitCache: { root: string; value: GitContextSnapshot; fetchedAt: number } | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  public scheduleRefresh(callback: () => void, delayMs = 200): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      callback();
    }, delayMs);
  }

  public dispose(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.cache.clear();
  }

  public async collect(
    editor: vscode.TextEditor | undefined,
    taskIntent: TaskIntent,
    includeGit = true,
  ): Promise<EditorContextSnapshot> {
    if (!editor) {
      return {
        languageId: 'plaintext',
        relativePath: '',
        selectionLength: 0,
        estimatedTokens: 0,
        diagnosticErrors: 0,
        diagnosticWarnings: 0,
        taskIntent,
      };
    }

    const doc = editor.document;
    const uriKey = doc.uri.toString();
    const selectionText = editor.selection.isEmpty ? '' : doc.getText(editor.selection);
    const selectionHash = `${taskIntent}:${editor.selection.start.line}:${editor.selection.start.character}:${selectionText.length}`;

    const cached = this.cache.get(uriKey);
    if (
      cached &&
      cached.revision === doc.version &&
      cached.selectionHash === selectionHash &&
      Date.now() - cached.collectedAt < CONTEXT_CACHE_TTL_MS
    ) {
      return cached.snapshot;
    }

    const workspaceFolder = vscode.workspace.getWorkspaceFolder(doc.uri);
    const relativePath = workspaceFolder
      ? path.relative(workspaceFolder.uri.fsPath, doc.uri.fsPath).replace(/\\/g, '/')
      : path.basename(doc.uri.fsPath);

    const diagnostics = vscode.languages.getDiagnostics(doc.uri);
    let diagnosticErrors = 0;
    let diagnosticWarnings = 0;
    for (const d of diagnostics) {
      if (d.severity === vscode.DiagnosticSeverity.Error) diagnosticErrors += 1;
      else if (d.severity === vscode.DiagnosticSeverity.Warning) diagnosticWarnings += 1;
    }

    const sourceText = selectionText.length > 0 ? selectionText : doc.getText();
    const git =
      includeGit && workspaceFolder
        ? await this.collectGitContext(workspaceFolder.uri.fsPath)
        : undefined;

    const snapshot: EditorContextSnapshot = {
      languageId: doc.languageId,
      relativePath,
      selectionLength: selectionText.length,
      estimatedTokens: estimateTokens(sourceText),
      diagnosticErrors,
      diagnosticWarnings,
      taskIntent,
      revision: doc.version,
      git,
    };

    this.cache.set(uriKey, {
      revision: doc.version,
      selectionHash,
      snapshot,
      collectedAt: Date.now(),
    });

    return snapshot;
  }

  private async collectGitContext(rootPath: string): Promise<GitContextSnapshot | undefined> {
    if (
      this.gitCache &&
      this.gitCache.root === rootPath &&
      Date.now() - this.gitCache.fetchedAt < GIT_CACHE_TTL_MS
    ) {
      return this.gitCache.value;
    }

    try {
      const [{ stdout: statusOut }, { stdout: diffOut }] = await Promise.all([
        execFileAsync('git', ['status', '--porcelain'], {
          cwd: rootPath,
          timeout: GIT_TIMEOUT_MS,
        }),
        execFileAsync('git', ['diff', '--shortstat'], {
          cwd: rootPath,
          timeout: GIT_TIMEOUT_MS,
        }),
      ]);

      const lines = statusOut
        .split('\n')
        .map((l) => l.trimEnd())
        .filter((l) => l.length > 0);

      const stagedFileCount = lines.filter((l) => l[0] !== ' ' && l[0] !== '?').length;
      const dirtyFileCount = lines.length;

      let diffLines = 0;
      const insMatch = /(\d+)\s+insertion/.exec(diffOut);
      const delMatch = /(\d+)\s+deletion/.exec(diffOut);
      if (insMatch) diffLines += Number.parseInt(insMatch[1], 10);
      if (delMatch) diffLines += Number.parseInt(delMatch[1], 10);

      const value: GitContextSnapshot = { dirtyFileCount, stagedFileCount, diffLines };
      this.gitCache = { root: rootPath, value, fetchedAt: Date.now() };
      return value;
    } catch {
      return undefined;
    }
  }
}

/**
 * Loads optional repo-level `.openrouter.json` config from the first workspace folder.
 */
export async function loadRepoRoutingConfig(): Promise<RepoRoutingConfig> {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return {};

  const configPath = path.join(folder.uri.fsPath, '.openrouter.json');
  try {
    const raw = await readFile(configPath, 'utf8');
    const parsed = JSON.parse(raw) as RepoRoutingConfig;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Merges repo-level `.openrouter.json` rules ahead of user VS Code settings rules.
 */
export function getMergedRoutingRules(repoConfig: RepoRoutingConfig): RoutingRule[] {
  const userRules = vscode.workspace
    .getConfiguration('openrouter')
    .get<RoutingRule[]>('routingRules', []);

  const repoRules = Array.isArray(repoConfig.routingRules) ? repoConfig.routingRules : [];
  return [...repoRules, ...(Array.isArray(userRules) ? userRules : [])];
}

