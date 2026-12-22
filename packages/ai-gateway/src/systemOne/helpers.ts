import { ModelProviderError } from '../provider';

export function refuse(
  message = 'Cannot confidently apply the whole request. Try a simpler command with explicit columns and values.',
): never {
  throw new ModelProviderError('MODEL_REFUSAL', message, false);
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

// Read the AI Toolkit's nullable objects and nested per-column unions. Never
// follow arbitrary references (advanced filters can contain recursive refs).
export function variants(schema: unknown, depth = 0): Record<string, unknown>[] {
  if (depth > 8) refuse();
  const item = record(schema);
  return Array.isArray(item.anyOf)
    ? item.anyOf.flatMap((child) => variants(child, depth + 1))
    : [item];
}

export function properties(schema: unknown) {
  return record(record(schema).properties);
}

export function ids(schema: unknown): string[] {
  return variants(schema).flatMap((item) => {
    const values = Array.isArray(item.enum) ? item.enum : [item.const];
    return values.filter((value): value is string => typeof value === 'string');
  });
}
