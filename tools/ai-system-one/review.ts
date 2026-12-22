import type { GridCommandProposal } from '@libregrid/ai-client';
import { stableJson, type JsonObject, type JsonValue } from '@libregrid/ai-protocol';

const labels: Record<string, string> = {
  region: 'Region',
  category: 'Category',
  product: 'Product',
  salesRep: 'Sales rep',
  amountUsd: 'Sales',
  closedDate: 'Closed date',
  order: 'Order',
  columnVisibility: 'Column visibility',
  columnSizing: 'Column sizes',
  rowGroup: 'Row grouping',
  aggregation: 'Aggregation',
  pivot: 'Pivot',
};
const operators: Record<string, string> = {
  equals: '=',
  notEqual: '≠',
  greaterThan: '>',
  greaterThanOrEqual: '≥',
  lessThan: '<',
  lessThanOrEqual: '≤',
  contains: 'contains',
  startsWith: 'starts with',
  endsWith: 'ends with',
};
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
});
function record(value: JsonValue | undefined): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

// GridState omits unused operands. Restore the original column filter in
// the strict proposal dialect when a user drops an individual edit.
function baseline(value: JsonValue | undefined): JsonValue {
  const model = record(value);
  if (!value || model.filterType === 'set') return value ?? null;
  if (Array.isArray(model.conditions))
    return { ...model, conditions: model.conditions.map(baseline) };
  return model.filterType === 'date'
    ? { dateFrom: null, dateTo: null, ...model }
    : { filter: null, filterTo: null, ...model };
}

type Editor = {
  label: string;
  value: string;
  choices?: string[];
  type?: 'date' | 'number' | 'json';
  update: (value: string) => JsonValue;
};

function custom(label: string, model: JsonValue): Editor {
  return {
    label,
    type: 'json',
    value: JSON.stringify(model, null, 2),
    update: (text) => JSON.parse(text) as JsonValue,
  };
}

function predicate(id: string, model: JsonObject, choices?: string[]): Editor {
  const name = labels[id] ?? id;
  const set = model.filterType === 'set';
  const date = model.filterType === 'date' || model.filterType === 'dateString';
  const number = model.filterType === 'number';
  const raw =
    set && Array.isArray(model.values) ? model.values[0] : (model.dateFrom ?? model.filter);
  const operator = set ? '=' : operators[String(model.type)];
  if (
    !operator ||
    (typeof raw !== 'string' && typeof raw !== 'number') ||
    (Array.isArray(model.values) && model.values.length !== 1)
  )
    return custom(name + ' filter', model);
  const value = date ? String(raw).slice(0, 10) : String(raw);
  const display = id === 'amountUsd' && typeof raw === 'number' ? usd.format(raw) : value;
  return {
    label: name + ' ' + operator + ' ' + display,
    value,
    ...(choices && operator === '=' && choices.includes(value) ? { choices } : {}),
    ...(number ? { type: 'number' as const } : date ? { type: 'date' as const } : {}),
    update(next) {
      if (set) return { ...model, values: [next] };
      if (model.dateFrom) return { ...model, dateFrom: next + String(raw).slice(10) };
      return { ...model, filter: number ? Number(next) : next };
    },
  };
}

function edit(container: HTMLElement, editor: Editor, save: (value: JsonValue) => void) {
  const dialog = document.createElement('dialog');
  const form = document.createElement('form');
  const title = document.createElement('label');
  title.textContent = 'Edit ' + editor.label;
  const field = editor.choices
    ? document.createElement('select')
    : editor.type === 'json'
      ? document.createElement('textarea')
      : document.createElement('input');
  if (field instanceof HTMLSelectElement) {
    for (const choice of editor.choices!) field.add(new Option(choice, choice));
  } else if (field instanceof HTMLInputElement) {
    field.type = editor.type ?? 'text';
    if (field.type === 'number') field.step = 'any';
  }
  field.value = editor.value;
  field.required = true;
  title.append(field);
  const error = document.createElement('p');
  error.role = 'alert';
  const cancel = document.createElement('button');
  cancel.textContent = 'Cancel';
  cancel.type = 'button';
  cancel.onclick = () => dialog.close();
  const done = document.createElement('button');
  done.textContent = 'Save edit';
  form.append(title, error, cancel, done);
  form.onsubmit = (event) => {
    event.preventDefault();
    try {
      save(editor.update(field.value));
      dialog.close();
    } catch {
      error.textContent = 'Check the value and try again. The edit must match the grid schema.';
    }
  };
  dialog.onclose = () => dialog.remove();
  dialog.append(form);
  container.append(dialog);
  dialog.showModal();
  field.focus();
}

export function review(
  panel: HTMLElement,
  initial: GridCommandProposal,
  values: Record<string, string[]>,
  applied: (message: string) => void,
) {
  const container = document.createElement('div');
  container.className = 'review';
  panel.append(container);
  const status = panel.querySelector('p')!;
  function render(proposal: GridCommandProposal) {
    container.replaceChildren();
    if (initial !== proposal)
      status.textContent = proposal.changes.length
        ? proposal.response.output.explanation
        : 'No changes left to apply.';
    if (!proposal.changes.length) return;
    const chips = document.createElement('div');
    chips.className = 'chips';
    container.append(chips);
    function chip(editor: Editor, replace: (model: JsonValue) => void) {
      const group = document.createElement('span');
      const button = document.createElement('button');
      button.textContent = editor.label;
      button.title = 'Edit ' + editor.label;
      button.onclick = () => edit(container, editor, replace);
      const remove = document.createElement('button');
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove ' + editor.label);
      remove.onclick = () => replace(null);
      group.append(button, remove);
      chips.append(group);
    }
    for (const { feature, before, after } of proposal.changes) {
      const revise = (value: JsonValue) => render(proposal.revise(feature, value));
      const model = record(after);
      if (feature === 'sort' && Array.isArray(model.sortModel) && model.sortModel.length === 1) {
        const item = record(model.sortModel[0]);
        const id = String(item.colId);
        chip(
          {
            label: (labels[id] ?? id) + (item.sort === 'desc' ? ' ↓' : ' ↑'),
            value: String(item.sort),
            choices: ['desc', 'asc'],
            update: (sort) => ({ ...model, sortModel: [{ ...item, sort }] }),
          },
          revise,
        );
      } else if (feature === 'filter' && model.filterModel) {
        const current = record(model.filterModel);
        const previous = record(record(before).filterModel);
        const changes = (filters: JsonObject) =>
          Object.entries(filters).filter(
            ([id, entry]) => stableJson(entry) !== stableJson(baseline(previous[id])),
          );
        const pending = changes(current);
        if (!pending.length) chip(custom('Keep current filters', after), revise);
        for (const [id, entry] of pending) {
          const editor = entry
            ? predicate(id, record(entry), values[id])
            : custom('Clear ' + (labels[id] ?? id), null);
          chip(editor, (value) => {
            const next = { ...current, [id]: value ?? baseline(previous[id]) };
            revise(changes(next).length ? { ...model, filterModel: next } : null);
          });
        }
      } else if (feature === 'filter' && model.advancedFilterModel) {
        const root = record(model.advancedFilterModel);
        const original = record(before).advancedFilterModel;
        const children = Array.isArray(root.conditions) ? root.conditions : [root];
        // Jev retains the existing advanced expression as the first AND child.
        const keepsOriginal =
          original && root.type === 'AND' && stableJson(children[0]!) === stableJson(original);
        if (original && !keepsOriginal) {
          chip(custom('Replace advanced filters', after), revise);
          continue;
        }
        function expression(node: JsonObject, update: (value: JsonValue) => void) {
          const conditions = node.conditions;
          if (!Array.isArray(conditions)) {
            const id = String(node.colId);
            chip(predicate(id, node, values[id]), update);
            return;
          }
          const offset = node === root && keepsOriginal ? 1 : 0;
          if (node !== root) chips.append('(');
          conditions.forEach((child, index) => {
            if (index < offset) return;
            if (index > offset) chips.append(String(node.type));
            expression(record(child), (value) => {
              const next = conditions.slice();
              if (value === null) next.splice(index, 1);
              else next[index] = value;
              if (next.length === offset) update(null);
              else update(next.length === 1 ? next[0]! : { ...node, conditions: next });
            });
          });
          if (node !== root) chips.append(')');
        }
        expression(root, (tree) => revise(tree ? { ...model, advancedFilterModel: tree } : null));
      } else {
        const name =
          feature === 'sort'
            ? 'Clear sorting'
            : feature === 'filter'
              ? 'Clear filters'
              : (labels[feature] ?? feature);
        chip(custom(name, after), revise);
      }
    }
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Review changes';
    const diff = document.createElement('pre');
    diff.textContent = JSON.stringify(proposal.changes, null, 2);
    details.append(summary, diff);
    const apply = document.createElement('button');
    apply.textContent = 'Apply proposal';
    apply.onclick = () => {
      try {
        proposal.apply();
        applied(
          'Applied · ' +
            [...chips.querySelectorAll('span button:first-child')]
              .map((button) => button.textContent)
              .join(' · '),
        );
      } catch (error) {
        applied(String(error));
      }
    };
    container.append(details, apply);
  }
  render(initial);
}
