import type { GridCommandRequest, JsonObject, JsonValue } from '@libregrid/ai-protocol';
import type { Ask, Action } from './plan';
import type { Literal } from './literals';
import { ids, properties, record, refuse, variants } from './helpers';

// GridState omits unused operands. The toolkit's strict filter schema requires
// explicit nulls, including for conditions the user did not ask us to change.
function normalizeFilter(value: JsonValue | undefined): JsonValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value ?? null;
  if (Array.isArray(value.conditions))
    return { ...value, conditions: value.conditions.map(normalizeFilter) };
  if (value.filterType === 'set') return value;
  if (value.filterType === 'date') return { dateFrom: null, dateTo: null, ...value };
  return { filter: null, filterTo: null, ...value };
}

interface Predicate {
  column: string;
  model: JsonObject;
  literal?: Literal;
}

function widthAction(column: string, value: number, sizing: string[], current: JsonObject): Action {
  return {
    label: `Resize ${column} to ${value} pixels wide`,
    apply(state) {
      if (state.columnSizing !== null) refuse();
      const before = record(current.columnSizing).columnSizingModel;
      const next: JsonObject[] = [];
      if (Array.isArray(before)) {
        for (const item of before) {
          const { colId, width, flex } = record(item);
          if (typeof colId !== 'string' || colId === column || !sizing.includes(colId)) continue;
          if (typeof flex === 'number' && flex > 0) next.push({ colId, width: null, flex });
          else if (typeof width === 'number') next.push({ colId, width, flex: null });
        }
      }
      state.columnSizing = {
        columnSizingModel: [...next, { colId: column, width: value, flex: null }],
      };
    },
  };
}

// Strong operator cues constrain the candidate set before inference. In
// particular, an unavailable inclusive comparison must never become strict.
function comparison(prefix: string): string | undefined {
  if (
    /\b(?:not|never) (?:above|over|under|below|greater than|less than|before|after|between)\s*$/i.test(
      prefix,
    )
  )
    refuse();
  if (/\b(?:at least|greater than or equal to|on or after|no less than)\s*$|>=\s*$/i.test(prefix))
    return 'greaterThanOrEqual';
  if (/\b(?:at most|less than or equal to|on or before|no more than)\s*$|<=\s*$/i.test(prefix))
    return 'lessThanOrEqual';
  if (/\b(?:not equal to|does not equal)\s*$|!=\s*$/i.test(prefix)) return 'notEqual';
  if (/\b(?:over|above|greater than|more than|after)\s*$|>\s*$/i.test(prefix)) return 'greaterThan';
  if (/\b(?:under|below|less than|before)\s*$|<\s*$/i.test(prefix)) return 'lessThan';
  if (/\b(?:equals?|equal to)\s*$|=\s*$/i.test(prefix)) return 'equals';
  if (/\b(?:starts?|starting|begins?|beginning) with\s*$/i.test(prefix)) return 'startsWith';
  if (/\b(?:ends?|ending) with\s*$/i.test(prefix)) return 'endsWith';
  if (/\b(?:does not|doesn't) contain\s*$/i.test(prefix)) return 'notContains';
  if (/\b(?:contains?|containing)\s*$/i.test(prefix)) return 'contains';
  return undefined;
}

function predicateOptions(
  column: string,
  schema: unknown,
  literal: Literal,
  advanced: boolean,
  selected: Predicate[],
  operator: string | undefined,
): Action[] {
  const options: Action[] = [];
  for (const variant of variants(schema)) {
    const fields = properties(variant);
    const filterType = ids(fields.filterType)[0];
    if (!filterType || (filterType === 'dateString' ? 'date' : filterType) !== literal.kind)
      continue;
    const operand = record(fields.dateFrom ?? fields.filter);
    if (operand.type !== (literal.kind === 'number' ? 'number' : 'string')) continue;
    const colId = advanced ? ids(fields.colId)[0] : column;
    if (!colId || (literal.equalityColumn && literal.equalityColumn !== colId)) continue;
    for (const type of ids(fields.type)) {
      if (operator && type !== operator) continue;
      if ((type === 'inRange') !== (literal.to !== undefined)) continue;
      const label = `Filter ${colId} ${type} ${literal.value}${literal.to === undefined ? '' : ' and ' + literal.to}`;
      let model: JsonObject;
      if (advanced) {
        model = { colId, filterType, type, filter: literal.value };
      } else if (filterType === 'date') {
        const suffix = String(operand.pattern).includes('T') ? 'T00:00:00' : ' 00:00:00';
        model = {
          filterType,
          type,
          dateFrom: literal.value + suffix,
          dateTo: literal.to === undefined ? null : literal.to + suffix,
        };
      } else {
        model = { filterType, type, filter: literal.value, filterTo: literal.to ?? null };
      }
      options.push({
        label,
        apply() {
          selected.push({ column: colId, model, literal });
        },
      });
    }
  }
  return options;
}

function join(type: 'AND' | 'OR', conditions: JsonValue[]): JsonObject {
  return { filterType: 'join', type, conditions };
}

// The model picks leaves. Only explicit conjunctions and parentheses in the
// original command determine the tree. Mixed AND/OR requires parentheses.
function logicalSyntax(command: string) {
  // These occurrences of "or" belong to a comparison, not to a join.
  return command.replace(
    /\b(?:on or (?:before|after)|(?:greater|less) than or equal to)\b/gi,
    (value) => ' '.repeat(value.length),
  );
}

function expression(command: string, selected: Predicate[]): JsonObject {
  command = logicalSyntax(command);
  const tokens: (string | JsonObject)[] = [];
  let offset = 0;
  function syntax(part: string, between: boolean) {
    const operators = part.toUpperCase().match(/\(|\)|\b(?:AND|OR)\b/g) ?? [];
    if (between && !operators.some((t) => t === 'AND' || t === 'OR'))
      refuse('Connect filter conditions with AND or OR.');
    for (const token of operators) {
      if (!between && (token === 'AND' || token === 'OR')) {
        if (token === 'OR') refuse();
        continue;
      }
      tokens.push(token);
    }
  }
  for (const { literal, model } of selected) {
    if (!literal) refuse();
    syntax(command.slice(offset, literal.start), offset !== 0);
    tokens.push(model);
    offset = literal.end;
  }
  syntax(command.slice(offset), false);
  let cursor = 0;
  function group(depth: number): JsonObject {
    if (depth > 8) refuse();
    const children: JsonObject[] = [];
    let operator: 'AND' | 'OR' | undefined;
    while (true) {
      const token = tokens[cursor++];
      if (token === '(') children.push(group(depth + 1));
      else if (typeof token === 'object') children.push(token);
      else refuse();
      const next = tokens[cursor++];
      if ((next === ')' && depth > 0) || (next === undefined && depth === 0)) break;
      if (next !== 'AND' && next !== 'OR') refuse();
      if (operator && operator !== next)
        refuse('Group mixed AND and OR conditions with parentheses.');
      operator = next;
    }
    return operator ? join(operator, children) : children[0]!;
  }
  const result = group(0);
  if (cursor !== tokens.length + 1) refuse();
  return result;
}

function columnFilters(
  models: Record<string, unknown>,
  current: JsonObject,
  selected: Predicate[],
  command: string,
) {
  if (current.advancedFilterModel) refuse();
  const active = record(current.filterModel) as JsonObject;
  if (Object.keys(active).some((key) => !Object.hasOwn(models, key))) refuse();
  const result: JsonObject = Object.fromEntries(
    Object.keys(models).map((key) => [
      key,
      Object.hasOwn(active, key) ? normalizeFilter(active[key]) : null,
    ]),
  );
  const byColumn = new Map<string, Predicate[]>();
  for (const predicate of selected) {
    const list = byColumn.get(predicate.column) ?? [];
    list.push(predicate);
    byColumn.set(predicate.column, list);
  }
  const hasOr = /\bor\b/i.test(logicalSyntax(command));
  if (hasOr && (byColumn.size > 1 || selected.length < 2))
    refuse('Use Advanced Filter for OR across columns.');
  for (const [column, list] of byColumn) {
    const first = list[0]!.model;
    if (list.length === 1) {
      result[column] = first;
      continue;
    }
    const combined = variants(models[column]).find((option) => properties(option).conditions);
    const max = record(properties(combined).conditions).maxItems;
    if (typeof max !== 'number' || list.length > max) refuse();
    const parsed = expression(command, list);
    if (
      (parsed.type !== 'AND' && parsed.type !== 'OR') ||
      !Array.isArray(parsed.conditions) ||
      parsed.conditions.length !== list.length
    )
      refuse();
    result[column] = {
      filterType: first.filterType!,
      operator: parsed.type,
      conditions: list.map((item) => item.model),
    };
  }
  return result;
}

export function addFilters(
  request: GridCommandRequest,
  operands: Literal[],
  masked: string,
  ask: Ask,
) {
  const { gridSchema, currentState, command } = request;
  const features = properties(gridSchema);
  const filter = properties(features.filter);
  const models = properties(filter.filterModel);
  const advanced = variants(filter.advancedFilterModel).some(
    (item) => item.$ref === '#/$defs/advancedFilterModel',
  );
  const selected: Predicate[] = [];
  if (features.filter)
    ask('clear', 'clear ALL filters', [
      {
        label: 'Remove all filters',
        apply(state) {
          state.filter = { filterModel: null, advancedFilterModel: null };
        },
      },
    ]);

  const boundSets = new Set<Literal>();
  let setIndex = 0;
  for (const [column, schema] of Object.entries(models)) {
    const fields = properties(schema);
    if (ids(fields.filterType)[0] !== 'set') continue;
    const bindings = operands.filter((literal) => literal.equalityColumn === column);
    if (bindings.length > 1) refuse();
    const binding = bindings[0];
    let values = ids(record(fields.values).items);
    if (binding) {
      const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
      values = values.filter((value) => normalize(value) === normalize(String(binding.value)));
      if (values.length !== 1) refuse('Use a listed value for the set filter.');
      boundSets.add(binding);
    }
    if (!values.length) continue;
    ask(
      `set${setIndex++}`,
      `filter ${column} to one of: ${values.join(', ')}`,
      values.map((value) => ({
        label: `Filter ${column} to ${value}`,
        apply() {
          selected.push({ column, model: { filterType: 'set', values: [value] } });
        },
      })),
      Boolean(binding),
    );
  }
  const sizing = variants(record(properties(features.columnSizing).columnSizingModel).items)
    .filter((item) => record(properties(item).width).type === 'number')
    .flatMap((item) => ids(properties(item).colId));
  for (const [index, literal] of operands.entries()) {
    if (boundSets.has(literal)) continue;
    const operator = literal.equalityColumn
      ? 'equals'
      : comparison(command.slice(0, literal.start));
    const options = advanced
      ? predicateOptions(
          '',
          record(gridSchema.$defs).advancedFilterModel,
          literal,
          true,
          selected,
          operator,
        )
      : Object.entries(models).flatMap(([column, schema]) =>
          predicateOptions(column, schema, literal, false, selected, operator),
        );
    const value = literal.value;
    if (
      !operator &&
      typeof value === 'number' &&
      literal.to === undefined &&
      /(?:\dpx\b|\b(?:px|pixels?|width|wide|resize|size)\b)/i.test(command) &&
      value >= 20 &&
      value <= 10000 &&
      Number.isInteger(value)
    ) {
      for (const colId of sizing) options.push(widthAction(colId, value, sizing, currentState));
    }
    const subject = literal.equalityColumn
      ? `equality on ${literal.equalityColumn} with ${JSON.stringify(value)}`
      : literal.kind === 'number' && literal.to === undefined
        ? `number ${value} (numeric comparison or column width in pixels)`
        : `${literal.kind} operand ${index + 1}: ${command.slice(literal.start, literal.end)}`;
    ask(`value${index}`, subject, options, true);
  }
  return (state: JsonObject) => {
    if (!selected.length) return;
    if (selected.some((p) => p.literal) && /\b(?:not|never) between\b/i.test(masked)) refuse();
    if (state.filter !== null) refuse();
    const before = record(currentState.filter) as JsonObject;
    if (advanced) {
      if (before.filterModel && Object.keys(record(before.filterModel)).length) refuse();
      const tree = expression(command, selected);
      state.filter = {
        filterModel: null,
        advancedFilterModel: before.advancedFilterModel
          ? join('AND', [before.advancedFilterModel, tree])
          : tree,
      };
    } else {
      state.filter = {
        filterModel: columnFilters(models, before, selected, masked),
        advancedFilterModel: null,
      };
    }
  };
}
