import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, X } from 'lucide-react';

interface UseYourAgentButtonProps {
  totalModels?: number;
  className?: string;
}

function buildAgentPrompt(totalModels: number): string {
  return `Set up SwitchAI in this project so I can call ${totalModels > 0 ? `${totalModels}+` : '700+'} AI models through one OpenAI-compatible endpoint.

1. Read OPENROUTER_API_KEY from environment variables (never hardcode keys).
2. Configure the OpenAI client or fetch helper with:
   - Base URL: https://openrouter.ai/api/v1
   - Endpoint: POST /chat/completions
   - Authorization: Bearer $OPENROUTER_API_KEY
3. Default to "openrouter/auto" for automatic price/performance routing, or let me pick any model slug from https://openrouter.ai/api/v1/models.
4. Keep streaming enabled (stream: true) for interactive UX, and inspect per-model provider policies at https://openrouter.ai/api/frontend/v1/public/stats/endpoint.
5. For editor handoff (VS Code BYOK, Cursor, Windsurf, Cline, Roo Code, Continue, Zed, OpenCode, or Aider), configure OpenRouter as an OpenAI-compatible provider with base URL https://openrouter.ai/api/v1 and the chosen model slug.`;
}

export function UseYourAgentButton({ totalModels = 0, className }: UseYourAgentButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const prompt = buildAgentPrompt(totalModels);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleOpenAndCopy = () => {
    void navigator.clipboard.writeText(prompt).catch(() => undefined);
    setCopied(true);
    setOpen(true);
    window.setTimeout(() => setCopied(false), 2400);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpenAndCopy}
        className={
          className ??
          'inline-flex h-10 items-center gap-2 rounded-md border border-zinc-200 bg-white/90 px-4 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-white/15 dark:bg-[#0F1114]/90 dark:text-zinc-200 dark:hover:border-white/25 dark:hover:bg-[#16191D]'
        }
      >
        <span>Use your agent</span>
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-500" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-zinc-400" />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
            />

            <motion.div
              role="dialog"
              aria-label="Prompt for your coding agent"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0D111A]"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Copy this prompt for your agent
                  </span>
                  {copied && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      <Check className="h-3 w-3" />
                      Copied
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close prompt dialog"
                  className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5">
                <textarea
                  readOnly
                  rows={10}
                  value={prompt}
                  className="w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs leading-relaxed text-zinc-800 focus:outline-none dark:border-white/10 dark:bg-[#060709] dark:text-zinc-200"
                />
                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="h-8 rounded-md border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/5"
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(prompt).catch(() => undefined);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2000);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--brand)] px-3 text-xs font-semibold text-[var(--brand-fg)] hover:opacity-90"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy prompt'}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
