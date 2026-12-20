import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  MessageSquare,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import type { CatalogModel } from '../types/catalog';
import { formatContextLength, formatPricePerMillion, getVsCodeDeepLink } from '../lib/format';
import { ProviderIcon } from './ProviderIcon';

type EditorId = 'vscode' | 'cursor' | 'windsurf' | 'cline' | 'continue' | 'zed' | 'cli';

interface EditorTabMeta {
  id: EditorId;
  label: string;
  badge?: string;
}

const EDITOR_TABS: EditorTabMeta[] = [
  { id: 'vscode', label: 'VS Code', badge: 'BYOK + VSIX' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'windsurf', label: 'Windsurf' },
  { id: 'cline', label: 'Cline / Roo' },
  { id: 'continue', label: 'Continue' },
  { id: 'zed', label: 'Zed' },
  { id: 'cli', label: 'OpenCode / Aider' },
];

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const VSIX_DOWNLOAD_URL = '/downloads/openrouter-hub-1.0.0.vsix';
const VSIX_FILENAME = 'openrouter-hub-1.0.0.vsix';

interface EditorModalContextValue {
  openEditorModal: (target?: CatalogModel | string) => void;
  closeEditorModal: () => void;
}

const EditorModalContext = createContext<EditorModalContextValue>({
  openEditorModal: () => undefined,
  closeEditorModal: () => undefined,
});

export function useEditorModal(): EditorModalContextValue {
  return useContext(EditorModalContext);
}

interface EditorModalProviderProps {
  models: CatalogModel[];
  children: React.ReactNode;
}

export function EditorModalProvider({ models, children }: EditorModalProviderProps) {
  const [open, setOpen] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string>('google/gemini-2.5-pro');
  const [explicitModel, setExplicitModel] = useState<CatalogModel | null>(null);

  const openEditorModal = useCallback(
    (target?: CatalogModel | string) => {
      if (typeof target === 'string' && target.trim()) {
        setSelectedModelId(target.trim());
        setExplicitModel(models.find((m) => m.id === target.trim()) ?? null);
      } else if (target && typeof target === 'object') {
        setSelectedModelId(target.id);
        setExplicitModel(target);
      } else if (models.length > 0) {
        const preferred =
          models.find((m) => m.id === 'google/gemini-2.5-pro') ??
          models.find((m) => m.id.includes('gemini')) ??
          models.find((m) => m.id === 'openai/gpt-4o-mini') ??
          models[0];
        if (preferred) {
          setSelectedModelId(preferred.id);
          setExplicitModel(preferred);
        }
      }
      setOpen(true);
    },
    [models],
  );

  const closeEditorModal = useCallback(() => setOpen(false), []);

  const value = useMemo(
    () => ({ openEditorModal, closeEditorModal }),
    [openEditorModal, closeEditorModal],
  );

  const activeModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) ?? explicitModel ?? null,
    [models, selectedModelId, explicitModel],
  );

  return (
    <EditorModalContext.Provider value={value}>
      {children}
      <AddToEditorModal
        open={open}
        onClose={closeEditorModal}
        models={models}
        modelId={selectedModelId}
        model={activeModel}
        onSelectModel={(m) => {
          setSelectedModelId(m.id);
          setExplicitModel(m);
        }}
      />
    </EditorModalContext.Provider>
  );
}

function CopyButton({
  value,
  label = 'Copy',
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    void navigator.clipboard.writeText(value).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className={
        className ??
        'inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200 dark:hover:bg-white/10'
      }
    >
      {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
      {copied ? 'Copied' : label}
    </button>
  );
}

function CodeBlock({
  title,
  code,
  copyValue,
}: {
  title: string;
  code: string;
  copyValue?: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-white/10 dark:bg-[#07090E]">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 dark:border-white/10">
        <span className="truncate font-mono text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          {title}
        </span>
        <CopyButton value={copyValue ?? code} />
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-zinc-800 dark:text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function AddToEditorModal({
  open,
  onClose,
  models,
  modelId,
  model,
  onSelectModel,
}: {
  open: boolean;
  onClose: () => void;
  models: CatalogModel[];
  modelId: string;
  model: CatalogModel | null;
  onSelectModel: (m: CatalogModel) => void;
}) {
  const [editor, setEditor] = useState<EditorId>('vscode');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setPickerOpen(false);
      setPickerQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const providerSlug = model?.provider ?? modelId.split('/')[0] ?? 'openrouter';
  const displayName = model?.name ?? modelId;
  const contextTokens = model?.contextLength && model.contextLength > 0 ? model.contextLength : 128_000;
  const maxOut = model?.maxCompletionTokens && model.maxCompletionTokens > 0 ? model.maxCompletionTokens : 8192;
  const supportsTools = model?.supportedParameters.includes('tools') ?? true;
  const supportsImages = model?.architecture.inputModalities.includes('image') ?? false;

  const filteredModels = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = models.filter((m) => !m.id.startsWith('~'));
    const matched = q
      ? list.filter(
          (m) =>
            m.id.toLowerCase().includes(q) ||
            m.name.toLowerCase().includes(q) ||
            m.provider.toLowerCase().includes(q),
        )
      : [...list].sort((a, b) => (b.weeklyTokens ?? 0) - (a.weeklyTokens ?? 0));
    return matched.slice(0, 12);
  }, [models, pickerQuery]);

  const continueYaml = `name: SwitchAI Config
version: v1
schema: v1
models:
  - name: ${displayName}
    provider: openrouter
    model: ${modelId}
    apiKey: \${{ secrets.OPENROUTER_API_KEY }}`;

  const zedConfig = JSON.stringify(
    {
      agent: {
        default_model: {
          provider: 'openrouter',
          model: modelId,
        },
      },
      language_models: {
        open_router: {
          api_url: OPENROUTER_BASE_URL,
          available_models: [
            {
              name: modelId,
              display_name: displayName,
              max_tokens: contextTokens,
              max_output_tokens: maxOut,
              supports_tools: supportsTools,
              supports_images: supportsImages,
            },
          ],
        },
      },
    },
    null,
    2,
  );

  const opencodeConfig = JSON.stringify(
    {
      $schema: 'https://opencode.ai/config.json',
      model: `openrouter/${modelId}`,
    },
    null,
    2,
  );

  const aiderCmd = `export OPENROUTER_API_KEY="your-key-here"
aider --model openrouter/${modelId}`;

  const vsixInstallCmd = `code --install-extension ${VSIX_FILENAME}`;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Add ${displayName} to your editor`}
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D111A] sm:rounded-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-white/10">
              <div className="flex min-w-0 items-center gap-3">
                <ProviderIcon provider={providerSlug} size="md" className="h-9 w-9 shrink-0 rounded-lg" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-white sm:text-base">
                      Add {displayName} to editor
                    </h2>
                    {model && (
                      <span className="hidden rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 sm:inline">
                        {formatContextLength(model.contextLength)} ·{' '}
                        {model.pricing.isFree
                          ? 'Free'
                          : formatPricePerMillion(model.pricing.promptPerMillion)}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <code className="truncate rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700 dark:bg-white/[0.06] dark:text-zinc-300">
                      {modelId}
                    </code>
                    <CopyButton value={modelId} label="Copy ID" />
                    {models.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPickerOpen((prev) => !prev)}
                        className="text-[11px] font-medium text-[var(--brand)] hover:underline"
                      >
                        {pickerOpen ? 'Hide picker' : 'Switch model'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close editor setup dialog"
                className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Optional quick model switcher */}
            {pickerOpen && (
              <div className="border-b border-zinc-200 bg-zinc-50/70 px-5 py-3 dark:border-white/10 dark:bg-white/[0.02]">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="Search any model (e.g. gemini, claude, deepseek, gpt)..."
                    className="h-8 w-full rounded-md border border-zinc-200 bg-white pl-8 pr-3 text-xs text-zinc-900 focus:border-[var(--brand)] focus:outline-none dark:border-white/10 dark:bg-[#07090E] dark:text-zinc-100"
                    autoFocus
                  />
                </div>
                <div className="mt-2 grid max-h-40 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
                  {filteredModels.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onSelectModel(m);
                        setPickerOpen(false);
                        setPickerQuery('');
                      }}
                      className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                        m.id === modelId
                          ? 'bg-[var(--brand-soft)] font-medium text-zinc-900 dark:text-white'
                          : 'text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <ProviderIcon provider={m.provider} size="sm" className="h-5 w-5 shrink-0 rounded" />
                      <span className="truncate">{m.name}</span>
                    </button>
                  ))}
                  {filteredModels.length === 0 && (
                    <p className="col-span-full py-2 text-center text-xs text-zinc-500">
                      No matching models found.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Editor selector pills */}
            <div className="flex gap-1.5 overflow-x-auto border-b border-zinc-200 px-5 py-2.5 dark:border-white/10">
              {EDITOR_TABS.map((tab) => {
                const active = editor === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEditor(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[var(--brand)] text-[var(--brand-fg)]'
                        : 'border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              {/* Shared quick-reference endpoint strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50/80 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="min-w-0">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    OpenAI-Compatible Base URL
                  </span>
                  <div className="truncate font-mono text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                    {OPENROUTER_BASE_URL}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <CopyButton value={OPENROUTER_BASE_URL} label="Copy URL" />
                  <a
                    href="https://openrouter.ai/settings/keys"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200 dark:hover:bg-white/10"
                  >
                    API Keys
                    <ExternalLink className="h-3 w-3 text-zinc-400" />
                  </a>
                </div>
              </div>

              {editor === 'vscode' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-zinc-200 p-4 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-white">
                        <Code2 className="h-4 w-4 text-[var(--brand)]" />
                        Option 1: Built-in VS Code Chat (BYOK)
                      </h3>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                        Recommended
                      </span>
                    </div>
                    <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-zinc-600 dark:text-zinc-300">
                      <li>
                        Open VS Code Command Palette (<kbd className="rounded border border-zinc-300 px-1 font-mono text-[10px] dark:border-white/20">Cmd/Ctrl+Shift+P</kbd>) and run{' '}
                        <code className="rounded bg-zinc-100 px-1 font-mono text-[11px] dark:bg-white/[0.08]">
                          Chat: Manage Language Models
                        </code>
                        .
                      </li>
                      <li>
                        Select <strong>Add Models</strong> → <strong>OpenRouter</strong> and paste your API key.
                      </li>
                      <li>
                        Search or enter the model ID{' '}
                        <code className="rounded bg-zinc-100 px-1 font-mono text-[11px] dark:bg-white/[0.08]">
                          {modelId}
                        </code>{' '}
                        and enable visibility (eye icon) so it appears in your Chat model picker.
                      </li>
                    </ol>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <CopyButton value="Chat: Manage Language Models" label="Copy command" />
                      <CopyButton value={modelId} label="Copy model ID" />
                      <a
                        href="vscode://"
                        className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-fg)] hover:opacity-90"
                      >
                        <Terminal className="h-3 w-3" />
                        Launch VS Code
                      </a>
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-200 p-4 dark:border-white/10">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Option 2: SwitchAI VS Code Extension (.vsix)
                    </h3>
                    <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                      The <code className="font-mono text-[11px]">openrouter-hub</code> extension is not on the VS Code Marketplace yet — install the packaged <code className="font-mono text-[11px]">.vsix</code> once to enable 1-click <code className="font-mono text-[11px]">vscode://</code> deep links from SwitchAI.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <a
                        href={VSIX_DOWNLOAD_URL}
                        download={VSIX_FILENAME}
                        className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100 dark:border-white/15 dark:bg-white/[0.06] dark:text-zinc-100 dark:hover:bg-white/10"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download .vsix (22 KB)
                      </a>
                      <a
                        href={getVsCodeDeepLink(modelId)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-transparent dark:text-zinc-300 dark:hover:bg-white/[0.06]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open if installed
                      </a>
                    </div>
                    <div className="mt-3">
                      <CodeBlock title="Terminal — install downloaded extension" code={vsixInstallCmd} />
                    </div>
                  </div>
                </div>
              )}

              {editor === 'cursor' && (
                <div className="space-y-3">
                  <ol className="list-decimal space-y-2 pl-4 text-zinc-600 dark:text-zinc-300">
                    <li>
                      Open <strong>Cursor Settings → Models</strong>.
                    </li>
                    <li>
                      Paste your OpenRouter API key into <strong>OpenAI API Key</strong>, toggle on{' '}
                      <strong>Override OpenAI Base URL</strong>, and enter{' '}
                      <code className="rounded bg-zinc-100 px-1 font-mono text-[11px] dark:bg-white/[0.08]">
                        {OPENROUTER_BASE_URL}
                      </code>
                      .
                    </li>
                    <li>
                      Click <strong>+ Add Model</strong> and paste{' '}
                      <code className="rounded bg-zinc-100 px-1 font-mono text-[11px] dark:bg-white/[0.08]">
                        {modelId}
                      </code>
                      , then press Verify.
                    </li>
                  </ol>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <CopyButton value={modelId} label="Copy model ID" />
                    <CopyButton value={OPENROUTER_BASE_URL} label="Copy Base URL" />
                    <a
                      href="cursor://"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-fg)] hover:opacity-90"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Launch Cursor
                    </a>
                  </div>
                </div>
              )}

              {editor === 'windsurf' && (
                <div className="space-y-3">
                  <ol className="list-decimal space-y-2 pl-4 text-zinc-600 dark:text-zinc-300">
                    <li>
                      Open <strong>Windsurf Settings → Models / Cascade</strong>.
                    </li>
                    <li>
                      Choose an <strong>OpenAI-compatible / Custom</strong> model provider and paste Base URL{' '}
                      <code className="rounded bg-zinc-100 px-1 font-mono text-[11px] dark:bg-white/[0.08]">
                        {OPENROUTER_BASE_URL}
                      </code>{' '}
                      with your OpenRouter API key.
                    </li>
                    <li>
                      Add model slug{' '}
                      <code className="rounded bg-zinc-100 px-1 font-mono text-[11px] dark:bg-white/[0.08]">
                        {modelId}
                      </code>
                      . (Or install <strong>Cline / Continue</strong> inside Windsurf from the tabs above.)
                    </li>
                  </ol>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <CopyButton value={modelId} label="Copy model ID" />
                    <CopyButton value={OPENROUTER_BASE_URL} label="Copy Base URL" />
                    <a
                      href="windsurf://"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-fg)] hover:opacity-90"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Launch Windsurf
                    </a>
                  </div>
                </div>
              )}

              {editor === 'cline' && (
                <div className="space-y-3">
                  <p className="text-zinc-600 dark:text-zinc-300">
                    Both <strong>Cline</strong> and <strong>Roo Code</strong> have native OpenRouter support inside VS Code, Cursor, and Windsurf:
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4 text-zinc-600 dark:text-zinc-300">
                    <li>Open the extension settings gear icon.</li>
                    <li>Set <strong>API Provider</strong> to <strong>OpenRouter</strong> and paste your API key.</li>
                    <li>
                      Paste <code className="rounded bg-zinc-100 px-1 font-mono text-[11px] dark:bg-white/[0.08]">{modelId}</code> into the <strong>Model</strong> selector.
                    </li>
                  </ol>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <CopyButton value={modelId} label="Copy model ID" />
                    <a
                      href="vscode:extension/saoudrizwan.claude-dev"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-fg)] hover:opacity-90"
                    >
                      <Download className="h-3 w-3" />
                      Install Cline in VS Code
                    </a>
                    <a
                      href="vscode:extension/RooVeterinaryInc.roo-cline"
                      className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1 text-[11px] font-medium text-zinc-800 hover:bg-zinc-100 dark:border-white/15 dark:bg-white/[0.06] dark:text-zinc-100 dark:hover:bg-white/10"
                    >
                      <Download className="h-3 w-3" />
                      Install Roo Code
                    </a>
                  </div>
                </div>
              )}

              {editor === 'continue' && (
                <div className="space-y-3">
                  <p className="text-zinc-600 dark:text-zinc-300">
                    Add this entry to <code className="font-mono text-[11px]">~/.continue/config.yaml</code> and set <code className="font-mono text-[11px]">OPENROUTER_API_KEY</code> in your Continue secrets:
                  </p>
                  <CodeBlock title="~/.continue/config.yaml" code={continueYaml} />
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href="vscode:extension/Continue.continue"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-fg)] hover:opacity-90"
                    >
                      <Download className="h-3 w-3" />
                      Install Continue in VS Code
                    </a>
                  </div>
                </div>
              )}

              {editor === 'zed' && (
                <div className="space-y-3">
                  <p className="text-zinc-600 dark:text-zinc-300">
                    Merge this into <code className="font-mono text-[11px]">~/.config/zed/settings.json</code> and enter your OpenRouter API key in Zed&apos;s Assistant settings (or export <code className="font-mono text-[11px]">OPENROUTER_API_KEY</code>):
                  </p>
                  <CodeBlock title="~/.config/zed/settings.json" code={zedConfig} />
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href="zed://"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand)] px-3 py-1 text-[11px] font-semibold text-[var(--brand-fg)] hover:opacity-90"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Launch Zed
                    </a>
                  </div>
                </div>
              )}

              {editor === 'cli' && (
                <div className="space-y-3">
                  <CodeBlock title="~/.config/opencode/opencode.json" code={opencodeConfig} />
                  <CodeBlock title="Aider CLI" code={aiderCmd} />
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50/70 px-5 py-3 dark:border-white/10 dark:bg-white/[0.02]">
              <Link
                to={`/chat?model=${encodeURIComponent(modelId)}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[var(--brand)]" />
                Try {displayName} in Playground →
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="h-8 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-200 dark:hover:bg-white/10"
              >
                Done
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
