"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CatalogSidebarProvider = void 0;
class CatalogSidebarProvider {
    extensionUri;
    onSelectModel;
    onRefreshCatalog;
    onSetApiKey;
    static viewType = 'openrouterHub.catalogView';
    view;
    models = [];
    activeModelId = '';
    constructor(extensionUri, onSelectModel, onRefreshCatalog, onSetApiKey) {
        this.extensionUri = extensionUri;
        this.onSelectModel = onSelectModel;
        this.onRefreshCatalog = onRefreshCatalog;
        this.onSetApiKey = onSetApiKey;
    }
    resolveWebviewView(webviewView) {
        this.view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this.extensionUri],
        };
        webviewView.webview.html = this.getHtml(webviewView.webview);
        webviewView.webview.onDidReceiveMessage(async (msg) => {
            if (msg.type === 'selectModel' && msg.modelId) {
                await this.onSelectModel(msg.modelId);
            }
            else if (msg.type === 'refresh') {
                await this.onRefreshCatalog();
            }
            else if (msg.type === 'setApiKey') {
                await this.onSetApiKey();
            }
            else if (msg.type === 'ready') {
                this.postState();
            }
        });
        this.postState();
    }
    updateState(models, activeModelId) {
        this.models = models;
        this.activeModelId = activeModelId;
        this.postState();
    }
    postState() {
        if (!this.view)
            return;
        void this.view.webview.postMessage({
            type: 'state',
            models: this.models,
            activeModelId: this.activeModelId,
        });
    }
    getHtml(webview) {
        const nonce = getNonce();
        return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body {
      font-family: var(--vscode-font-family);
      color: var(--vscode-foreground);
      padding: 10px;
      margin: 0;
      font-size: 12px;
    }
    .toolbar {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 10px;
      position: sticky;
      top: 0;
      background: var(--vscode-sideBar-background);
      padding-bottom: 8px;
      border-bottom: 1px solid var(--vscode-panel-border);
      z-index: 10;
    }
    .row {
      display: flex;
      gap: 6px;
      align-items: center;
    }
    input[type="text"], select {
      width: 100%;
      box-sizing: border-box;
      padding: 5px 8px;
      border-radius: 4px;
      border: 1px solid var(--vscode-input-border);
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      font-size: 12px;
    }
    button {
      cursor: pointer;
      border: none;
      border-radius: 4px;
      padding: 5px 8px;
      font-size: 11px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    button.secondary {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }
    .active-banner {
      padding: 6px 8px;
      border-radius: 4px;
      background: var(--vscode-editor-inactiveSelectionBackground);
      font-size: 11px;
      word-break: break-all;
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .card {
      border: 1px solid var(--vscode-panel-border);
      border-radius: 6px;
      padding: 8px;
      background: var(--vscode-editor-background);
    }
    .card.active {
      border-color: var(--vscode-focusBorder);
    }
    .card-title {
      font-weight: 600;
      font-size: 12px;
      margin-bottom: 2px;
    }
    .card-id {
      font-family: var(--vscode-editor-font-family);
      font-size: 10px;
      opacity: 0.75;
      margin-bottom: 6px;
      word-break: break-all;
    }
    .badges {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 8px;
    }
    .badge {
      font-size: 10px;
      padding: 2px 5px;
      border-radius: 3px;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
    }
    .badge.free {
      background: #16a34a;
      color: #ffffff;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="row">
      <button id="btn-key" class="secondary" style="flex:1;">Set API Key</button>
      <button id="btn-refresh" class="secondary">Refresh</button>
    </div>
    <div class="active-banner">
      <strong>Active:</strong> <span id="active-label">None</span>
    </div>
    <input id="search" type="text" placeholder="Search models..." />
    <div class="row">
      <label style="display:flex;align-items:center;gap:4px;white-space:nowrap;">
        <input id="free-only" type="checkbox" /> Free
      </label>
      <select id="modality">
        <option value="all">All Modalities</option>
        <option value="text">Text</option>
        <option value="image">Image</option>
        <option value="audio">Audio</option>
        <option value="video">Video</option>
      </select>
      <select id="sort">
        <option value="newest">Newest</option>
        <option value="price-asc">Price ↑</option>
        <option value="context-desc">Context ↓</option>
      </select>
    </div>
  </div>
  <div id="count" style="font-size:11px;opacity:0.75;margin-bottom:8px;">Loading models...</div>
  <div id="list" class="list"></div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    let allModels = [];
    let activeModelId = '';

    const searchEl = document.getElementById('search');
    const freeEl = document.getElementById('free-only');
    const modEl = document.getElementById('modality');
    const sortEl = document.getElementById('sort');
    const listEl = document.getElementById('list');
    const countEl = document.getElementById('count');
    const activeLabel = document.getElementById('active-label');

    document.getElementById('btn-refresh').addEventListener('click', () => {
      vscode.postMessage({ type: 'refresh' });
    });
    document.getElementById('btn-key').addEventListener('click', () => {
      vscode.postMessage({ type: 'setApiKey' });
    });

    function fmtCtx(n) {
      if (!n) return 'N/A';
      if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
      if (n >= 1000) return Math.round(n / 1000) + 'K';
      return String(n);
    }

    function fmtPrice(p) {
      if (p <= 0) return 'FREE';
      if (p < 0.01) return '$' + p.toFixed(4) + '/M';
      return '$' + p.toFixed(2) + '/M';
    }

    function render() {
      activeLabel.textContent = activeModelId || 'None';
      const q = searchEl.value.trim().toLowerCase();
      const freeOnly = freeEl.checked;
      const mod = modEl.value;
      const sort = sortEl.value;

      let filtered = allModels.filter((m) => {
        if (freeOnly && !m.pricing.isFree) return false;
        if (mod !== 'all' && !m.architecture.inputModalities.includes(mod) && !m.architecture.outputModalities.includes(mod)) return false;
        if (q && !(m.name + ' ' + m.id + ' ' + m.provider).toLowerCase().includes(q)) return false;
        return true;
      });

      filtered.sort((a, b) => {
        if (sort === 'price-asc') return a.pricing.promptPerMillion - b.pricing.promptPerMillion;
        if (sort === 'context-desc') return b.contextLength - a.contextLength;
        return b.created - a.created;
      });

      countEl.textContent = 'Showing ' + filtered.length + ' of ' + allModels.length + ' models';
      const slice = filtered.slice(0, 120);
      listEl.innerHTML = '';

      for (const m of slice) {
        const card = document.createElement('div');
        card.className = 'card' + (m.id === activeModelId ? ' active' : '');

        const title = document.createElement('div');
        title.className = 'card-title';
        title.textContent = m.name;

        const idDiv = document.createElement('div');
        idDiv.className = 'card-id';
        idDiv.textContent = m.id;

        const badges = document.createElement('div');
        badges.className = 'badges';

        const priceBadge = document.createElement('span');
        priceBadge.className = 'badge' + (m.pricing.isFree ? ' free' : '');
        priceBadge.textContent = m.pricing.isFree ? 'FREE' : fmtPrice(m.pricing.promptPerMillion);
        badges.appendChild(priceBadge);

        const ctxBadge = document.createElement('span');
        ctxBadge.className = 'badge';
        ctxBadge.textContent = fmtCtx(m.contextLength) + ' ctx';
        badges.appendChild(ctxBadge);

        const btn = document.createElement('button');
        btn.textContent = m.id === activeModelId ? 'Active Model ✓' : 'Set Active Model';
        btn.disabled = m.id === activeModelId;
        btn.addEventListener('click', () => {
          vscode.postMessage({ type: 'selectModel', modelId: m.id });
        });

        card.appendChild(title);
        card.appendChild(idDiv);
        card.appendChild(badges);
        card.appendChild(btn);
        listEl.appendChild(card);
      }
    }

    searchEl.addEventListener('input', render);
    freeEl.addEventListener('change', render);
    modEl.addEventListener('change', render);
    sortEl.addEventListener('change', render);

    window.addEventListener('message', (event) => {
      if (event.data.type === 'state') {
        allModels = event.data.models || [];
        activeModelId = event.data.activeModelId || '';
        render();
      }
    });

    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
    }
}
exports.CatalogSidebarProvider = CatalogSidebarProvider;
function getNonce() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let text = '';
    for (let i = 0; i < 32; i++) {
        text += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return text;
}
//# sourceMappingURL=sidebarProvider.js.map