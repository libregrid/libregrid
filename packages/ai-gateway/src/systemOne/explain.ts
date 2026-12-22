import type { JsonObject, JsonValue } from '@libregrid/ai-protocol';
import { record } from './helpers';

const operators: Record<string, string> = {
  equals: '=',
  notEqual: '≠',
  greaterThan: '>',
  greaterThanOrEqual: '≥',
  lessThan: '<',
  lessThanOrEqual: '≤',
  contains: 'contains',
  notContains: 'does not contain',
  startsWith: 'starts with',
  endsWith: 'ends with',
  inRange: 'between',
  blank: 'is blank',
  notBlank: 'is not blank',
};

function valueText(value: unknown): string {
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
}

function predicate(value: JsonValue, column = '', depth = 0): string {
  if (depth > 12) return 'existing filter';
  const item = record(value);
  if (Array.isArray(item.conditions)) {
    const join = item.operator ?? item.type;
    const body = item.conditions
      .map((node) => predicate(node, column, depth + 1))
      .join(` ${join} `);
    return depth ? `(${body})` : body;
  }
  const id = column || item.colId;
  if (Array.isArray(item.values)) return `${id} in [${item.values.map(valueText).join(', ')}]`;
  const operator = operators[String(item.type)] ?? item.type;
  const first = item.dateFrom ?? item.filter;
  const last = item.dateTo ?? item.filterTo;
  return [
    id,
    operator,
    first != null ? valueText(first) : '',
    last != null ? 'and ' + valueText(last) : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Describe the compiled expression so the review preserves AND / OR grouping. */
export function explain(state: JsonObject, actions: string[]): string {
  const filter = record(state.filter);
  const conditions = filter.advancedFilterModel
    ? [predicate(filter.advancedFilterModel as JsonValue)]
    : Object.entries(record(filter.filterModel))
        .filter(([, value]) => value != null)
        .map(([key, value]) => predicate(value as JsonValue, key, 1));
  const parts = actions.filter((label) => !label.startsWith('Filter '));
  if (conditions.length) parts.push('Keep rows where ' + conditions.join(' AND '));
  const result = parts.join('. ') + '.';
  return result.length <= 2000
    ? result
    : 'Review the proposed grid state for all filter conditions and column changes.';
}
