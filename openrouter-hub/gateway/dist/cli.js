#!/usr/bin/env node
import { executePipeline } from './pipelines/engine.js';
import { loadPipeline } from './pipelines/loader.js';
function parseCliArgs(argv) {
    const args = {
        command: [],
        inputs: {},
        cwd: process.cwd(),
        dryRun: false,
        baseUrl: process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1',
        apiKey: process.env.OPENROUTER_API_KEY,
    };
    for (let i = 0; i < argv.length; i += 1) {
        const token = argv[i];
        if (token === '--dry-run') {
            args.dryRun = true;
        }
        else if (token === '--input' && argv[i + 1]) {
            const pair = argv[i + 1];
            const eq = pair.indexOf('=');
            if (eq === -1)
                throw new Error(`Invalid --input "${pair}". Expected key=value.`);
            args.inputs[pair.slice(0, eq)] = pair.slice(eq + 1);
            i += 1;
        }
        else if (token === '--ref' && argv[i + 1]) {
            args.ref = argv[i + 1];
            i += 1;
        }
        else if (token === '--cwd' && argv[i + 1]) {
            args.cwd = argv[i + 1];
            i += 1;
        }
        else if (token === '--base-url' && argv[i + 1]) {
            args.baseUrl = argv[i + 1];
            i += 1;
        }
        else if (token === '--api-key' && argv[i + 1]) {
            args.apiKey = argv[i + 1];
            i += 1;
        }
        else {
            args.command.push(token);
        }
    }
    return args;
}
function createHttpInvoker(baseUrl, apiKey) {
    return async (req) => {
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'X-Title': 'OpenRouter Hub Pipeline CLI',
            },
            body: JSON.stringify({
                model: req.model,
                temperature: req.temperature,
                max_tokens: req.maxTokens,
                ...(req.outputFormat === 'json' ? { response_format: { type: 'json_object' } } : {}),
                messages: [
                    ...(req.system ? [{ role: 'system', content: req.system }] : []),
                    { role: 'user', content: req.prompt },
                ],
            }),
        });
        if (!res.ok) {
            throw new Error(`Upstream HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
        }
        const json = (await res.json());
        return {
            content: json.choices?.[0]?.message?.content ?? '',
            promptTokens: json.usage?.prompt_tokens ?? 0,
            completionTokens: json.usage?.completion_tokens ?? 0,
            costUsd: json.usage?.cost ?? 0,
        };
    };
}
async function main() {
    const parsed = parseCliArgs(process.argv.slice(2));
    const [group, action, name] = parsed.command;
    if (group !== 'pipeline' || action !== 'run' || !name) {
        console.error('Usage: openrouter pipeline run <name> [--input k=v] [--ref <git-ref>] [--dry-run] [--cwd <dir>]');
        process.exit(1);
    }
    const loaded = await loadPipeline(name, { cwd: parsed.cwd, ref: parsed.ref });
    if (!parsed.dryRun && !parsed.apiKey) {
        throw new Error('OPENROUTER_API_KEY (or --api-key) is required unless --dry-run is set.');
    }
    const result = await executePipeline(loaded.definition, loaded.contentHash, parsed.inputs, {
        dryRun: parsed.dryRun,
        gitRef: loaded.gitRef,
        invoker: parsed.dryRun ? undefined : createHttpInvoker(parsed.baseUrl, parsed.apiKey),
    });
    console.log(JSON.stringify(result, null, 2));
}
main().catch((err) => {
    console.error(`[openrouter] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
});
