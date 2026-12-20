import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { KeyRound, Send, Square, Trash2, ShieldCheck } from 'lucide-react';
import type { CatalogModel } from '../types/catalog';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { estimateCostUsd, formatPricePerMillion } from '../lib/format';

interface PlaygroundPageProps {
  models: CatalogModel[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function PlaygroundPage({ models }: PlaygroundPageProps) {
  const [searchParams] = useSearchParams();
  const [apiKey, setApiKey] = useLocalStorage<string>('openrouter_hub_byok_key', '');
  const [selectedModelId, setSelectedModelId] = useState<string>(
    searchParams.get('model') ?? '',
  );
  const [modelSearch, setModelSearch] = useState('');
  const [systemPrompt, setSystemPrompt] = useState(
    'You are a helpful, concise senior software engineer.',
  );
  const [temperature, setTemperature] = useState(0.7);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const paramModel = searchParams.get('model');
    if (paramModel) {
      setSelectedModelId(paramModel);
    } else if (!selectedModelId && models.length > 0) {
      const freeModel = models.find((m) => m.pricing.isFree) ?? models[0];
      setSelectedModelId(freeModel.id);
    }
  }, [searchParams, models, selectedModelId]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return models.slice(0, 120);
    return models
      .filter((m) => `${m.name} ${m.id}`.toLowerCase().includes(q))
      .slice(0, 120);
  }, [models, modelSearch]);

  const activeModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) ?? null,
    [models, selectedModelId],
  );

  const estimatedStats = useMemo(() => {
    const inputChars =
      systemPrompt.length +
      messages.filter((m) => m.role === 'user').reduce((sum, m) => sum + m.content.length, 0) +
      input.length;
    const outputChars = messages
      .filter((m) => m.role === 'assistant')
      .reduce((sum, m) => sum + m.content.length, 0);

    const estInputTokens = Math.ceil(inputChars / 4);
    const estOutputTokens = Math.ceil(outputChars / 4);
    const estCost = activeModel
      ? estimateCostUsd(activeModel, estInputTokens, estOutputTokens)
      : 0;

    return { estInputTokens, estOutputTokens, estCost };
  }, [systemPrompt, messages, input, activeModel]);

  const handleStop = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const handleSend = async () => {
    if (!input.trim() || streaming) return;
    if (!apiKey.trim()) {
      setError('Enter your OpenRouter API key on the left (stored strictly in localStorage).');
      return;
    }
    if (!selectedModelId) {
      setError('Select a model.');
      return;
    }

    setError(null);
    const userMessage: ChatMessage = { role: 'user', content: input.trim() };
    const nextHistory = [...messages, userMessage];
    setMessages([...nextHistory, { role: 'assistant', content: '' }]);
    setInput('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': window.location.origin,
          'X-Title': 'OpenRouter Hub Playground',
        },
        body: JSON.stringify({
          model: selectedModelId,
          temperature,
          stream: true,
          messages: [
            ...(systemPrompt.trim() ? [{ role: 'system', content: systemPrompt.trim() }] : []),
            ...nextHistory,
          ],
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`OpenRouter API ${response.status}: ${errText.slice(0, 240)}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('ReadableStream not supported.');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last && last.role === 'assistant') {
                  copy[copy.length - 1] = { ...last, content: last.content + delta };
                }
                return copy;
              });
            }
          } catch {
            // Ignore partial SSE JSON frames
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Streaming request failed.');
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <KeyRound className="h-3.5 w-3.5 text-zinc-500" />
              OpenRouter API Key (BYOK)
            </div>
            <p className="mt-1 flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-3 w-3" />
              Stored strictly in browser localStorage.
            </p>
            <input
              id="byok-api-key"
              name="byok-api-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-or-v1-..."
              className="mt-2.5 h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2.5 font-mono text-xs outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900"
            />
          </div>

          <div className="space-y-3.5 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181B]">
            <div>
              <label htmlFor="chat-model-filter" className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Model
              </label>
              <input
                id="chat-model-filter"
                type="text"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                placeholder="Filter models..."
                className="mt-1.5 h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-xs outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900"
              />
              <select
                id="chat-model-select"
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                className="mt-2 h-8 w-full rounded-md border border-zinc-200 bg-white px-2 text-xs outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900"
              >
                {filteredModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.pricing.isFree ? 'free' : formatPricePerMillion(m.pricing.promptPerMillion)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs text-zinc-700 dark:text-zinc-300">
                <span>Temperature</span>
                <span className="font-mono tabular-nums">{temperature.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="mt-1 w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </div>

            <div>
              <label htmlFor="chat-system-prompt" className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                System Prompt
              </label>
              <textarea
                id="chat-system-prompt"
                rows={4}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-zinc-200 bg-zinc-50 p-2 text-xs outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900"
              />
            </div>

            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="flex justify-between text-zinc-500">
                <span>Est. Tokens</span>
                <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                  ~{estimatedStats.estInputTokens} in / ~{estimatedStats.estOutputTokens} out
                </span>
              </div>
              <div className="mt-1 flex justify-between text-zinc-500">
                <span>Est. Cost</span>
                <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                  {estimatedStats.estCost === 0 ? '$0.00' : `$${estimatedStats.estCost.toFixed(6)}`}
                </span>
              </div>
            </div>
          </div>
        </aside>

        <section className="flex h-[78vh] flex-col rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#18181B] lg:col-span-8">
          <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {activeModel?.name ?? 'Chat Playground'}
              </span>
              {activeModel && (
                <code className="hidden font-mono text-[11px] text-zinc-500 sm:inline">
                  {activeModel.id}
                </code>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMessages([])}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  OpenRouter Chat Playground
                </p>
                <p className="mt-1 max-w-sm text-xs text-zinc-500">
                  Enter your API key on the left, choose a model, and send a message.
                </p>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'border border-zinc-200 bg-zinc-50 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100'
                    }`}
                  >
                    {msg.content || (streaming && idx === messages.length - 1 ? '...' : '')}
                  </div>
                </div>
              ))
            )}
          </div>

          {error && (
            <div className="mx-4 mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Message... (Enter to send, Shift+Enter for newline)"
                className="flex-1 resize-none rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900"
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md bg-red-600 px-3.5 text-xs font-medium text-white hover:bg-red-500"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md bg-zinc-900 px-3.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
