import type { GridCommandRequest, JsonObject } from '@libregrid/ai-protocol';
import type { DecisionQuestion } from './engine';
import { ids, properties, record, refuse, variants } from './helpers';
import { addFilters } from './filters';
import { scan } from './literals';

export interface Action {
  label: string;
  apply(state: JsonObject): void;
}

export function buildPlan(request: GridCommandRequest, today?: string) {
  const { gridSchema, currentState, command } = request;
  const features = properties(gridSchema);
  const columns = record(record(gridSchema.$defs).allColumnIds);
  const advanced = variants(properties(features.filter).advancedFilterModel).some(
    (item) => item.$ref === '#/$defs/advancedFilterModel',
  );
  const textColumns = advanced
    ? variants(record(gridSchema.$defs).advancedFilterModel).flatMap((item) => {
        const fields = properties(item);
        return ids(fields.filterType).includes('text') ? ids(fields.colId) : [];
      })
    : Object.entries(properties(properties(features.filter).filterModel))
        .filter(([, schema]) =>
          variants(schema).some((item) =>
            ids(properties(item).filterType).some((type) => type === 'text' || type === 'set'),
          ),
        )
        .map(([id]) => id);
  const { operands, masked } = scan(command, today, [...new Set(textColumns)]);
  const logic = advanced
    ? 'Advanced Filter supports nested AND and OR across different columns. The application compiles parentheses and joins itself.'
    : 'AND combines filters. OR is only available for multiple conditions on the same column.';
  const actions = new Map<string, Map<string, Action>>();
  const questions: Record<string, DecisionQuestion> = {
    scope: {
      instructions: `Can the whole command be expressed by combining the listed actions? Each line permits one choice. Accept synonyms, currency formats and implicit columns when clear. ${logic} Reject missing columns, vague or non-grid requests and any unsupported part.`,
      criteria: {
        supported: 'Clear and fully supported',
        unsupported: 'Unsupported, unclear or incomplete',
      },
    },
  };
  const supported: string[] = [];
  function ask(key: string, subject: string, options: Action[], required = false) {
    if (!options.length) {
      if (required) refuse();
      return;
    }
    if (options.length > 254 || actions.size >= 32) refuse();
    const choices = new Map(options.map((action, i) => [`c${i}`, action]));
    const criteria: Record<string, string> = Object.fromEntries(
      [...choices].map(([id, action]) => [id, action.label]),
    );
    if (required) criteria.unsupported = 'Operand cannot be used as requested';
    else criteria.skip = 'No explicit request for this operation. Leave unchanged.';
    questions[key] = {
      instructions: `Choose the requested action for ${subject} only. Ignore other actions.`,
      criteria,
    };
    actions.set(key, choices);
    supported.push(options.map((action) => action.label).join(' | '));
  }

  addColumnActions(features, columns, currentState, ask);
  const compileFilters = addFilters(request, operands, masked, ask);

  function finish(state: JsonObject) {
    compileFilters(state);
    // A high-confidence skip still cannot discard an explicit part of a command.
    const required = [
      [/\b(?:sort|sorted|sorting|ascending|descending|highest first|lowest first)\b/i, 'sort'],
      [/\b(?:group|grouped|grouping|ungroup)\b/i, 'rowGroup'],
      [/\bpivot(?:ed|ing)?\b/i, 'pivot'],
      [/\b(?:hide|unhide|hidden)\b/i, 'columnVisibility'],
      [/\b(?:resize|width|pixels?|wide)\b|\dpx\b/i, 'columnSizing'],
      [/\b(?:average|avg|sum|aggregate)\b/i, 'aggregation'],
      [/\b(?:filter|filters|contains?|starts with|ends with|greater than|less than)\b/i, 'filter'],
    ] as const;
    for (const [pattern, key] of required) if (pattern.test(masked) && !state[key]) refuse();
  }
  // Supply identical decision input for quoted and bare equality values.
  let normalized = command;
  for (const literal of [...operands].reverse()) {
    if (literal.equalityColumn) {
      normalized =
        normalized.slice(0, literal.start) +
        JSON.stringify(literal.value) +
        normalized.slice(literal.end);
    }
  }
  const state = {
    command: normalized,
    columns: typeof columns.description === 'string' ? columns.description : '',
    supported,
  };
  if (!actions.size || JSON.stringify({ state, questions }).length > 65536) refuse();
  return { state, questions, actions, finish };
}

export type Ask = (key: string, subject: string, options: Action[], required?: boolean) => void;

function addColumnActions(
  features: Record<string, unknown>,
  columns: Record<string, unknown>,
  currentState: JsonObject,
  ask: Ask,
) {
  const sort = properties(record(properties(features.sort).sortModel).items);
  const sortable = ids(sort.colId);
  if (sortable.length) {
    const options = sortable.flatMap((colId) =>
      ['asc', 'desc'].map((direction) => ({
        label: `Sort ${colId} ${direction === 'asc' ? 'ascending' : 'descending'}`,
        apply(state: JsonObject) {
          state.sort = {
            sortModel: [{ colId, sort: direction, ...(sort.type ? { type: 'default' } : {}) }],
          };
        },
      })),
    );
    ask('sort', 'sorting by one column', [
      ...options,
      {
        label: 'Clear sorting',
        apply(state) {
          state.sort = { sortModel: [] };
        },
      },
    ]);
  }
  const groups = ids(record(properties(features.rowGroup).groupColIds).items);
  ask(
    'group',
    'explicit row grouping only (pivot does not imply grouping)',
    groups.map((colId) => ({
      label: `Group rows by ${colId}`,
      apply(state) {
        state.rowGroup = { groupColIds: [colId] };
      },
    })),
  );
  const pivots = ids(record(properties(features.pivot).pivotColIds).items);
  ask(
    'pivot',
    'explicit pivot across columns only (average or total by a category means group, not pivot)',
    pivots.map((colId) => ({
      label: `Pivot by ${colId}`,
      apply(state) {
        state.pivot = { pivotMode: true, pivotColIds: [colId], pivotSortModel: null };
      },
    })),
  );
  const aggregates = variants(record(properties(features.aggregation).aggregationModel).items);
  ask(
    'aggregate',
    'aggregate a column using a summary function',
    aggregates.flatMap((item) => {
      const { colId, aggFunc } = properties(item);
      const columns = ids(colId);
      const functions = ids(aggFunc);
      if (columns.length * functions.length > 254) refuse();
      return columns.flatMap((id) =>
        functions.map((fn) => ({
          label: `Calculate ${fn} of ${id}`,
          apply(state: JsonObject) {
            state.aggregation = { aggregationModel: [{ colId: id, aggFunc: fn }] };
          },
        })),
      );
    }),
  );

  const hidden = record(currentState.columnVisibility).hiddenColIds;
  const visibility = record(properties(features.columnVisibility).hiddenColIds).items;
  const visibleIds = ids(record(visibility).$ref === '#/$defs/allColumnIds' ? columns : visibility);
  ask(
    'visibility',
    'hide or unhide one column (not filtering rows)',
    visibleIds.flatMap((colId) =>
      [true, false].map((hide) => ({
        label: `${hide ? 'Hide' : 'Unhide'} column ${colId}`,
        apply(state: JsonObject) {
          const result = new Set<string>(Array.isArray(hidden) ? hidden : []);
          if (hide) result.add(colId);
          else result.delete(colId);
          state.columnVisibility = { hiddenColIds: [...result] };
        },
      })),
    ),
  );
}
