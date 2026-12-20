import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Check, Copy, ExternalLink, FileText, X } from 'lucide-react';
import type { CatalogModel, RichEndpointStat } from '../../types/catalog';
import { formatContextLength, formatPricePerMillion } from '../../lib/format';

type SdkTab =
  | 'ts-sdk'
  | 'python'
  | 'ts-fetch'
  | 'curl'
  | 'python-openai'
  | 'ts-openai';

const SDK_TABS: { id: SdkTab; label: string }[] = [
  { id: 'ts-sdk', label: 'TypeScript SDK' },
  { id: 'python', label: 'Python' },
  { id: 'ts-fetch', label: 'TypeScript (fetch)' },
  { id: 'curl', label: 'cURL' },
  { id: 'python-openai', label: 'Python (OpenAI)' },
  { id: 'ts-openai', label: 'TypeScript (OpenAI)' },
];

const PARAM_DOCS: Record<string, { type: string; description: string }> = {
  reasoning: {
    type: 'map',
    description: 'Controls internal reasoning/thinking tokens and output visibility.',
  },
  include_reasoning: {
    type: 'boolean',
    description: 'Whether to include reasoning tokens in the response payload.',
  },
  reasoning_effort: {
    type: 'enum',
    description: 'Controls reasoning depth (e.g. low, high, max) when supported.',
  },
  tools: {
    type: 'array',
    description: 'List of tool/function definitions the model may invoke.',
  },
  tool_choice: {
    type: 'string | object',
    description: 'Controls whether the model calls tools (auto, none, required, or specific function).',
  },
  parallel_tool_calls: {
    type: 'boolean',
    description: 'Allows the model to emit multiple tool calls in a single turn.',
  },
  response_format: {
    type: 'map',
    description: 'Constrains output format, such as JSON mode or strict JSON Schema.',
  },
  structured_outputs: {
    type: 'boolean',
    description: 'Enables strict schema adherence for structured JSON responses.',
  },
  max_tokens: {
    type: 'integer',
    description: 'Upper bound on the number of completion tokens generated.',
  },
  temperature: {
    type: 'float',
    description: 'Sampling temperature controlling output randomness (0 to 2).',
  },
  top_p: {
    type: 'float',
    description: 'Nucleus sampling probability mass cutoff (0 to 1).',
  },
  top_k: {
    type: 'integer',
    description: 'Limits sampling to the top K highest-probability tokens.',
  },
  frequency_penalty: {
    type: 'float',
    description: 'Penalizes repeated tokens proportional to frequency in output.',
  },
  presence_penalty: {
    type: 'float',
    description: 'Penalizes tokens that have already appeared in the text.',
  },
  stop: {
    type: 'string | array',
    description: 'Stop sequences where generation terminates.',
  },
  seed: {
    type: 'integer',
    description: 'Optional seed for best-effort deterministic sampling.',
  },
  logprobs: {
    type: 'boolean',
    description: 'Returns log probabilities for output tokens.',
  },
  top_logprobs: {
    type: 'integer',
    description: 'Number of most likely alternative tokens returned per position.',
  },
};

function buildLlmsTxt(model: CatalogModel, endpoints: RichEndpointStat[]): string {
  const lines = [
    `# ${model.name}`,
    `Model ID: ${model.id}`,
    `Canonical Slug: ${model.canonicalSlug}`,
    `Provider: ${model.authorDisplayName ?? model.provider}`,
    `Context Length: ${model.contextLength.toLocaleString()} tokens (${formatContextLength(model.contextLength)})`,
    `Max Output: ${model.maxCompletionTokens ? model.maxCompletionTokens.toLocaleString() : 'Provider default'}`,
    `Input Modalities: ${model.architecture.inputModalities.join(', ')}`,
    `Output Modalities: ${model.architecture.outputModalities.join(', ')}`,
    `Input Price: ${model.pricing.isFree ? 'Free' : formatPricePerMillion(model.pricing.promptPerMillion)}`,
    `Output Price: ${model.pricing.isFree ? 'Free' : formatPricePerMillion(model.pricing.completionPerMillion)}`,
    model.hfSlug ? `Model Weights: https://huggingface.co/${model.hfSlug}` : null,
    '',
    '## Description',
    model.description || 'No description provided.',
    '',
    '## API Endpoint',
    'POST https://openrouter.ai/api/v1/chat/completions',
    `Authorization: Bearer $OPENROUTER_API_KEY`,
    `Model: ${model.id}`,
    '',
    '## Supported Parameters',
    model.supportedParameters.length > 0 ? model.supportedParameters.join(', ') : 'Standard chat parameters',
  ].filter((x): x is string => x !== null);

  if (endpoints.length > 0) {
    lines.push('', '## Providers');
    for (const ep of endpoints) {
      lines.push(
        `- ${ep.providerDisplayName} (${ep.providerSlug ?? ep.providerName}): in=${ep.isFree ? 'Free' : formatPricePerMillion(ep.promptPerMillion)}, out=${ep.isFree ? 'Free' : formatPricePerMillion(ep.completionPerMillion)}, context=${ep.contextLength ?? model.contextLength}, training=${ep.dataPolicy.training ? 'yes' : 'no'}`,
      );
    }
  }
  return lines.join('\n');
}

interface ApiDrawerProps {
  open: boolean;
  model: CatalogModel;
  endpoints: RichEndpointStat[];
  onClose: () => void;
}

export function ApiDrawer({ open, model, endpoints, onClose }: ApiDrawerProps) {
  const [sdkTab, setSdkTab] = useState<SdkTab>('ts-sdk');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const copy = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey((prev) => (prev === id ? null : prev)), 1500);
  };

  const hasReasoning = Boolean(
    model.supportsReasoning ||
      model.supportedParameters.includes('reasoning') ||
      model.supportedParameters.includes('reasoning_effort'),
  );

  const snippets = useMemo<Record<SdkTab, string>>(
    () => ({
      'ts-sdk': `import { OpenRouter } from "@openrouter/sdk";

const openrouter = new OpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
});

const stream = await openrouter.chat.send({
  model: "${model.id}",
  messages: [
    { role: "user", content: "Explain recursive language models in 3 sentences." },
  ],${hasReasoning ? '\n  reasoning: { enabled: true },' : ''}
  stream: true,
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content ?? "");
}`,
      python: `import requests, os

res = requests.post(
    "https://openrouter.ai/api/v1/chat/completions",
    headers={
        "Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY']}",
        "Content-Type": "application/json",
    },
    json={
        "model": "${model.id}",
        "messages": [
            {"role": "user", "content": "Explain recursive language models in 3 sentences."}
        ],${hasReasoning ? '\n        "reasoning": {"enabled": True},' : ''}
    },
)
print(res.json()["choices"][0]["message"]["content"])`,
      'ts-fetch': `const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.OPENROUTER_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "${model.id}",
    messages: [{ role: "user", content: "Explain recursive language models in 3 sentences." }],${hasReasoning ? '\n    reasoning: { enabled: true },' : ''}
  }),
});

const data = await res.json();
console.log(data.choices[0].message.content);`,
      curl: `curl https://openrouter.ai/api/v1/chat/completions \\
  -H "Authorization: Bearer $OPENROUTER_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${model.id}",
    "messages": [
      { "role": "user", "content": "Explain recursive language models in 3 sentences." }
    ]${hasReasoning ? ',\n    "reasoning": { "enabled": true }' : ''}
  }'`,
      'python-openai': `from openai import OpenAI
import os

client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key=os.environ["OPENROUTER_API_KEY"],
)

completion = client.chat.completions.create(
    model="${model.id}",
    messages=[{"role": "user", "content": "Explain recursive language models in 3 sentences."}],${hasReasoning ? '\n    extra_body={"reasoning": {"enabled": True}},' : ''}
)
print(completion.choices[0].message.content)`,
      'ts-openai': `import OpenAI from "openai";

const openai = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

const completion = await openai.chat.completions.create({
  model: "${model.id}",
  messages: [{ role: "user", content: "Explain recursive language models in 3 sentences." }],
});
console.log(completion.choices[0].message.content);`,
    }),
    [model.id, hasReasoning],
  );

  const streamingCmd = `curl -N https://openrouter.ai/api/v1/chat/completions \\
  -H "Authorization: Bearer $OPENROUTER_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"${model.id}","stream":true,"messages":[{"role":"user","content":"Hello!"}]}'`;

  const envExportCmd = `export OPENROUTER_API_KEY=sk-or-v1-...`;

  const parameterRows = useMemo(() => {
    const names = Array.from(
      new Set([
        ...model.supportedParameters,
        ...(endpoints[0]?.supportedParameters ?? []),
      ]),
    );
    return names.map((name) => {
      const def = model.defaultParameters?.[name];
      const meta = PARAM_DOCS[name];
      const isParallelDefault = name === 'parallel_tool_calls' ? 'true' : null;
      return {
        name,
        type: meta?.type ?? 'value',
        defaultVal:
          def !== undefined && def !== null
            ? String(def)
            : name === 'reasoning_effort' && model.reasoningConfig?.defaultReasoningEffort
              ? model.reasoningConfig.defaultReasoningEffort
              : isParallelDefault ?? '—',
        description: meta?.description ?? 'Model-supported inference parameter.',
      };
    });
  }, [model, endpoints]);

  const llmsTxt = useMemo(() => buildLlmsTxt(model, endpoints), [model, endpoints]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
          />

          <motion.aside
            role="dialog"
            aria-label="API quickstart"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0A0E17]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-4 dark:border-white/10 sm:gap-4 sm:px-6">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">API</h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Your key, drop-in code and the LLMs.txt for{' '}
                  <code className="font-mono text-zinc-700 dark:text-zinc-200">{model.id}</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close API drawer"
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
              {/* Step 1 */}
              <section className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-zinc-300 font-mono text-[11px] font-semibold text-zinc-700 dark:border-white/20 dark:text-zinc-200">
                    1
                  </span>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Get your API key
                  </h3>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Create an API key from your provider dashboard and set it as an environment variable:
                </p>
                <a
                  href="https://openrouter.ai/settings/keys"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  + Create API Key
                  <ExternalLink className="h-3 w-3" />
                </a>
                <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-zinc-200 dark:border-white/10">
                  <code className="truncate">{envExportCmd}</code>
                  <button
                    type="button"
                    onClick={() => copy('env', envExportCmd)}
                    className="shrink-0 rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                    title="Copy command"
                  >
                    {copiedKey === 'env' ? (
                      <Check className="h-3.5 w-3.5 text-[var(--brand)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </section>

              {/* Step 2 */}
              <section className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-zinc-300 font-mono text-[11px] font-semibold text-zinc-700 dark:border-white/20 dark:text-zinc-200">
                    2
                  </span>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Make your first request
                  </h3>
                </div>

                {hasReasoning && (
                  <p className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400">
                    This model supports step-by-step reasoning. Pass{' '}
                    <code className="rounded bg-zinc-200 px-1 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-white/10 dark:text-zinc-200">
                      reasoning
                    </code>{' '}
                    to enable thinking tokens, and preserve{' '}
                    <code className="rounded bg-zinc-200 px-1 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-white/10 dark:text-zinc-200">
                      reasoning_details
                    </code>{' '}
                    across multi-turn messages.
                    {model.reasoningConfig?.supportedReasoningEfforts?.length ? (
                      <>
                        {' '}
                        Supported efforts:{' '}
                        <span className="font-mono text-zinc-800 dark:text-zinc-200">
                          {model.reasoningConfig.supportedReasoningEfforts.join(', ')}
                        </span>
                        .
                      </>
                    ) : null}
                  </p>
                )}

                <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-white/10">
                  <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-zinc-200 bg-zinc-50 px-2 py-1.5 dark:border-white/10 dark:bg-[#121518]">
                    <div className="flex items-center gap-0.5">
                      {SDK_TABS.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSdkTab(tab.id)}
                          className={`whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            sdkTab === tab.id
                              ? 'bg-[var(--brand-soft)] text-sky-700 dark:text-[var(--brand)]'
                              : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => copy('snippet', snippets[sdkTab])}
                      className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-white/10"
                    >
                      {copiedKey === 'snippet' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="overflow-x-auto bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-200">
                    <code>{snippets[sdkTab]}</code>
                  </pre>
                </div>
              </section>

              {/* Step 3 */}
              <section className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-zinc-300 font-mono text-[11px] font-semibold text-zinc-700 dark:border-white/20 dark:text-zinc-200">
                    3
                  </span>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Enable streaming
                  </h3>
                </div>
                <div className="relative overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950 p-3.5 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => copy('stream', streamingCmd)}
                    className="absolute right-2 top-2 rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                    title="Copy streaming snippet"
                  >
                    {copiedKey === 'stream' ? (
                      <Check className="h-3.5 w-3.5 text-[var(--brand)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <pre className="overflow-x-auto pr-8 font-mono text-xs leading-relaxed text-zinc-200">
                    <code>{streamingCmd}</code>
                  </pre>
                </div>
              </section>

              {/* Endpoint Formats */}
              <section className="space-y-2.5">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Endpoints
                </h3>
                <div className="space-y-2">
                  {[
                    {
                      path: 'https://openrouter.ai/api/v1/chat/completions',
                      docs: 'https://openrouter.ai/docs/api/reference/overview',
                    },
                    {
                      path: 'https://openrouter.ai/api/v1/responses',
                      docs: 'https://openrouter.ai/docs/api/reference/responses/overview',
                    },
                    {
                      path: 'https://openrouter.ai/api/v1/messages',
                      docs: 'https://openrouter.ai/docs/guides/community/anthropic-agent-sdk',
                    },
                  ].map((item) => (
                    <div
                      key={item.path}
                      className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.02]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2 font-mono text-[11px]">
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-[var(--brand)]">
                            POST
                          </span>
                          <span className="truncate text-zinc-800 dark:text-zinc-200">
                            {item.path}
                          </span>
                        </div>
                        <a
                          href={item.docs}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                        >
                          Docs <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                        <span>Authorization</span>
                        <span>Content-Type</span>
                        <span>HTTP-Referer</span>
                        <span>X-Title</span>
                        <span>Model: {model.id}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Parameters Table */}
              {parameterRows.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Parameters
                  </h3>
                  <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-white/10">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-medium text-zinc-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-400">
                        <tr>
                          <th className="px-3 py-2">Name</th>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2">Default</th>
                          <th className="px-3 py-2">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-white/10">
                        {parameterRows.map((row) => (
                          <tr key={row.name}>
                            <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                              {row.name}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              {row.type}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                              {row.defaultVal}
                            </td>
                            <td className="px-3 py-2 text-zinc-500 dark:text-zinc-400">
                              {row.description}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="flex flex-wrap items-center gap-3 border-t border-zinc-200 px-4 py-3.5 dark:border-white/10 sm:px-6">
              <button
                type="button"
                onClick={() => copy('llms', llmsTxt)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-3.5 text-xs font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-white/15 dark:bg-white/[0.04] dark:text-zinc-100 dark:hover:bg-white/10"
              >
                {copiedKey === 'llms' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--brand)]" />
                    Copied LLMs.txt
                  </>
                ) : (
                  <>
                    <FileText className="h-3.5 w-3.5" />
                    Copy LLMs.txt for this model
                  </>
                )}
              </button>

              <a
                href="https://openrouter.ai/docs"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                <BookOpen className="h-3.5 w-3.5" />
                View docs
              </a>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
