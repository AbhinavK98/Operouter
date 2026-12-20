import * as assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { createGatewayServer } from '../server.js';
import { BudgetExceededError, buildDowngradeHeaders, estimateCostUsd, getNextDowngradeModel, SpendGuard, } from '../spend/guard.js';
import { JsonSpendStore } from '../spend/persistence.js';
import { parseModelPricingPayload } from '../spend/pricing.js';
function startServer(server) {
    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            if (addr && typeof addr === 'object') {
                resolve(`http://127.0.0.1:${addr.port}`);
            }
        });
    });
}
function stopServer(server) {
    return new Promise((resolve) => server.close(() => resolve()));
}
describe('spend guard & gateway', () => {
    it('atomically reserves worst-case cost and releases unused reservation on reconcile', () => {
        const guard = new SpendGuard({
            budget: { sessionUsd: 1.0, dailyUsd: 5.0, monthlyUsd: 10.0, warningPct: 80, hardPct: 100 },
        });
        const r1 = guard.reserve({
            workspaceKey: 'ws1',
            model: 'openai/gpt-4o',
            estimatedPromptTokens: 10_000,
            maxTokens: 10_000,
        });
        assert.equal(r1.downgraded, false);
        assert.equal(guard.getSummary('ws1').reservedUsd, r1.reservedUsd);
        // Actual usage is far smaller than worst-case reservation
        guard.reconcile({
            reservationId: r1.reservationId,
            promptTokens: 1_000,
            completionTokens: 200,
        });
        const after = guard.getSummary('ws1');
        assert.equal(after.reservedUsd, 0);
        assert.equal(after.sessionUsd, estimateCostUsd('openai/gpt-4o', 1_000, 200));
        assert.ok(after.byModel['openai/gpt-4o'] > 0);
    });
    it('prevents concurrent over-commitment via active reservations', () => {
        const guard = new SpendGuard({
            budget: { sessionUsd: 0.2, dailyUsd: 1.0, monthlyUsd: 5.0, warningPct: 80, hardPct: 100 },
        });
        // Reserve ~$0.18 on flagship (worst-case: 10k in * $3 + 10k out * $15 = $0.18)
        const r1 = guard.reserve({
            workspaceKey: 'ws-conc',
            model: 'anthropic/claude-3.7-sonnet',
            estimatedPromptTokens: 10_000,
            maxTokens: 10_000,
            optOutDowngrade: true,
        });
        assert.equal(r1.effectiveModel, 'anthropic/claude-3.7-sonnet');
        // Second concurrent request with optOutDowngrade MUST fail hard threshold
        assert.throws(() => guard.reserve({
            workspaceKey: 'ws-conc',
            model: 'anthropic/claude-3.7-sonnet',
            estimatedPromptTokens: 10_000,
            maxTokens: 10_000,
            optOutDowngrade: true,
        }), BudgetExceededError);
        guard.release(r1.reservationId);
        assert.equal(guard.getSummary('ws-conc').reservedUsd, 0);
    });
    it('walks downgrade chain automatically when crossing soft threshold (>=80%)', () => {
        const guard = new SpendGuard({
            budget: { sessionUsd: 0.2, dailyUsd: 1.0, monthlyUsd: 5.0, warningPct: 80, hardPct: 100 },
        });
        // Worst-case sonnet = $0.18 >= 80% of $0.20 ($0.16) -> downgrades to cheaper model
        const res = guard.reserve({
            workspaceKey: 'ws-down',
            model: 'anthropic/claude-3.7-sonnet',
            estimatedPromptTokens: 10_000,
            maxTokens: 10_000,
        });
        assert.equal(res.downgraded, true);
        assert.equal(res.originalModel, 'anthropic/claude-3.7-sonnet');
        assert.notEqual(res.effectiveModel, 'anthropic/claude-3.7-sonnet');
        assert.equal(res.downgradeReason, 'soft-budget-threshold');
        assert.equal(getNextDowngradeModel('anthropic/claude-3.7-sonnet', guard.getSummary('ws-down').budget.downgradeChain), 'openai/gpt-4o');
        const headers = buildDowngradeHeaders(res);
        assert.equal(headers['X-OpenRouter-Downgraded'], 'true');
        assert.equal(headers['X-OpenRouter-Original-Model'], 'anthropic/claude-3.7-sonnet');
    });
    it('expires rolling daily and monthly windows cleanly', () => {
        let fakeNow = 1_700_000_000_000;
        const guard = new SpendGuard({
            budget: { sessionUsd: 100, dailyUsd: 100, monthlyUsd: 100 },
            nowFn: () => fakeNow,
        });
        const r1 = guard.reserve({
            workspaceKey: 'ws-time',
            model: 'openai/gpt-4o-mini',
            estimatedPromptTokens: 1000,
            maxTokens: 1000,
        });
        guard.reconcile({ reservationId: r1.reservationId, actualCostUsd: 0.5, promptTokens: 100, completionTokens: 100 });
        fakeNow += 2 * 24 * 60 * 60 * 1000; // +2 days
        const afterTwoDays = guard.getSummary('ws-time');
        assert.equal(afterTwoDays.dailyUsd, 0);
        assert.equal(afterTwoDays.monthlyUsd, 0.5);
        fakeNow += 32 * 24 * 60 * 60 * 1000; // +34 days total
        const afterMonth = guard.getSummary('ws-time');
        assert.equal(afterMonth.monthlyUsd, 0);
    });
    it('downgrades automatically on upstream 429 and emits transparency headers', async () => {
        const requestedModels = [];
        const mockUpstream = createServer(async (req, res) => {
            const chunks = [];
            for await (const c of req)
                chunks.push(c);
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            requestedModels.push(body.model);
            if (body.model === 'anthropic/claude-3.7-sonnet') {
                res.writeHead(429, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: { message: 'rate limit' } }));
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                id: 'chatcmpl-test',
                choices: [{ message: { role: 'assistant', content: 'ok' } }],
                usage: { prompt_tokens: 100, completion_tokens: 20, cost: 0.001 },
            }));
        });
        const upstreamUrl = await startServer(mockUpstream);
        const gateway = createGatewayServer({ upstreamBaseUrl: upstreamUrl });
        const gatewayUrl = await startServer(gateway);
        try {
            const response = await fetch(`${gatewayUrl}/v1/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-OpenRouter-Workspace': 'ws-http',
                },
                body: JSON.stringify({
                    model: 'anthropic/claude-3.7-sonnet',
                    messages: [{ role: 'user', content: 'Hello' }],
                    max_tokens: 100,
                }),
            });
            assert.equal(response.status, 200);
            assert.equal(response.headers.get('x-openrouter-downgraded'), 'true');
            assert.equal(response.headers.get('x-openrouter-original-model'), 'anthropic/claude-3.7-sonnet');
            assert.equal(response.headers.get('x-openrouter-effective-model'), 'openai/gpt-4o');
            assert.equal(response.headers.get('x-openrouter-downgrade-reason'), 'upstream-429');
            assert.deepEqual(requestedModels, ['anthropic/claude-3.7-sonnet', 'openai/gpt-4o']);
            const summaryRes = await fetch(`${gatewayUrl}/v1/spend/summary`, {
                headers: { 'X-OpenRouter-Workspace': 'ws-http' },
            });
            const summary = (await summaryRes.json());
            assert.equal(summary.sessionUsd, 0.001);
            assert.equal(summary.byModel['openai/gpt-4o'], 0.001);
        }
        finally {
            await stopServer(gateway);
            await stopServer(mockUpstream);
        }
    });
    it('persists spend ledger across SpendGuard instances via JsonSpendStore', async () => {
        const dir = await mkdtemp(path.join(tmpdir(), 'or-spend-store-'));
        try {
            const storePath = path.join(dir, 'ledger.json');
            const store = new JsonSpendStore(storePath);
            const writes = [];
            const g1 = new SpendGuard({
                onLedgerChange: (ledger) => {
                    writes.push(store.save(ledger));
                },
            });
            const r1 = g1.reserve({
                workspaceKey: 'ws-persist',
                model: 'openai/gpt-4o-mini',
                estimatedPromptTokens: 500,
                maxTokens: 500,
            });
            g1.reconcile({
                reservationId: r1.reservationId,
                promptTokens: 200,
                completionTokens: 100,
                actualCostUsd: 0.0123,
            });
            await Promise.all(writes);
            const loaded = await store.load();
            const g2 = new SpendGuard({ initialLedger: loaded });
            assert.equal(g2.getSummary('ws-persist').monthlyUsd, 0.0123);
        }
        finally {
            await rm(dir, { recursive: true, force: true });
        }
    });
    it('normalizes live catalog pricing payloads and updates SpendGuard pricing', () => {
        const map = parseModelPricingPayload({
            data: [
                {
                    id: 'custom/super-model',
                    pricing: { prompt: '0.000005', completion: '0.00002' },
                },
            ],
        });
        assert.deepEqual(map['custom/super-model'], {
            promptPerMillion: 5,
            completionPerMillion: 20,
        });
        const guard = new SpendGuard();
        guard.updatePricing(map);
        const r = guard.reserve({
            workspaceKey: 'ws-price',
            model: 'custom/super-model',
            estimatedPromptTokens: 100_000,
            maxTokens: 0,
        });
        assert.equal(r.reservedUsd, 0.5);
    });
    it('requests stream_options.include_usage and reconciles exact SSE usage chunk', async () => {
        let sawIncludeUsage = false;
        const mockUpstream = createServer(async (req, res) => {
            const chunks = [];
            for await (const c of req)
                chunks.push(c);
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            sawIncludeUsage = Boolean(body.stream_options?.include_usage);
            res.writeHead(200, { 'Content-Type': 'text/event-stream' });
            res.write('data: {"choices":[{"delta":{"content":"hi"}}]}\n\n');
            res.write('data: {"usage":{"prompt_tokens":120,"completion_tokens":30,"cost":0.0042}}\n\n');
            res.write('data: [DONE]\n\n');
            res.end();
        });
        const upstreamUrl = await startServer(mockUpstream);
        const gateway = createGatewayServer({ upstreamBaseUrl: upstreamUrl });
        const gatewayUrl = await startServer(gateway);
        try {
            const response = await fetch(`${gatewayUrl}/v1/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-OpenRouter-Workspace': 'ws-sse',
                },
                body: JSON.stringify({
                    model: 'openai/gpt-4o-mini',
                    stream: true,
                    messages: [{ role: 'user', content: 'hi' }],
                }),
            });
            await response.text();
            assert.equal(response.status, 200);
            assert.equal(sawIncludeUsage, true);
            const summaryRes = await fetch(`${gatewayUrl}/v1/spend/summary`, {
                headers: { 'X-OpenRouter-Workspace': 'ws-sse' },
            });
            const summary = (await summaryRes.json());
            assert.equal(summary.sessionUsd, 0.0042);
        }
        finally {
            await stopServer(gateway);
            await stopServer(mockUpstream);
        }
    });
});
