import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

export type JsonSchemaType = 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array' | 'null';

export interface SimpleJsonSchema {
  type?: JsonSchemaType | JsonSchemaType[];
  properties?: Record<string, SimpleJsonSchema>;
  required?: string[];
  items?: SimpleJsonSchema;
  enum?: readonly (string | number | boolean | null)[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  additionalProperties?: boolean;
}

const InputTypeSchema = z.enum(['string', 'number', 'boolean', 'json']);

export const PipelineInputDefSchema = z.object({
  type: InputTypeSchema,
  description: z.string().optional(),
  required: z.boolean().optional(),
  default: z.unknown().optional(),
});

export const SimpleJsonSchemaZod: z.ZodType<SimpleJsonSchema> = z.lazy(() =>
  z
    .object({
      type: z
        .union([
          z.enum(['string', 'number', 'integer', 'boolean', 'object', 'array', 'null']),
          z.array(z.enum(['string', 'number', 'integer', 'boolean', 'object', 'array', 'null'])),
        ])
        .optional(),
      properties: z.record(SimpleJsonSchemaZod).optional(),
      required: z.array(z.string()).optional(),
      items: SimpleJsonSchemaZod.optional(),
      enum: z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
      minimum: z.number().optional(),
      maximum: z.number().optional(),
      minLength: z.number().int().nonnegative().optional(),
      maxLength: z.number().int().nonnegative().optional(),
      additionalProperties: z.boolean().optional(),
    })
    .strict(),
);

export const PipelineStepSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/, 'Step id must match [a-zA-Z0-9_-]+'),
  model: z.string().min(1),
  fallbacks: z.array(z.string().min(1)).default([]),
  system: z.string().optional(),
  prompt: z.string().min(1),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().positive().max(128_000).optional(),
  outputFormat: z.enum(['text', 'json']).default('text'),
  outputSchema: SimpleJsonSchemaZod.optional(),
  dependsOn: z.array(z.string().min(1)).default([]),
});

export const PipelineDefinitionSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9._-]+$/, 'Pipeline id must match [a-zA-Z0-9._-]+'),
  version: z.string().min(1),
  description: z.string().default(''),
  inputs: z.record(PipelineInputDefSchema).default({}),
  steps: z.array(PipelineStepSchema).min(1),
});

export type PipelineInputDef = z.infer<typeof PipelineInputDefSchema>;
export type PipelineStep = z.infer<typeof PipelineStepSchema>;
export type PipelineDefinition = z.infer<typeof PipelineDefinitionSchema>;

/**
 * Parses raw YAML text and validates the pipeline contract, unique step IDs,
 * and `dependsOn` references.
 */
export function parseAndValidatePipelineYaml(yamlText: string): PipelineDefinition {
  const raw: unknown = parseYaml(yamlText);
  const parsed = PipelineDefinitionSchema.parse(raw);

  const stepIds = new Set<string>();
  for (const step of parsed.steps) {
    if (stepIds.has(step.id)) {
      throw new Error(`Duplicate step id "${step.id}" in pipeline "${parsed.id}"`);
    }
    stepIds.add(step.id);
  }

  for (const step of parsed.steps) {
    for (const dep of step.dependsOn) {
      if (!stepIds.has(dep)) {
        throw new Error(
          `Step "${step.id}" depends on unknown step "${dep}" in pipeline "${parsed.id}"`,
        );
      }
      if (dep === step.id) {
        throw new Error(`Step "${step.id}" cannot depend on itself`);
      }
    }
  }

  return parsed;
}

/**
 * Safe recursive JSON Schema subset validator returning human-readable error strings.
 */
export function validateAgainstJsonSchema(
  value: unknown,
  schema: SimpleJsonSchema,
  pathPrefix = '$',
): string[] {
  const errors: string[] = [];

  if (schema.enum && !schema.enum.some((allowed) => Object.is(allowed, value))) {
    errors.push(`${pathPrefix}: value must be one of ${JSON.stringify(schema.enum)}`);
    return errors;
  }

  if (schema.type) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    const matches = allowed.some((t) => matchesJsonType(value, t));
    if (!matches) {
      errors.push(`${pathPrefix}: expected type ${allowed.join('|')}, got ${describeType(value)}`);
      return errors;
    }
  }

  if (typeof value === 'string') {
    if (typeof schema.minLength === 'number' && value.length < schema.minLength) {
      errors.push(`${pathPrefix}: string length must be >= ${schema.minLength}`);
    }
    if (typeof schema.maxLength === 'number' && value.length > schema.maxLength) {
      errors.push(`${pathPrefix}: string length must be <= ${schema.maxLength}`);
    }
  }

  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) {
      errors.push(`${pathPrefix}: number must be >= ${schema.minimum}`);
    }
    if (typeof schema.maximum === 'number' && value > schema.maximum) {
      errors.push(`${pathPrefix}: number must be <= ${schema.maximum}`);
    }
  }

  if (Array.isArray(value) && schema.items) {
    value.forEach((item, idx) => {
      errors.push(...validateAgainstJsonSchema(item, schema.items!, `${pathPrefix}[${idx}]`));
    });
  }

  if (isPlainObject(value)) {
    if (schema.required) {
      for (const reqKey of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(value, reqKey)) {
          errors.push(`${pathPrefix}.${reqKey}: required property missing`);
        }
      }
    }

    if (schema.properties) {
      for (const [propKey, propSchema] of Object.entries(schema.properties)) {
        if (Object.prototype.hasOwnProperty.call(value, propKey)) {
          errors.push(
            ...validateAgainstJsonSchema(value[propKey], propSchema, `${pathPrefix}.${propKey}`),
          );
        }
      }
    }

    if (schema.additionalProperties === false && schema.properties) {
      for (const key of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(schema.properties, key)) {
          errors.push(`${pathPrefix}.${key}: unexpected additional property`);
        }
      }
    }
  }

  return errors;
}

function matchesJsonType(value: unknown, type: JsonSchemaType): boolean {
  switch (type) {
    case 'null':
      return value === null;
    case 'boolean':
      return typeof value === 'boolean';
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'array':
      return Array.isArray(value);
    case 'object':
      return isPlainObject(value);
  }
}

function describeType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

