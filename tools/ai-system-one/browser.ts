import { AllCommunityModule, ModuleRegistry, createGrid } from 'ag-grid-community';
import { AdvancedFilterModule } from '@libregrid/advanced-filter';
import { AiToolkitModule } from '@libregrid/ai-toolkit';
import {
  createGridAssistant,
  GridAssistantError,
  type GridClarification,
} from '@libregrid/ai-client';
import { RowGroupingModule } from '@libregrid/row-grouping';
import { PivotModule } from '@libregrid/pivot';
import { SetFilterModule } from '@libregrid/set-filter';
import { vocabulary } from './vocabulary';
import { review } from './review';
import { ROWS } from '../../apps/docs/examples/ai-toolkit-grid/typescript/data';

ModuleRegistry.registerModules([
  AllCommunityModule,
  AdvancedFilterModule,
  AiToolkitModule,
  RowGroupingModule,
  PivotModule,
  SetFilterModule,
]);
const advanced = new URLSearchParams(location.search).has('advanced');
const mode = document.querySelector<HTMLAnchorElement>('#mode')!;
mode.href = advanced ? '/' : '/?advanced';
mode.textContent = advanced ? 'Use column filters' : 'Use advanced filters';
// Constrained decoding enforces shape. Give chat the column meanings and exact
// set keys as prompt context too, so it can ground its selections directly.
const setColumns = {
  region: { filterType: 'set', values: [...new Set(ROWS.map((row) => row.region))] },
  category: { filterType: 'set', values: [...new Set(ROWS.map((row) => row.category))] },
};
const chatColumns = {
  order: 'Order ID (text)',
  product: 'Product (text)',
  amountUsd: 'Sales in USD (number)',
  ...(advanced ? { region: 'Region (text)', category: 'Category (text)' } : setColumns),
  salesRep: 'Sales rep (text)',
  closedDate: 'Closed date (date)',
};
const api = createGrid(document.querySelector<HTMLElement>('#grid')!, {
  rowData: ROWS,
  enableAdvancedFilter: advanced,
  defaultColDef: { sortable: true, resizable: true, flex: 1, minWidth: 115 },
  columnDefs: [
    { field: 'order', headerName: 'Order', filter: 'agTextColumnFilter' },
    { field: 'product', filter: 'agTextColumnFilter' },
    {
      field: 'amountUsd',
      headerName: 'Sales (USD)',
      cellDataType: 'number',
      filter: 'agNumberColumnFilter',
      enableValue: true,
    },
    ...(['region', 'category'] as const).map((field) => ({
      field,
      filter: 'agSetColumnFilter',
      filterParams: { values: setColumns[field].values },
      enableRowGroup: true,
      enablePivot: true,
    })),
    { field: 'salesRep', filter: 'agTextColumnFilter' },
    { field: 'closedDate', cellDataType: 'dateString', filter: 'agDateColumnFilter' },
  ],
});
const input = document.querySelector('input')!;
const clarification = document.querySelector<HTMLElement>('#clarification')!;
const compare = document.querySelector<HTMLButtonElement>('#compare')!;
const panels = [...document.querySelectorAll('article')];
const cancel = document.querySelector<HTMLButtonElement>('#cancel')!;
const controls = [compare, document.querySelector<HTMLButtonElement>('#run')!];
let generation = 0;
let controller: AbortController | undefined;
if (advanced) {
  input.value = '(Sales under 4000 or sales over 8000) and closed date after 2026-08-04';
  document.querySelector('nav button')!.textContent = input.value;
}

function stop(abort = true) {
  if (abort) controller?.abort();
  controller = undefined;
  controls.forEach((button) => (button.disabled = false));
  cancel.hidden = true;
  const retry = document.querySelector<HTMLButtonElement>('#retry-chat');
  if (retry) retry.disabled = false;
}

function clear() {
  generation++;
  clarification.replaceChildren();
  stop();
  for (const panel of panels) {
    if (panel.id === 'jev') panel.querySelector('strong')!.textContent = 'Jev → Nemotron if needed';
    panel.querySelector('p')!.textContent = 'Ready for a command.';
    panel.querySelectorAll('.review, #retry-chat').forEach((node) => node.remove());
  }
}

type Target = 'auto' | 'chat' | 'both';

function clarify(details: GridClarification, target: Target) {
  clarification.replaceChildren();
  const question = document.createElement('strong');
  question.textContent =
    details.reason === 'ambiguous'
      ? 'Which match did you mean for “' + details.input + '”?'
      : 'No listed match for “' + details.input + '”. Choose a value or edit the command.';
  clarification.append(question);
  for (const choice of details.choices) {
    const button = document.createElement('button');
    button.textContent = choice.label;
    button.onclick = () => {
      input.value = choice.command;
      clear();
      void run(target);
    };
    clarification.append(button);
  }
}

async function preview(panel: HTMLElement, command: string, current: number, target: Target) {
  const status = panel.querySelector('p')!;
  status.textContent = 'Waiting for a proposal…';
  const start = performance.now();
  const chat = panel.id === 'chat';
  const auto = target === 'auto';
  if (!chat)
    panel.querySelector('strong')!.textContent = auto
      ? 'Jev → Nemotron if needed'
      : 'Jev 1.16 · Decisions';
  const waiting = window.setTimeout(() => {
    if (current === generation && auto)
      status.textContent = 'Waiting for the fallback provider. You can cancel.';
    if (current === generation && chat)
      status.textContent =
        'Still waiting for Nemotron. You can apply a ready Jev proposal or cancel.';
  }, 10000);
  const assistant = createGridAssistant({
    api,
    ...vocabulary,
    endpoint: auto ? '/auto' : '/' + panel.id,
    ...(chat || auto ? { context: { facts: { columns: chatColumns } } } : {}),
    schema: {
      columns: { region: { includeSetValues: true }, category: { includeSetValues: true } },
    },
  });
  try {
    const proposal = await assistant.run(command, { signal: controller!.signal });
    if (generation !== current) return;
    const usedFallback = auto && proposal.response.provider.service !== 'openrouter-decisions';
    if (auto)
      panel.querySelector('strong')!.textContent = usedFallback
        ? 'Nemotron 3.5 Super VL · Fallback from Jev'
        : 'Jev 1.16 · Decisions';
    status.textContent =
      Math.round(performance.now() - start) + ' ms · ' + proposal.response.output.explanation;
    if (!proposal.changes.length) return;
    review(
      panel,
      proposal,
      { region: setColumns.region.values, category: setColumns.category.values },
      (message) => {
        clear();
        status.textContent = (usedFallback ? 'Nemotron fallback · ' : '') + message;
      },
    );
  } catch (error) {
    if (generation !== current) return;
    if (error instanceof GridAssistantError && error.code === 'CLARIFICATION_REQUIRED') {
      status.textContent = 'Waiting for your choice. No request sent.';
      clarify(error.details as GridClarification, target);
      return;
    }
    const failure =
      error instanceof GridAssistantError && error.code === 'GATEWAY_REJECTED'
        ? (error.details as { code: string; retryable: boolean })
        : undefined;
    if (chat && failure?.retryable) {
      status.textContent =
        failure.code === 'TIMEOUT'
          ? 'Nemotron timed out. The grid is unchanged.'
          : 'Nemotron is temporarily unavailable. The grid is unchanged.';
      const retry = document.createElement('button');
      retry.textContent = 'Retry Nemotron';
      retry.id = 'retry-chat';
      retry.disabled = true;
      retry.onclick = () => {
        retry.remove();
        void run('chat');
      };
      panel.append(retry);
    } else status.textContent = String(error);
  } finally {
    window.clearTimeout(waiting);
  }
}

async function run(target: Target) {
  if (!input.value.trim()) return;
  if (target !== 'chat') clear();
  const active = generation;
  controller = new AbortController();
  cancel.hidden = false;
  controls.forEach((button) => (button.disabled = true));
  const selected = panels.filter(
    (panel) => target === 'both' || panel.id === (target === 'auto' ? 'jev' : target),
  );
  try {
    await Promise.all(
      selected.map((panel) => preview(panel, input.value.trim(), generation, target)),
    );
  } finally {
    if (active === generation) stop(false);
  }
}
document.querySelector('form')!.onsubmit = (event) => {
  event.preventDefault();
  void run('auto');
};
cancel.onclick = clear;
compare.onclick = () => void run('both');
input.oninput = clear;
document.querySelectorAll<HTMLButtonElement>('nav button').forEach((button) => {
  button.onclick = () => {
    clear();
    input.value = button.textContent ?? '';
    input.focus();
  };
});
document.querySelector<HTMLButtonElement>('#reset')!.onclick = () => {
  clear();
  if (advanced) api.setAdvancedFilterModel(null);
  else api.setFilterModel(null);
  api.resetColumnState();
  api.setGridOption('pivotMode', false);
};
