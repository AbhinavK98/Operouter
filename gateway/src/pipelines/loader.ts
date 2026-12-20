import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { parseAndValidatePipelineYaml, type PipelineDefinition } from './schema.js';

const execFileAsync = promisify(execFile);

const SAFE_NAME_RE = /^[a-zA-Z0-9._-]+$/;
const SAFE_GIT_REF_RE = /^[a-zA-Z0-9._/\-~^]+$/;

export interface LoadedPipeline {
  definition: PipelineDefinition;
  contentHash: string;
  source: string;
  gitRef?: string;
}

/**
 * Computes a deterministic SHA-256 hex digest of raw pipeline YAML bytes.
 */
export function computeContentHash(rawYaml: string): string {
  return createHash('sha256').update(rawYaml, 'utf8').digest('hex');
}

function normalizePipelineFileName(name: string): string {
  const base = name.endsWith('.yaml') || name.endsWith('.yml') ? name : `${name}.yaml`;
  if (!SAFE_NAME_RE.test(base) || base.includes('..')) {
    throw new Error(`Invalid pipeline name "${name}"`);
  }
  return base;
}

/**
 * Loads and validates a pipeline YAML file from `.openrouter/pipelines/<name>.yaml` on disk.
 */
export async function loadPipelineFromDisk(
  name: string,
  cwd = process.cwd(),
): Promise<LoadedPipeline> {
  const fileName = normalizePipelineFileName(name);
  const pipelinesDir = path.resolve(cwd, '.openrouter', 'pipelines');
  const fullPath = path.resolve(pipelinesDir, fileName);

  if (!fullPath.startsWith(pipelinesDir + path.sep)) {
    throw new Error(`Pipeline path traversal rejected for "${name}"`);
  }

  const rawYaml = await readFile(fullPath, 'utf8');
  return {
    definition: parseAndValidatePipelineYaml(rawYaml),
    contentHash: computeContentHash(rawYaml),
    source: fullPath,
  };
}

/**
 * Loads and validates a pipeline YAML file from a specific Git ref (branch, tag, or commit)
 * using read-only `git show` with strict argument validation (no shell interpolation).
 */
export async function loadPipelineFromGitRef(
  name: string,
  ref: string,
  cwd = process.cwd(),
): Promise<LoadedPipeline> {
  const fileName = normalizePipelineFileName(name);
  if (!SAFE_GIT_REF_RE.test(ref) || ref.startsWith('-') || ref.includes('..')) {
    throw new Error(`Invalid Git ref "${ref}"`);
  }

  const repoRelPath = `.openrouter/pipelines/${fileName}`;
  const { stdout } = await execFileAsync('git', ['show', `${ref}:${repoRelPath}`], {
    cwd,
    timeout: 5_000,
    maxBuffer: 2 * 1024 * 1024,
  });

  return {
    definition: parseAndValidatePipelineYaml(stdout),
    contentHash: computeContentHash(stdout),
    source: `${ref}:${repoRelPath}`,
    gitRef: ref,
  };
}

/**
 * Dispatches between Git ref loading and local disk loading.
 */
export async function loadPipeline(
  name: string,
  options: { cwd?: string; ref?: string } = {},
): Promise<LoadedPipeline> {
  if (options.ref) {
    return loadPipelineFromGitRef(name, options.ref, options.cwd);
  }
  return loadPipelineFromDisk(name, options.cwd);
}

