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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const catalogClient_1 = require("./catalogClient");
const codeActions_1 = require("./codeActions");
const contextCollector_1 = require("./routing/contextCollector");
const sidebarProvider_1 = require("./sidebarProvider");
const spendStatus_1 = require("./spendStatus");
const ACTIVE_MODEL_KEY = 'openrouterHub.activeModelId';
const DEFAULT_MODEL_ID = 'openai/gpt-4o-mini';
async function activate(context) {
    let models = [];
    let activeModelId = context.globalState.get(ACTIVE_MODEL_KEY, DEFAULT_MODEL_ID);
    let pinnedOverrideModel = null;
    let snoozeNextRequest = false;
    let lastSpendSummary = null;
    const contextCollector = new contextCollector_1.EditorContextCollector();
    context.subscriptions.push({ dispose: () => contextCollector.dispose() });
    // 1. Model Selector Status Bar Item
    const modelStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    modelStatusBar.command = 'openrouterHub.selectModel';
    modelStatusBar.tooltip = 'Click to switch active OpenRouter model (or pin override)';
    const updateModelStatusBar = () => {
        const label = pinnedOverrideModel ? `${pinnedOverrideModel} (pinned)` : activeModelId;
        modelStatusBar.text = `$(sparkle) ${label}`;
    };
    updateModelStatusBar();
    modelStatusBar.show();
    context.subscriptions.push(modelStatusBar);
    // 2. Spend Guard Status Bar Item
    const spendStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 99);
    spendStatusBar.command = 'openrouterHub.openSpendMenu';
    spendStatusBar.tooltip = 'OpenRouter Spend Guard — click for breakdown, override, or snooze';
    const updateSpendStatusBar = () => {
        const cfg = vscode.workspace.getConfiguration('openrouter');
        const configuredBudget = cfg.get('defaultBudgetUsd', 5.0);
        const warningPct = cfg.get('warningThresholdPct', 80);
        const hardPct = cfg.get('hardThresholdPct', 100);
        const spendUsd = lastSpendSummary?.sessionUsd ?? 0;
        const budgetUsd = lastSpendSummary?.budget?.sessionUsd ?? configuredBudget;
        const state = (0, spendStatus_1.computeSpendAlertState)(spendUsd, budgetUsd, warningPct, hardPct);
        spendStatusBar.text = (0, spendStatus_1.formatSpendStatusBarText)(spendUsd, budgetUsd, state, snoozeNextRequest);
        if (state === 'critical') {
            spendStatusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
        }
        else if (state === 'warning') {
            spendStatusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
        }
        else {
            spendStatusBar.backgroundColor = undefined;
        }
    };
    updateSpendStatusBar();
    spendStatusBar.show();
    context.subscriptions.push(spendStatusBar);
    const refreshSpendSummary = async () => {
        const gatewayUrl = vscode.workspace
            .getConfiguration('openrouterHub')
            .get('gatewayUrl', '')
            .trim();
        if (!gatewayUrl) {
            updateSpendStatusBar();
            return;
        }
        try {
            const apiKey = await context.secrets.get('openrouterApiKey');
            const res = await fetch(`${gatewayUrl.replace(/\/$/, '')}/spend/summary`, {
                headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
            });
            if (res.ok) {
                lastSpendSummary = (await res.json());
            }
        }
        catch {
            // Gateway offline; keep last known summary
        }
        updateSpendStatusBar();
    };
    let sidebarProvider;
    const setActiveModel = async (modelId, notify = true) => {
        activeModelId = modelId;
        await context.globalState.update(ACTIVE_MODEL_KEY, modelId);
        updateModelStatusBar();
        sidebarProvider.updateState(models, activeModelId);
        if (notify) {
            vscode.window.showInformationMessage(`OpenRouter Hub: Active model set to ${modelId}`);
        }
    };
    const refreshCatalog = async (force = false) => {
        try {
            const result = await (0, catalogClient_1.loadCatalogForExtension)(context, force);
            models = result.models;
            sidebarProvider.updateState(models, activeModelId);
        }
        catch (err) {
            vscode.window.showErrorMessage(`OpenRouter Hub: Failed to load catalog (${err instanceof Error ? err.message : 'Unknown error'})`);
        }
    };
    const setApiKeyCommand = async () => {
        const key = await vscode.window.showInputBox({
            prompt: 'Enter your OpenRouter API Key (stored securely in OS keychain)',
            placeHolder: 'sk-or-v1-...',
            password: true,
            ignoreFocusOut: true,
        });
        if (key && key.trim()) {
            await context.secrets.store('openrouterApiKey', key.trim());
            vscode.window.showInformationMessage('OpenRouter Hub: API Key saved securely.');
        }
    };
    const pinOverrideCommand = async () => {
        if (models.length === 0)
            await refreshCatalog(false);
        const items = [
            { label: '$(close) Clear session override', description: '__clear__' },
            ...models.map((m) => ({ label: m.name, description: m.id })),
        ];
        const picked = await vscode.window.showQuickPick(items, {
            placeHolder: 'Pin a model override for this session (bypasses routing rules)',
            matchOnDescription: true,
        });
        if (!picked?.description)
            return;
        pinnedOverrideModel = picked.description === '__clear__' ? null : picked.description;
        updateModelStatusBar();
        vscode.window.showInformationMessage(pinnedOverrideModel
            ? `OpenRouter Hub: Pinned ${pinnedOverrideModel} for this session.`
            : 'OpenRouter Hub: Cleared session model override.');
    };
    const openSpendMenuCommand = async () => {
        await refreshSpendSummary();
        const action = await vscode.window.showQuickPick([
            {
                label: '$(graph) View per-model spend breakdown',
                description: lastSpendSummary
                    ? `Session: $${lastSpendSummary.sessionUsd.toFixed(4)}`
                    : 'Connect gatewayUrl for live breakdown',
                id: 'breakdown',
            },
            {
                label: '$(pin) Pin / override model for session',
                description: pinnedOverrideModel ?? 'Using context-aware routing',
                id: 'pin',
            },
            {
                label: '$(debug-step-over) Snooze spend guard for 1 request',
                description: snoozeNextRequest ? 'Already armed for next request' : 'Bypass downgrade once',
                id: 'snooze',
            },
            {
                label: '$(gear) Open budget & routing settings',
                description: 'openrouter.*',
                id: 'settings',
            },
        ], { placeHolder: 'OpenRouter Spend Guard Actions' });
        if (!action)
            return;
        if (action.id === 'pin') {
            await pinOverrideCommand();
        }
        else if (action.id === 'snooze') {
            snoozeNextRequest = true;
            updateSpendStatusBar();
            vscode.window.showInformationMessage('OpenRouter Hub: Spend guard snoozed for the next request.');
        }
        else if (action.id === 'settings') {
            await vscode.commands.executeCommand('workbench.action.openSettings', 'openrouter');
        }
        else if (action.id === 'breakdown') {
            const rows = (0, spendStatus_1.formatPerModelBreakdown)(lastSpendSummary?.byModel ?? {});
            if (rows.length === 0) {
                vscode.window.showInformationMessage('OpenRouter Hub: No per-model spend recorded yet.');
                return;
            }
            await vscode.window.showQuickPick(rows.map((r) => ({
                label: r.model,
                description: `$${r.costUsd.toFixed(6)} (${r.sharePct}%)`,
            })), { placeHolder: 'Per-model spend breakdown (last 30 days)' });
        }
    };
    // 3. Sidebar WebviewViewProvider
    sidebarProvider = new sidebarProvider_1.CatalogSidebarProvider(context.extensionUri, (id) => setActiveModel(id, true), () => refreshCatalog(true), setApiKeyCommand);
    context.subscriptions.push(vscode.window.registerWebviewViewProvider(sidebarProvider_1.CatalogSidebarProvider.viewType, sidebarProvider));
    // 4. URI Handler: vscode://openrouter-hub.openrouter-hub/select?model=<id>
    context.subscriptions.push(vscode.window.registerUriHandler({
        async handleUri(uri) {
            if (uri.path === '/select') {
                const params = new URLSearchParams(uri.query);
                const modelId = params.get('model');
                if (modelId) {
                    await setActiveModel(modelId, true);
                    await vscode.commands.executeCommand('workbench.view.extension.openrouterHub');
                }
            }
        },
    }));
    const actionDeps = {
        contextCollector,
        getDefaultModel: () => activeModelId,
        getPinnedOverride: () => pinnedOverrideModel,
        consumeSnoozeFlag: () => {
            const val = snoozeNextRequest;
            if (snoozeNextRequest) {
                snoozeNextRequest = false;
                updateSpendStatusBar();
            }
            return val;
        },
        onSpendRefresh: refreshSpendSummary,
    };
    // 5. Commands
    context.subscriptions.push(vscode.commands.registerCommand('openrouterHub.setApiKey', setApiKeyCommand), vscode.commands.registerCommand('openrouterHub.refreshCatalog', () => refreshCatalog(true)), vscode.commands.registerCommand('openrouterHub.pinModelOverride', pinOverrideCommand), vscode.commands.registerCommand('openrouterHub.openSpendMenu', openSpendMenuCommand), vscode.commands.registerCommand('openrouterHub.selectModel', async () => {
        if (models.length === 0)
            await refreshCatalog(false);
        const items = models.map((m) => ({
            label: m.name,
            description: m.id,
            detail: m.pricing.isFree
                ? `FREE • ${m.contextLength.toLocaleString()} ctx`
                : `$${m.pricing.promptPerMillion}/M in • ${m.contextLength.toLocaleString()} ctx`,
        }));
        const picked = await vscode.window.showQuickPick(items, {
            placeHolder: `Current: ${activeModelId} — Search and pick a model`,
            matchOnDescription: true,
        });
        if (picked?.description) {
            await setActiveModel(picked.description, true);
        }
    }), vscode.commands.registerCommand('openrouterHub.explainCode', () => (0, codeActions_1.runCodeAction)('explain', context, actionDeps)), vscode.commands.registerCommand('openrouterHub.refactorCode', () => (0, codeActions_1.runCodeAction)('refactor', context, actionDeps)), vscode.commands.registerCommand('openrouterHub.generateTests', () => (0, codeActions_1.runCodeAction)('tests', context, actionDeps)));
    // Debounced context pre-warming on editor switch
    context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor((editor) => {
        contextCollector.scheduleRefresh(() => {
            void contextCollector.collect(editor, 'chat', false);
        });
    }));
    void refreshCatalog(false);
    void refreshSpendSummary();
}
function deactivate() {
    // No-op
}
//# sourceMappingURL=extension.js.map