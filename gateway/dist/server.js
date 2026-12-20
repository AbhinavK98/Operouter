import { createServer } from 'node:http';
import { executePipeline } from './pipelines/engine.js';
import { loadPipeline } from './pipelines/loader.js';
import { BudgetExceededError, buildDowngradeHeaders, estimateCostUsd, getNextDowngradeModel, SpendGuard, } from './spend/guard.js';
import { JsonSpendStore } from './spend/persistence.js';
import { LivePricingCatalog } from './spend/pricing.js';
function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('end', () => {
            try {
                const text = Buffer.concat(chunks).toString('utf8');
                resolve(JSON.parse(text || '{}'));
            }
            catch (err) {
                reject(err);
            }
        });
        req.on('error', reject);
    });
}
function sendJson(res, statusCode, body, headers = {}) {
    const payload = JSON.stringify(body);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        ...headers,
    });
    res.end(payload);
}
function estimatePromptTokens(messages) {
    const totalChars = messages.reduce((sum, m) => sum + (m.content?.length ?? 0), 0);
    return Math.max(1, Math.ceil(totalChars / 4));
}
function extractWorkspaceKey(req) {
    const workspace = req.headers['x-openrouter-workspace'];
    if (typeof workspace === 'string' && workspace.trim())
        return workspace.trim();
    const auth = req.headers.authorization;
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
        const token = auth.slice(7).trim();
        if (token)
            return `key:${token.slice(-8)}`;
    }
    return 'default';
}
/**
 * Creates the OpenAI-compatible HTTP gateway supporting `/v1/chat/completions`,
 * `/v1/pipelines/run`, and `/v1/spend/summary`.
 */
export function createGatewayServer(options = {}) {
    const upstreamBaseUrl = (options.upstreamBaseUrl ??
        process.env.OPENROUTER_BASE_URL ??
        'https://openrouter.ai/api/v1').replace(/\/$/, '');
    const spendGuard = options.spendGuard ?? new SpendGuard();
    const pipelinesCwd = options.pipelinesCwd ?? process.cwd();
    return createServer(async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        // CORS headers for local developer tools
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-OpenRouter-Workspace, X-OpenRouter-No-Downgrade, X-OpenRouter-Route-Rule-Id, X-OpenRouter-Route-Reason');
        res.setHeader('Access-Control-Expose-Headers', 'X-OpenRouter-Downgraded, X-OpenRouter-Original-Model, X-OpenRouter-Effective-Model, X-OpenRouter-Downgrade-Reason');
        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }
        if (req.method === 'GET' && url.pathname === '/health') {
            sendJson(res, 200, { status: 'ok' });
            return;
        }
        if (req.method === 'GET' && url.pathname === '/v1/spend/summary') {
            const workspaceKey = extractWorkspaceKey(req);
            sendJson(res, 200, spendGuard.getSummary(workspaceKey));
            return;
        }
        if (req.method === 'POST' && url.pathname === '/v1/pipelines/run') {
            try {
                const body = await readJsonBody(req);
                if (!body.name) {
                    sendJson(res, 400, { error: { message: 'Missing required field "name"' } });
                    return;
                }
                const loaded = await loadPipeline(body.name, { cwd: pipelinesCwd, ref: body.ref });
                const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
                const invoker = async (stepReq) => {
                    const upstreamRes = await fetch(`${upstreamBaseUrl}/chat/completions`, {
                        method: 'POST',
                        headers: {
                            ...(authHeader ? { Authorization: authHeader } : {}),
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            model: stepReq.model,
                            temperature: stepReq.temperature,
                            max_tokens: stepReq.maxTokens,
                            ...(stepReq.outputFormat === 'json'
                                ? { response_format: { type: 'json_object' } }
                                : {}),
                            messages: [
                                ...(stepReq.system ? [{ role: 'system', content: stepReq.system }] : []),
                                { role: 'user', content: stepReq.prompt },
                            ],
                        }),
                    });
                    if (!upstreamRes.ok) {
                        throw new Error(`Upstream ${upstreamRes.status}: ${(await upstreamRes.text()).slice(0, 200)}`);
                    }
                    const json = (await upstreamRes.json());
                    const promptTokens = json.usage?.prompt_tokens ?? 0;
                    const completionTokens = json.usage?.completion_tokens ?? 0;
                    const costUsd = json.usage?.cost ?? estimateCostUsd(stepReq.model, promptTokens, completionTokens);
                    return {
                        content: json.choices?.[0]?.message?.content ?? '',
                        promptTokens,
                        completionTokens,
                        costUsd,
                    };
                };
                const result = await executePipeline(loaded.definition, loaded.contentHash, body.inputs ?? {}, {
                    dryRun: body.dryRun,
                    gitRef: loaded.gitRef,
                    invoker: body.dryRun ? undefined : invoker,
                });
                sendJson(res, 200, result);
            }
            catch (err) {
                sendJson(res, 400, {
                    error: { message: err instanceof Error ? err.message : 'Pipeline execution failed' },
                });
            }
            return;
        }
        if (req.method === 'POST' && url.pathname === '/v1/chat/completions') {
            const workspaceKey = extractWorkspaceKey(req);
            const optOutDowngrade = req.headers['x-openrouter-no-downgrade'] === 'true';
            let payload;
            try {
                payload = await readJsonBody(req);
            }
            catch {
                sendJson(res, 400, { error: { message: 'Invalid JSON request body' } });
                return;
            }
            if (!payload.model || !Array.isArray(payload.messages)) {
                sendJson(res, 400, { error: { message: 'model and messages[] are required' } });
                return;
            }
            const estimatedPrompt = estimatePromptTokens(payload.messages);
            const maxTokens = payload.max_tokens ?? 1024;
            let reservation;
            try {
                reservation = spendGuard.reserve({
                    workspaceKey,
                    model: payload.model,
                    estimatedPromptTokens: estimatedPrompt,
                    maxTokens,
                    optOutDowngrade,
                });
            }
            catch (err) {
                if (err instanceof BudgetExceededError) {
                    sendJson(res, 402, { error: { message: err.message, code: 'budget_exceeded' } }, buildDowngradeHeaders({
                        downgraded: false,
                        originalModel: err.originalModel,
                        effectiveModel: err.originalModel,
                        downgradeReason: 'budget-exceeded',
                    }));
                    return;
                }
                throw err;
            }
            let effectiveModel = reservation.effectiveModel;
            let downgraded = reservation.downgraded;
            let downgradeReason = reservation.downgradeReason;
            const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
            const chain = spendGuard.getSummary(workspaceKey).budget.downgradeChain;
            try {
                let upstreamRes = null;
                let lastStatus = 500;
                let attempts = 0;
                while (attempts < 3) {
                    attempts += 1;
                    const forwardHeaders = {
                        'Content-Type': 'application/json',
                        ...(authHeader ? { Authorization: authHeader } : {}),
                    };
                    const routeRuleId = req.headers['x-openrouter-route-rule-id'];
                    const routeReason = req.headers['x-openrouter-route-reason'];
                    if (typeof routeRuleId === 'string')
                        forwardHeaders['X-OpenRouter-Route-Rule-Id'] = routeRuleId;
                    if (typeof routeReason === 'string')
                        forwardHeaders['X-OpenRouter-Route-Reason'] = routeReason;
                    const outgoingBody = payload.stream
                        ? {
                            ...payload,
                            model: effectiveModel,
                            stream_options: payload.stream_options ?? { include_usage: true },
                        }
                        : { ...payload, model: effectiveModel };
                    const resTry = await fetch(`${upstreamBaseUrl}/chat/completions`, {
                        method: 'POST',
                        headers: forwardHeaders,
                        body: JSON.stringify(outgoingBody),
                    });
                    if (resTry.ok) {
                        upstreamRes = resTry;
                        break;
                    }
                    lastStatus = resTry.status;
                    const isRetryableUpstream = lastStatus === 429 || lastStatus >= 500;
                    if (!isRetryableUpstream || optOutDowngrade) {
                        const errText = await resTry.text();
                        spendGuard.release(reservation.reservationId);
                        res.writeHead(lastStatus, {
                            'Content-Type': 'application/json',
                            ...buildDowngradeHeaders({
                                downgraded,
                                originalModel: payload.model,
                                effectiveModel,
                                downgradeReason,
                            }),
                        });
                        res.end(errText);
                        return;
                    }
                    const nextCheaper = getNextDowngradeModel(effectiveModel, chain);
                    if (!nextCheaper) {
                        const errText = await resTry.text();
                        spendGuard.release(reservation.reservationId);
                        res.writeHead(lastStatus, { 'Content-Type': 'application/json' });
                        res.end(errText);
                        return;
                    }
                    effectiveModel = nextCheaper;
                    downgraded = true;
                    downgradeReason = `upstream-${lastStatus}`;
                }
                if (!upstreamRes) {
                    spendGuard.release(reservation.reservationId);
                    sendJson(res, lastStatus, { error: { message: 'All upstream models failed' } });
                    return;
                }
                const transparencyHeaders = buildDowngradeHeaders({
                    downgraded,
                    originalModel: payload.model,
                    effectiveModel,
                    downgradeReason,
                });
                if (payload.stream && upstreamRes.body) {
                    res.writeHead(200, {
                        'Content-Type': 'text/event-stream; charset=utf-8',
                        'Cache-Control': 'no-cache',
                        Connection: 'keep-alive',
                        ...transparencyHeaders,
                    });
                    const reader = upstreamRes.body.getReader();
                    let streamedChars = 0;
                    let sseBuffer = '';
                    let exactUsage = null;
                    const decoder = new TextDecoder();
                    try {
                        while (true) {
                            const { value, done } = await reader.read();
                            if (done)
                                break;
                            const chunkText = decoder.decode(value, { stream: true });
                            streamedChars += chunkText.length;
                            sseBuffer += chunkText;
                            const lines = sseBuffer.split('\n');
                            sseBuffer = lines.pop() ?? '';
                            for (const line of lines) {
                                const trimmed = line.trim();
                                if (!trimmed.startsWith('data:'))
                                    continue;
                                const dataStr = trimmed.slice(5).trim();
                                if (!dataStr || dataStr === '[DONE]')
                                    continue;
                                try {
                                    const frame = JSON.parse(dataStr);
                                    if (frame.usage) {
                                        exactUsage = frame.usage;
                                    }
                                }
                                catch {
                                    // Ignore partial SSE JSON frame
                                }
                            }
                            res.write(value);
                        }
                        if (sseBuffer.trim().startsWith('data:')) {
                            const dataStr = sseBuffer.trim().slice(5).trim();
                            if (dataStr && dataStr !== '[DONE]') {
                                try {
                                    const frame = JSON.parse(dataStr);
                                    if (frame.usage)
                                        exactUsage = frame.usage;
                                }
                                catch {
                                    // Ignore incomplete trailing SSE frame
                                }
                            }
                        }
                    }
                    finally {
                        res.end();
                        const approxCompletion = Math.max(1, Math.ceil(streamedChars / 16));
                        spendGuard.reconcile({
                            reservationId: reservation.reservationId,
                            actualModel: effectiveModel,
                            promptTokens: exactUsage?.prompt_tokens ?? estimatedPrompt,
                            completionTokens: exactUsage?.completion_tokens ?? approxCompletion,
                            actualCostUsd: exactUsage?.cost,
                        });
                    }
                    return;
                }
                const data = (await upstreamRes.json());
                spendGuard.reconcile({
                    reservationId: reservation.reservationId,
                    actualModel: effectiveModel,
                    promptTokens: data.usage?.prompt_tokens ?? estimatedPrompt,
                    completionTokens: data.usage?.completion_tokens ?? 0,
                    actualCostUsd: data.usage?.cost,
                });
                sendJson(res, 200, data, transparencyHeaders);
            }
            catch (err) {
                spendGuard.release(reservation.reservationId);
                sendJson(res, 502, {
                    error: { message: err instanceof Error ? err.message : 'Gateway forwarding error' },
                });
            }
            return;
        }
        sendJson(res, 404, { error: { message: `Route not found: ${req.method} ${url.pathname}` } });
    });
}
// Start standalone server only when executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
    const port = Number(process.env.PORT ?? 8787);
    const ledgerPath = process.env.OPENROUTER_SPEND_LEDGER_PATH;
    const pricingCatalog = new LivePricingCatalog();
    const bootstrap = async () => {
        const store = ledgerPath ? new JsonSpendStore(ledgerPath) : null;
        const initialLedger = store ? await store.load() : undefined;
        const spendGuard = new SpendGuard({
            initialLedger,
            onLedgerChange: store ? (ledger) => void store.save(ledger) : undefined,
        });
        // Hydrate live pricing from OpenRouter immediately and refresh every 15 minutes
        void pricingCatalog.refresh(true).then((map) => {
            spendGuard.updatePricing(map);
        });
        const refreshTimer = setInterval(() => {
            void pricingCatalog.refresh(true).then((map) => {
                spendGuard.updatePricing(map);
            });
        }, 15 * 60 * 1000);
        refreshTimer.unref();
        const server = createGatewayServer({ spendGuard });
        server.listen(port, () => {
            console.log(`[gateway] OpenRouter Hub gateway listening on http://localhost:${port}`);
        });
    };
    void bootstrap();
}
