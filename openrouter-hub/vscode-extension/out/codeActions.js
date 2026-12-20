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
exports.runCodeAction = runCodeAction;
const vscode = __importStar(require("vscode"));
const contextCollector_1 = require("./routing/contextCollector");
const engine_1 = require("./routing/engine");
const ACTION_PROMPTS = {
    explain: {
        title: 'Explain Selected Code',
        intent: 'explain',
        instruction: 'Explain clearly what the following code does, its time/space complexity if relevant, edge cases, and any potential bugs.',
    },
    refactor: {
        title: 'Refactor Selected Code',
        intent: 'refactor',
        instruction: 'Refactor the following code to improve readability, maintainability, type safety, and performance. Provide the refactored code and briefly summarize the improvements.',
    },
    tests: {
        title: 'Generate Unit Tests',
        intent: 'tests',
        instruction: 'Write comprehensive unit tests for the following code using an idiomatic testing framework for its language. Cover happy paths, edge cases, and error conditions.',
    },
};
async function runCodeAction(kind, context, deps) {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showWarningMessage('OpenRouter Hub: Open a file and select some code first.');
        return;
    }
    const selection = editor.selection;
    const selectedText = editor.document.getText(selection);
    if (!selectedText.trim()) {
        vscode.window.showWarningMessage('OpenRouter Hub: Please select a block of code first.');
        return;
    }
    let apiKey = await context.secrets.get('openrouterApiKey');
    if (!apiKey) {
        const choice = await vscode.window.showWarningMessage('OpenRouter API Key is not set yet.', 'Set API Key');
        if (choice === 'Set API Key') {
            await vscode.commands.executeCommand('openrouterHub.setApiKey');
            apiKey = await context.secrets.get('openrouterApiKey');
        }
        if (!apiKey)
            return;
    }
    const meta = ACTION_PROMPTS[kind];
    const [ctxSnapshot, repoConfig] = await Promise.all([
        deps.contextCollector.collect(editor, meta.intent),
        (0, contextCollector_1.loadRepoRoutingConfig)(),
    ]);
    const rules = (0, contextCollector_1.getMergedRoutingRules)(repoConfig);
    const defaultModel = repoConfig.defaultModel ?? deps.getDefaultModel();
    const decision = (0, engine_1.evaluateRoutingRules)(ctxSnapshot, rules, defaultModel, deps.getPinnedOverride());
    const routingHeaders = (0, engine_1.buildRoutingHeaders)(decision);
    const snoozed = deps.consumeSnoozeFlag();
    const gatewayBase = vscode.workspace
        .getConfiguration('openrouterHub')
        .get('gatewayUrl', '')
        .trim();
    const endpointUrl = gatewayBase
        ? `${gatewayBase.replace(/\/$/, '')}/chat/completions`
        : 'https://openrouter.ai/api/v1/chat/completions';
    const languageId = editor.document.languageId;
    const panel = vscode.window.createWebviewPanel(`openrouterHub.${kind}`, `${meta.title} (${decision.model})`, vscode.ViewColumn.Beside, { enableScripts: true });
    panel.webview.html = getStreamingHtml(meta.title, decision.model, languageId, `${decision.ruleId}: ${decision.reason}`);
    const controller = new AbortController();
    panel.onDidDispose(() => controller.abort());
    try {
        const response = await fetch(endpointUrl, {
            method: 'POST',
            signal: controller.signal,
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'X-Title': 'OpenRouter Hub VS Code Extension',
                ...routingHeaders,
                ...(snoozed ? { 'X-OpenRouter-No-Downgrade': 'true' } : {}),
            },
            body: JSON.stringify({
                model: decision.model,
                stream: true,
                messages: [
                    {
                        role: 'system',
                        content: 'You are an expert software engineer assisting inside VS Code. Format code blocks with proper language tags.',
                    },
                    {
                        role: 'user',
                        content: `${meta.instruction}\n\nLanguage: ${languageId}\n\`\`\`${languageId}\n${selectedText}\n\`\`\``,
                    },
                ],
            }),
        });
        const downgraded = response.headers.get('x-openrouter-downgraded') === 'true';
        if (downgraded) {
            const original = response.headers.get('x-openrouter-original-model') ?? decision.model;
            const effective = response.headers.get('x-openrouter-effective-model') ?? decision.model;
            const reason = response.headers.get('x-openrouter-downgrade-reason') ?? 'budget-guard';
            vscode.window.showInformationMessage(`OpenRouter Hub: Downgraded ${original} → ${effective} (${reason}).`);
        }
        if (!response.ok) {
            const text = await response.text();
            panel.webview.postMessage({
                type: 'error',
                text: `OpenRouter API error (${response.status}): ${text}`,
            });
            return;
        }
        const reader = response.body?.getReader();
        if (!reader) {
            panel.webview.postMessage({ type: 'error', text: 'Streaming response body unavailable.' });
            return;
        }
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
            const { value, done } = await reader.read();
            if (done)
                break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith('data:'))
                    continue;
                const payload = trimmed.slice(5).trim();
                if (payload === '[DONE]') {
                    panel.webview.postMessage({ type: 'done' });
                    continue;
                }
                try {
                    const parsed = JSON.parse(payload);
                    const delta = parsed.choices?.[0]?.delta?.content;
                    if (delta) {
                        panel.webview.postMessage({ type: 'chunk', text: delta });
                    }
                }
                catch {
                    // Ignore partial SSE chunk
                }
            }
        }
        panel.webview.postMessage({ type: 'done' });
        if (deps.onSpendRefresh) {
            await deps.onSpendRefresh();
        }
    }
    catch (err) {
        if (err.name !== 'AbortError') {
            panel.webview.postMessage({
                type: 'error',
                text: err instanceof Error ? err.message : 'Request failed.',
            });
        }
    }
}
function getStreamingHtml(title, modelId, languageId, routeInfo) {
    const escapedTitle = title.replace(/</g, '&lt;');
    const escapedModel = modelId.replace(/</g, '&lt;');
    const escapedLang = languageId.replace(/</g, '&lt;');
    const escapedRoute = routeInfo.replace(/</g, '&lt;');
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body {
      font-family: var(--vscode-font-family);
      color: var(--vscode-editor-foreground);
      background: var(--vscode-editor-background);
      padding: 20px;
      line-height: 1.6;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid var(--vscode-panel-border);
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .badge {
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      padding: 3px 8px;
      border-radius: 6px;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
    }
    .route {
      font-size: 11px;
      opacity: 0.75;
      margin-top: 6px;
    }
    .status {
      font-size: 12px;
      opacity: 0.75;
    }
    pre#output {
      white-space: pre-wrap;
      word-break: break-word;
      font-family: var(--vscode-editor-font-family);
      font-size: 13px;
      background: var(--vscode-textCodeBlock-background);
      padding: 16px;
      border-radius: 8px;
      border: 1px solid var(--vscode-panel-border);
    }
    .error {
      color: var(--vscode-errorForeground);
      margin-top: 12px;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h2 style="margin:0 0 4px 0;">${escapedTitle}</h2>
      <span class="badge">${escapedModel}</span>
      <span class="badge" style="margin-left:6px;">${escapedLang}</span>
      <div class="route">Route: ${escapedRoute}</div>
    </div>
    <span id="status" class="status">Streaming...</span>
  </div>
  <pre id="output"></pre>
  <div id="err" class="error"></div>
  <script>
    const output = document.getElementById('output');
    const status = document.getElementById('status');
    const errEl = document.getElementById('err');
    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (msg.type === 'chunk') {
        output.textContent += msg.text;
      } else if (msg.type === 'done') {
        status.textContent = 'Completed';
      } else if (msg.type === 'error') {
        status.textContent = 'Error';
        errEl.textContent = msg.text;
      }
    });
  </script>
</body>
</html>`;
}
//# sourceMappingURL=codeActions.js.map