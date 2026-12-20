import * as assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { promisify } from 'node:util';
import { executePipeline, interpolateTemplate, MissingTemplateVariableError, PipelineCycleError, topologicalSortSteps, } from '../pipelines/engine.js';
import { loadPipelineFromDisk, loadPipelineFromGitRef } from '../pipelines/loader.js';
import { parseAndValidatePipelineYaml, validateAgainstJsonSchema } from '../pipelines/schema.js';
const execFileAsync = promisify(execFile);
const SAMPLE_PIPELINE_YAML = `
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
    prompt: "Review summary: {{steps.summarize.output}}"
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
`;
describe('YAML prompt pipelines', () => {
    it('parses and validates a strict YAML pipeline definition', () => {
        const def = parseAndValidatePipelineYaml(SAMPLE_PIPELINE_YAML);
        assert.equal(def.id, 'pr-review');
        assert.equal(def.steps.length, 2);
        assert.equal(def.steps[1].outputFormat, 'json');
    });
    it('rejects duplicate step IDs and unknown dependsOn references', () => {
        assert.throws(() => parseAndValidatePipelineYaml(`
id: bad-dup
version: "1"
steps:
  - id: a
    model: m1
    prompt: hi
  - id: a
    model: m2
    prompt: hi
`), /Duplicate step id/);
        assert.throws(() => parseAndValidatePipelineYaml(`
id: bad-dep
version: "1"
steps:
  - id: a
    model: m1
    prompt: hi
    dependsOn: [ghost]
`), /unknown step "ghost"/);
    });
    it('detects cycles in topological sort cleanly', () => {
        const def = parseAndValidatePipelineYaml(`
id: cycle-test
version: "1"
steps:
  - id: a
    model: m1
    prompt: p
    dependsOn: [b]
  - id: b
    model: m2
    prompt: p
    dependsOn: [a]
`);
        assert.throws(() => topologicalSortSteps(def.steps), (err) => {
            assert.ok(err instanceof PipelineCycleError);
            assert.deepEqual(err.cycleSteps.sort(), ['a', 'b']);
            return true;
        });
    });
    it('interpolates templates safely and rejects missing or prototype keys', () => {
        const scope = {
            inputs: { name: 'Alice', count: 3 },
            steps: { s1: { output: { ok: true } } },
        };
        assert.equal(interpolateTemplate('Hello {{inputs.name}} ({{inputs.count}}): {{steps.s1.output}}', scope), 'Hello Alice (3): {"ok":true}');
        assert.throws(() => interpolateTemplate('{{inputs.missing}}', scope), MissingTemplateVariableError);
        assert.throws(() => interpolateTemplate('{{inputs.__proto__}}', scope), MissingTemplateVariableError);
        assert.throws(() => interpolateTemplate('{{steps.s1.constructor}}', scope), MissingTemplateVariableError);
    });
    it('validates JSON schema constraints accurately', () => {
        const schema = {
            type: 'object',
            required: ['score'],
            properties: {
                score: { type: 'integer', minimum: 1, maximum: 5 },
            },
            additionalProperties: false,
        };
        assert.deepEqual(validateAgainstJsonSchema({ score: 4 }, schema), []);
        assert.ok(validateAgainstJsonSchema({ score: 9 }, schema).length > 0);
        assert.ok(validateAgainstJsonSchema({ score: 2, extra: true }, schema).length > 0);
    });
    it('walks fallbacks on transient errors and executes bounded JSON repair retry', async () => {
        const def = parseAndValidatePipelineYaml(SAMPLE_PIPELINE_YAML);
        const seenModels = [];
        const mockInvoker = async (req) => {
            seenModels.push(req.model);
            // Force transient 429 on summarize primary model so fallback runs
            if (req.model === 'openai/gpt-4o-mini') {
                throw new Error('Upstream 429 rate limited');
            }
            if (req.model === 'deepseek/deepseek-chat') {
                return {
                    content: 'Refactored auth token refresh.',
                    promptTokens: 50,
                    completionTokens: 12,
                    costUsd: 0.0002,
                };
            }
            // Return invalid JSON on first critique attempt, valid JSON on repair retry
            if (req.prompt.includes('Previous output:')) {
                return {
                    content: JSON.stringify({ severity: 'medium', issues: ['Missing timeout'] }),
                    promptTokens: 80,
                    completionTokens: 20,
                    costUsd: 0.0005,
                };
            }
            return {
                content: '{"severity":"invalid-enum"}',
                promptTokens: 60,
                completionTokens: 10,
                costUsd: 0.0003,
            };
        };
        const result = await executePipeline(def, 'abc123', { diff: '+const a = 1;' }, {
            invoker: mockInvoker,
            maxTransientRetriesPerModel: 0,
        });
        assert.equal(result.contentHash, 'abc123');
        assert.deepEqual(result.executionOrder, ['summarize', 'critique']);
        assert.equal(result.steps[0].modelUsed, 'deepseek/deepseek-chat');
        assert.equal(result.steps[0].usedFallback, true);
        assert.equal(result.steps[1].repaired, true);
        assert.deepEqual(result.steps[1].output, {
            severity: 'medium',
            issues: ['Missing timeout'],
        });
        assert.equal(result.totalPromptTokens, 190);
        assert.equal(result.totalCompletionTokens, 42);
        assert.equal(result.totalCostUsd, 0.001);
        assert.deepEqual(seenModels, [
            'openai/gpt-4o-mini',
            'deepseek/deepseek-chat',
            'anthropic/claude-3.7-sonnet',
            'anthropic/claude-3.7-sonnet',
        ]);
    });
    it('supports dry-run mode without invoking upstream models', async () => {
        const def = parseAndValidatePipelineYaml(SAMPLE_PIPELINE_YAML);
        const result = await executePipeline(def, 'hash-dry', { diff: 'diff --git a b' }, {
            dryRun: true,
        });
        assert.equal(result.dryRun, true);
        assert.equal(result.steps[0].promptRendered, 'Summarize diff (standard): diff --git a b');
        assert.equal(result.steps[1].promptRendered, 'Review summary: [dry-run:summarize]');
    });
    it('loads pipelines from disk and from a Git ref via read-only git show', async () => {
        const tempDir = await mkdtemp(path.join(tmpdir(), 'or-pipeline-test-'));
        try {
            const pipelinesDir = path.join(tempDir, '.openrouter', 'pipelines');
            await mkdir(pipelinesDir, { recursive: true });
            await writeFile(path.join(pipelinesDir, 'pr-review.yaml'), SAMPLE_PIPELINE_YAML, 'utf8');
            await execFileAsync('git', ['init'], { cwd: tempDir });
            await execFileAsync('git', ['config', 'user.email', 'test@example.com'], { cwd: tempDir });
            await execFileAsync('git', ['config', 'user.name', 'Test'], { cwd: tempDir });
            await execFileAsync('git', ['add', '.'], { cwd: tempDir });
            await execFileAsync('git', ['commit', '-m', 'add pipeline'], { cwd: tempDir });
            const fromDisk = await loadPipelineFromDisk('pr-review', tempDir);
            const fromGit = await loadPipelineFromGitRef('pr-review', 'HEAD', tempDir);
            assert.equal(fromDisk.contentHash, fromGit.contentHash);
            assert.equal(fromGit.gitRef, 'HEAD');
            assert.equal(fromGit.definition.id, 'pr-review');
            await assert.rejects(() => loadPipelineFromGitRef('pr-review', '--evil', tempDir), /Invalid Git ref/);
        }
        finally {
            await rm(tempDir, { recursive: true, force: true });
        }
    });
});
