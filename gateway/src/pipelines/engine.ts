import {
  validateAgainstJsonSchema,
  type PipelineDefinition,
  type PipelineStep,
} from './schema.js';

export class PipelineCycleError extends Error {
  public readonly cycleSteps: string[];
  constructor(cycleSteps: string[]) {
    super(`Cycle detected in pipeline DAG involving steps: ${cycleSteps.join(', ')}`);
    this.name = 'PipelineCycleError';
    this.cycleSteps = cycleSteps;
  }
}

export class MissingTemplateVariableError extends Error {
  public readonly variablePath: string;
  constructor(variablePath: string) {
    super(`Missing or forbidden template variable "{{${variablePath}}}"`);
    this.name = 'MissingTemplateVariableError';
    this.variablePath = variablePath;
  }
}

export interface StepCompletionRequest {
  model: string;
  system?: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  outputFormat: 'text' | 'json';
}

export interface StepCompletionResponse {
  content: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
}

export type StepInvoker = (req: StepCompletionRequest) => Promise<StepCompletionResponse>;

export interface StepExecutionResult {
  id: string;
  modelUsed: string;
  usedFallback: boolean;
  repaired: boolean;
  attempts: number;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  promptRendered: string;
  output: unknown;
}

export interface PipelineRunResult {
  pipelineId: string;
  version: string;
  contentHash: string;
  gitRef?: string;
  dryRun: boolean;
  inputs: Record<string, unknown>;
  executionOrder: string[];
  totalLatencyMs: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalCostUsd: number;
  steps: StepExecutionResult[];
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const TEMPLATE_TOKEN_RE = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;

/**
 * Resolves pipeline step execution order via Kahn's topological sort algorithm.
 * Throws `PipelineCycleError` if the graph contains a cycle.
 */
export function topologicalSortSteps(steps: readonly PipelineStep[]): PipelineStep[] {
  const byId = new Map<string, PipelineStep>();
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const step of steps) {
    byId.set(step.id, step);
    inDegree.set(step.id, step.dependsOn.length);
    dependents.set(step.id, []);
  }

  for (const step of steps) {
    for (const dep of step.dependsOn) {
      if (!byId.has(dep)) {
        throw new Error(`Step "${step.id}" references unknown dependency "${dep}"`);
      }
      dependents.get(dep)!.push(step.id);
    }
  }

  const queue: string[] = [];
  for (const step of steps) {
    if (inDegree.get(step.id) === 0) queue.push(step.id);
  }

  const ordered: PipelineStep[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    ordered.push(byId.get(id)!);
    for (const nextId of dependents.get(id) ?? []) {
      const nextDeg = (inDegree.get(nextId) ?? 0) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg === 0) queue.push(nextId);
    }
  }

  if (ordered.length !== steps.length) {
    const remaining = steps.filter((s) => (inDegree.get(s.id) ?? 0) > 0).map((s) => s.id);
    throw new PipelineCycleError(remaining);
  }

  return ordered;
}

/**
 * Strictly and safely interpolates `{{inputs.foo}}` and `{{steps.bar.output}}`
 * placeholders using own-property lookup only. Rejects prototype keys and
 * missing variables—never uses `eval` or arbitrary code execution.
 */
export function interpolateTemplate(
  template: string,
  scope: { inputs: Record<string, unknown>; steps: Record<string, { output: unknown }> },
): string {
  return template.replace(TEMPLATE_TOKEN_RE, (_match, rawPath: string) => {
    const segments = rawPath.split('.');
    if (segments.length < 2) {
      throw new MissingTemplateVariableError(rawPath);
    }

    for (const seg of segments) {
      if (FORBIDDEN_KEYS.has(seg)) {
        throw new MissingTemplateVariableError(rawPath);
      }
    }

    let current: unknown = scope;
    for (const seg of segments) {
      if (typeof current !== 'object' || current === null) {
        throw new MissingTemplateVariableError(rawPath);
      }
      const record = current as Record<string, unknown>;
      if (!Object.prototype.hasOwnProperty.call(record, seg)) {
        throw new MissingTemplateVariableError(rawPath);
      }
      current = record[seg];
    }

    if (current === undefined) {
      throw new MissingTemplateVariableError(rawPath);
    }
    if (typeof current === 'string') return current;
    if (typeof current === 'number' || typeof current === 'boolean') return String(current);
    return JSON.stringify(current);
  });
}

function resolveAndValidateInputs(
  pipeline: PipelineDefinition,
  rawInputs: Record<string, unknown>,
): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};

  for (const [name, def] of Object.entries(pipeline.inputs)) {
    const hasProvided = Object.prototype.hasOwnProperty.call(rawInputs, name);
    let value = hasProvided ? rawInputs[name] : def.default;

    if (value === undefined) {
      if (def.required !== false) {
        throw new Error(`Missing required pipeline input "${name}"`);
      }
      continue;
    }

    if (def.type === 'number' && typeof value === 'string') {
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) {
        throw new Error(`Input "${name}" must be a valid number`);
      }
      value = parsed;
    } else if (def.type === 'boolean' && typeof value === 'string') {
      if (value === 'true') value = true;
      else if (value === 'false') value = false;
      else throw new Error(`Input "${name}" must be "true" or "false"`);
    } else if (def.type === 'json' && typeof value === 'string') {
      value = JSON.parse(value) as unknown;
    }

    if (def.type === 'string' && typeof value !== 'string') {
      throw new Error(`Input "${name}" must be a string`);
    }
    if (def.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) {
      throw new Error(`Input "${name}" must be a number`);
    }
    if (def.type === 'boolean' && typeof value !== 'boolean') {
      throw new Error(`Input "${name}" must be a boolean`);
    }

    resolved[name] = value;
  }

  return resolved;
}

function isTransientError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('timeout') ||
    msg.includes('network')
  );
}

function parseJsonResponse(content: string): unknown {
  const trimmed = content.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate) as unknown;
}

/**
 * Executes a validated YAML pipeline using topological DAG order, strict safe
 * interpolation, transient retry + fallback walking, and one bounded JSON repair retry.
 */
export async function executePipeline(
  pipeline: PipelineDefinition,
  contentHash: string,
  rawInputs: Record<string, unknown>,
  options: {
    dryRun?: boolean;
    gitRef?: string;
    invoker?: StepInvoker;
    maxTransientRetriesPerModel?: number;
  } = {},
): Promise<PipelineRunResult> {
  const startedAt = Date.now();
  const orderedSteps = topologicalSortSteps(pipeline.steps);
  const resolvedInputs = resolveAndValidateInputs(pipeline, rawInputs);
  const stepScope: Record<string, { output: unknown }> = {};
  const results: StepExecutionResult[] = [];

  const retriesPerModel = options.maxTransientRetriesPerModel ?? 1;

  for (const step of orderedSteps) {
    const scope = { inputs: resolvedInputs, steps: stepScope };
    const renderedPrompt = interpolateTemplate(step.prompt, scope);
    const renderedSystem = step.system ? interpolateTemplate(step.system, scope) : undefined;

    if (options.dryRun) {
      const placeholder = `[dry-run:${step.id}]`;
      stepScope[step.id] = { output: placeholder };
      results.push({
        id: step.id,
        modelUsed: step.model,
        usedFallback: false,
        repaired: false,
        attempts: 0,
        latencyMs: 0,
        promptTokens: 0,
        completionTokens: 0,
        costUsd: 0,
        promptRendered: renderedPrompt,
        output: placeholder,
      });
      continue;
    }

    if (!options.invoker) {
      throw new Error('Pipeline invoker is required when dryRun is false');
    }

    const stepStart = Date.now();
    const candidateModels = [step.model, ...step.fallbacks];
    let lastError: Error | null = null;
    let completion: StepCompletionResponse | null = null;
    let modelUsed = step.model;
    let usedFallback = false;
    let attempts = 0;

    for (let mIdx = 0; mIdx < candidateModels.length; mIdx += 1) {
      const model = candidateModels[mIdx];
      for (let retry = 0; retry <= retriesPerModel; retry += 1) {
        attempts += 1;
        try {
          completion = await options.invoker({
            model,
            system: renderedSystem,
            prompt: renderedPrompt,
            temperature: step.temperature,
            maxTokens: step.maxTokens,
            outputFormat: step.outputFormat,
          });
          modelUsed = model;
          usedFallback = mIdx > 0;
          break;
        } catch (err) {
          lastError = err instanceof Error ? err : new Error(String(err));
          if (!isTransientError(err) || retry === retriesPerModel) {
            break;
          }
        }
      }
      if (completion) break;
    }

    if (!completion) {
      throw new Error(
        `Step "${step.id}" failed across all models (${candidateModels.join(', ')}): ${lastError?.message ?? 'Unknown error'}`,
      );
    }

    let promptTokens = completion.promptTokens;
    let completionTokens = completion.completionTokens;
    let costUsd = completion.costUsd;
    let repaired = false;
    let finalOutput: unknown = completion.content;

    if (step.outputFormat === 'json') {
      const validateOutput = (rawContent: string): { value?: unknown; errors: string[] } => {
        try {
          const parsed = parseJsonResponse(rawContent);
          if (!step.outputSchema) return { value: parsed, errors: [] };
          const schemaErrors = validateAgainstJsonSchema(parsed, step.outputSchema);
          return schemaErrors.length > 0 ? { errors: schemaErrors } : { value: parsed, errors: [] };
        } catch (err) {
          return {
            errors: [`Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`],
          };
        }
      };

      const check = validateOutput(completion.content);
      if (check.errors.length === 0) {
        finalOutput = check.value;
      } else {
        // One bounded repair retry for invalid JSON / schema mismatch
        attempts += 1;
        const repairPrompt = [
          'Your previous output did not satisfy the required JSON contract.',
          `Validation errors:\n- ${check.errors.join('\n- ')}`,
          `Previous output:\n${completion.content}`,
          'Return ONLY valid JSON that satisfies the schema, with no commentary.',
        ].join('\n\n');

        const repairedRes = await options.invoker({
          model: modelUsed,
          system: renderedSystem,
          prompt: repairPrompt,
          temperature: 0,
          maxTokens: step.maxTokens,
          outputFormat: 'json',
        });

        promptTokens += repairedRes.promptTokens;
        completionTokens += repairedRes.completionTokens;
        costUsd += repairedRes.costUsd;

        const retryCheck = validateOutput(repairedRes.content);
        if (retryCheck.errors.length > 0) {
          throw new Error(
            `Step "${step.id}" JSON validation failed after repair retry: ${retryCheck.errors.join('; ')}`,
          );
        }
        finalOutput = retryCheck.value;
        repaired = true;
      }
    }

    stepScope[step.id] = { output: finalOutput };
    results.push({
      id: step.id,
      modelUsed,
      usedFallback,
      repaired,
      attempts,
      latencyMs: Date.now() - stepStart,
      promptTokens,
      completionTokens,
      costUsd,
      promptRendered: renderedPrompt,
      output: finalOutput,
    });
  }

  return {
    pipelineId: pipeline.id,
    version: pipeline.version,
    contentHash,
    gitRef: options.gitRef,
    dryRun: Boolean(options.dryRun),
    inputs: resolvedInputs,
    executionOrder: orderedSteps.map((s) => s.id),
    totalLatencyMs: Date.now() - startedAt,
    totalPromptTokens: results.reduce((sum, r) => sum + r.promptTokens, 0),
    totalCompletionTokens: results.reduce((sum, r) => sum + r.completionTokens, 0),
    totalCostUsd: Number(results.reduce((sum, r) => sum + r.costUsd, 0).toFixed(8)),
    steps: results,
  };
}

