# OpenRouter Hub — 100% Free & Open-Source Stack

An end-to-end AI model catalog, comparison hub, BYOK playground, and native VS Code companion extension powered by a **strictly zero-cost** architecture.

## Architecture Overview

```
openrouter-hub/
├── .github/workflows/sync-openrouter.yml   # 12-hour cron sync via GitHub Actions
├── sync-worker/                            # Node.js + firebase-admin sync script + firestore.rules
├── web/                                    # Vite + React 18 + TypeScript + Tailwind + Framer Motion
└── vscode-extension/                       # TypeScript VS Code Extension (Sidebar + URI Handler + Code Actions)
```

### Zero-Cost Stack
- **Database:** Firebase Firestore (Spark Free Plan — 50K reads/day, 20K writes/day, 1 GB storage). Catalog data is chunked into `catalog_chunks/chunk_{n}` so loading 300+ models takes **~2–5 Firestore reads** per visitor.
- **Sync Automation:** GitHub Actions (`0 */12 * * *`) fetching OpenRouter's unauthenticated public API (`https://openrouter.ai/api/v1/models?output_modalities=all`).
- **Frontend Hosting:** Free tier on Vercel, Netlify, or Firebase Hosting.
- **VS Code Extension:** Reads directly from Firestore REST API (or OpenRouter public API fallback) and stores your API key in VS Code's OS-encrypted `SecretStorage`.

---

## 1. Create a Free Firebase Spark Project

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a new project (stay on the **Spark Free Plan**).
2. Enable **Cloud Firestore** in **Production mode**.
3. Deploy the read-only security rules from `sync-worker/firestore.rules`:
   - Public read-only access for `catalog_chunks`, `models`, and `meta`.
   - All client writes denied.
4. Generate a **Service Account Key**:
   - **Project Settings → Service Accounts → Generate new private key**.
   - Keep this JSON file safe for GitHub Actions.
5. Register a **Web App** in **Project Settings → General → Your apps** and copy the public `firebaseConfig` keys (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).

---

## 2. Set Up GitHub Actions 12-Hour Sync

1. Push `openrouter-hub/` to a GitHub repository.
2. In your GitHub repo, go to **Settings → Secrets and variables → Actions**.
3. Add a repository secret named **`FIREBASE_SERVICE_ACCOUNT`** and paste the entire contents of your Firebase Service Account JSON key.
4. Go to **Actions → Sync OpenRouter Catalog to Firestore → Run workflow** to trigger your first sync immediately. From then on, it runs automatically every 12 hours (`0 */12 * * *`).

### Running the Sync Worker Locally
```bash
cd sync-worker
npm install
npm run build

# Dry-run without Firebase credentials (fetches & chunks OpenRouter catalog):
node dist/sync.js --dry-run

# Live sync to Firestore:
GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccount.json npm start
```

---

## 3. Run & Deploy the Web Application (`/web`)

### Local Development
```bash
cd web
npm install
cp .env.example .env
# Fill in your VITE_FIREBASE_* values in .env (optional: app falls back to OpenRouter live API if blank)
npm run dev
```

### Deploy Free to Vercel or Firebase Hosting
- **Vercel:** Connect your GitHub repo, set **Root Directory** to `web`, **Build Command** to `npm run build`, **Output Directory** to `dist`, and add your `VITE_FIREBASE_*` environment variables.
- **Firebase Hosting:**
  ```bash
  cd web && npm run build
  firebase init hosting   # set public directory to "dist", configure as SPA (rewrite all to /index.html)
  firebase deploy --only hosting
  ```

---

## 4. Package & Install the VS Code Extension (`/vscode-extension`)

```bash
cd vscode-extension
npm install
npm run compile
npm run package
```

This generates `openrouter-hub-1.0.0.vsix`. Install it locally in VS Code:
```bash
code --install-extension openrouter-hub-1.0.0.vsix
```

### Using the VS Code Extension
1. **Set your API Key:** Run `OpenRouter Hub: Set API Key` from the Command Palette (`Cmd/Ctrl+Shift+P`). Stored in OS keychain via `SecretStorage`.
2. **Optional Firestore Sync Source:** Set `openrouterHub.firebaseProjectId` in VS Code Settings to read from your Firestore `catalog_chunks` via REST API.
3. **Website → VS Code Handoff:** Click **"Open in VS Code"** on any model card on the web app (`vscode://openrouter-hub.openrouter-hub/select?model=<id>`).
4. **1-Second Model Switch:** Click the active model name in the bottom-right VS Code Status Bar.
5. **Editor Context Actions:** Select code, right-click, and choose:
   - `OpenRouter Hub: Explain Selected Code`
   - `OpenRouter Hub: Refactor Selected Code`
   - `OpenRouter Hub: Generate Unit Tests`

---

## 5. Advanced Developer Features

### Context-Aware IDE Model Switching (`.openrouter.json`)
Place an optional `.openrouter.json` at the root of your repository to override or supplement `openrouter.routingRules` in VS Code Settings:

```json
{
  "defaultModel": "openai/gpt-4o-mini",
  "routingRules": [
    {
      "id": "ts-errors-deep-refactor",
      "priority": 100,
      "match": {
        "globs": ["src/**/*.{ts,tsx}"],
        "languages": ["typescript", "typescriptreact"],
        "minDiagnostics": 2,
        "taskIntent": ["refactor", "review"]
      },
      "model": "anthropic/claude-3.7-sonnet",
      "fallbackModels": ["openai/gpt-4o", "deepseek/deepseek-chat"],
      "reason": "Escalate to flagship model when refactoring files with diagnostics"
    },
    {
      "id": "fast-unit-tests",
      "priority": 50,
      "match": {
        "maxTokens": 1500,
        "taskIntent": "tests"
      },
      "model": "openai/gpt-4o-mini",
      "reason": "Use fast, low-cost model for compact unit test generation"
    }
  ]
}
```

Outbound requests automatically attach `X-OpenRouter-Route-Rule-Id` and `X-OpenRouter-Route-Reason`. Use **OpenRouter Hub: Pin Model Override for Session** in the Command Palette to override rules without editing config.

### Git-Native YAML Prompt Pipelines (`.openrouter/pipelines/*.yaml`)
Store versioned multi-step workflows inside `.openrouter/pipelines/pr-review.yaml`:

```yaml
id: pr-review
version: "1.0.0"
description: Multi-step PR review workflow
inputs:
  diff:
    type: string
    required: true
  strictness:
    type: string
    default: standard
steps:
  - id: summarize
    model: openai/gpt-4o-mini
    fallbacks:
      - deepseek/deepseek-chat
    prompt: "Summarize diff ({{inputs.strictness}}): {{inputs.diff}}"
    outputFormat: text
  - id: critique
    model: anthropic/claude-3.7-sonnet
    fallbacks:
      - openai/gpt-4o
    dependsOn:
      - summarize
    prompt: "Return JSON findings for summary: {{steps.summarize.output}}"
    outputFormat: json
    outputSchema:
      type: object
      required: [severity, issues]
      properties:
        severity:
          type: string
          enum: [low, medium, high]
        issues:
          type: array
          items:
            type: string
      additionalProperties: false
```

Run from CLI (disk or read-only Git ref):
```bash
cd gateway
npm run build
node dist/cli.js pipeline run pr-review --input diff="+const x = 1;" --dry-run
node dist/cli.js pipeline run pr-review --ref main --input diff="$(git diff)"
```

Or via gateway HTTP endpoint: `POST http://localhost:8787/v1/pipelines/run`.

### Editor-Level Spend Guards & Gateway (`gateway/`)
Start the OpenAI-compatible gateway locally:
```bash
cd gateway
npm start   # listens on http://localhost:8787
```

Point VS Code to the gateway in `settings.json`:
```json
{
  "openrouterHub.gatewayUrl": "http://localhost:8787/v1",
  "openrouter.defaultBudgetUsd": 5.0,
  "openrouter.warningThresholdPct": 80,
  "openrouter.hardThresholdPct": 100
}
```

Every `/v1/chat/completions` call reserves worst-case cost atomically, downgrades cleanly on soft budget breach or upstream `429`/`5xx`, reconciles actual usage on completion, and emits transparency headers:
- `X-OpenRouter-Downgraded: true|false`
- `X-OpenRouter-Original-Model`
- `X-OpenRouter-Effective-Model`
- `X-OpenRouter-Downgrade-Reason`
