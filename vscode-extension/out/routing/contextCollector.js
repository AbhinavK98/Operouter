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
exports.EditorContextCollector = void 0;
exports.loadRepoRoutingConfig = loadRepoRoutingConfig;
exports.getMergedRoutingRules = getMergedRoutingRules;
const node_child_process_1 = require("node:child_process");
const promises_1 = require("node:fs/promises");
const path = __importStar(require("node:path"));
const node_util_1 = require("node:util");
const vscode = __importStar(require("vscode"));
const engine_1 = require("./engine");
const execFileAsync = (0, node_util_1.promisify)(node_child_process_1.execFile);
const CONTEXT_CACHE_TTL_MS = 2_000;
const GIT_CACHE_TTL_MS = 10_000;
const GIT_TIMEOUT_MS = 1_200;
/**
 * Collects live VS Code editor and optional Git workspace context with
 * debouncing and per-file/revision caching to keep request latency minimal.
 */
class EditorContextCollector {
    cache = new Map();
    gitCache = null;
    debounceTimer = null;
    scheduleRefresh(callback, delayMs = 200) {
        if (this.debounceTimer)
            clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
            this.debounceTimer = null;
            callback();
        }, delayMs);
    }
    dispose() {
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = null;
        }
        this.cache.clear();
    }
    async collect(editor, taskIntent, includeGit = true) {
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
        if (cached &&
            cached.revision === doc.version &&
            cached.selectionHash === selectionHash &&
            Date.now() - cached.collectedAt < CONTEXT_CACHE_TTL_MS) {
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
            if (d.severity === vscode.DiagnosticSeverity.Error)
                diagnosticErrors += 1;
            else if (d.severity === vscode.DiagnosticSeverity.Warning)
                diagnosticWarnings += 1;
        }
        const sourceText = selectionText.length > 0 ? selectionText : doc.getText();
        const git = includeGit && workspaceFolder
            ? await this.collectGitContext(workspaceFolder.uri.fsPath)
            : undefined;
        const snapshot = {
            languageId: doc.languageId,
            relativePath,
            selectionLength: selectionText.length,
            estimatedTokens: (0, engine_1.estimateTokens)(sourceText),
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
    async collectGitContext(rootPath) {
        if (this.gitCache &&
            this.gitCache.root === rootPath &&
            Date.now() - this.gitCache.fetchedAt < GIT_CACHE_TTL_MS) {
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
            if (insMatch)
                diffLines += Number.parseInt(insMatch[1], 10);
            if (delMatch)
                diffLines += Number.parseInt(delMatch[1], 10);
            const value = { dirtyFileCount, stagedFileCount, diffLines };
            this.gitCache = { root: rootPath, value, fetchedAt: Date.now() };
            return value;
        }
        catch {
            return undefined;
        }
    }
}
exports.EditorContextCollector = EditorContextCollector;
/**
 * Loads optional repo-level `.openrouter.json` config from the first workspace folder.
 */
async function loadRepoRoutingConfig() {
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder)
        return {};
    const configPath = path.join(folder.uri.fsPath, '.openrouter.json');
    try {
        const raw = await (0, promises_1.readFile)(configPath, 'utf8');
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
    }
    catch {
        return {};
    }
}
/**
 * Merges repo-level `.openrouter.json` rules ahead of user VS Code settings rules.
 */
function getMergedRoutingRules(repoConfig) {
    const userRules = vscode.workspace
        .getConfiguration('openrouter')
        .get('routingRules', []);
    const repoRules = Array.isArray(repoConfig.routingRules) ? repoConfig.routingRules : [];
    return [...repoRules, ...(Array.isArray(userRules) ? userRules : [])];
}
//# sourceMappingURL=contextCollector.js.map