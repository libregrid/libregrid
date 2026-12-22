/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AllCommunityModule, ModuleRegistry, createGrid, type GridApi } from 'ag-grid-community';
import { ColumnMenuModule, ContextMenuModule } from '@libregrid/menu';
import { ClipboardModule } from '@libregrid/clipboard';
import { RowGroupingModule } from '@libregrid/row-grouping';
import { CalculatedColumnsModule } from './calculatedColumnsModule';
import { FormulasModule } from '@libregrid/formulas';
import { agGridAtLeast } from '@libregrid/core/testing';

/** Specs of behaviour added in ag-grid-community 36.3; skipped on 36.1 and 36.2. */
const AG_36_3 = agGridAtLeast('36.3');

const DATA = [
  { a: 10, b: 4, c: 2 },
  { a: 20, b: 5, c: 4 },
];

interface Events {
  created: unknown[];
  expressionChanged: unknown[];
  removed: unknown[];
  validation: unknown[];
}

let api: GridApi | undefined;
let host: HTMLDivElement | undefined;
let events: Events;

function on(event: string): unknown[] {
  const e = events as unknown as Record<string, unknown[]>;
  if (e[event] === undefined) e[event] = [];
  return e[event]!;
}

async function makeGrid(options: Record<string, unknown> = {}): Promise<GridApi> {
  ModuleRegistry.registerModules([
    AllCommunityModule,
    CalculatedColumnsModule,
    ColumnMenuModule,
    ContextMenuModule,
    RowGroupingModule,
    ClipboardModule,
  ]);
  host = document.createElement('div');
  document.body.appendChild(host);
  events = { created: [], expressionChanged: [], removed: [], validation: [] };
  const grid = createGrid(host, {
    columnDefs: [
      { field: 'a' },
      { field: 'b' },
      { field: 'c' },
      { colId: 'sum', calculatedExpression: '[a] + [b]', headerName: 'Sum' },
    ],
    rowData: DATA,
    calculatedColumns: true,
    onCalculatedColumnCreated: (e) => on('created').push(e),
    onCalculatedColumnExpressionChanged: (e) => on('expressionChanged').push(e),
    onCalculatedColumnRemoved: (e) => on('removed').push(e),
    onCalculatedColumnValidationStateChanged: (e) => on('validation').push(e),
    ...options,
  });
  api = grid;
  // Full-width rows also carry `.ag-row`, so wait for "at least" the data rows.
  await vi.waitFor(() => expect(host?.querySelectorAll('.ag-row').length).toBeGreaterThanOrEqual(DATA.length));
  return grid;
}

function cell(row: number, colId: string): HTMLElement {
  const rowEl = host?.querySelectorAll('.ag-row')[row];
  const el = rowEl?.querySelector<HTMLElement>(`.ag-cell[col-id="${colId}"]`);
  if (!el) {
    throw new Error(`cell ${row}/${colId} not found`);
  }
  return el;
}

function cellText(row: number, colId: string): string {
  return cell(row, colId).textContent?.trim() ?? '';
}

function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.lgr-calc-dialog');
}

function expressionInput(): HTMLInputElement {
  const input = dialog()?.querySelector<HTMLInputElement>('.lgr-calc-dialog-expression');
  if (!input) throw new Error('expression input not found');
  return input;
}

function typeExpression(text: string): void {
  const input = expressionInput();
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function menuItemLabels(): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.lgr-menu-item')).map((el) => el.textContent?.trim() ?? '');
}

function clickMenuItem(label: string): void {
  const item = Array.from(document.querySelectorAll<HTMLElement>('.lgr-menu-item')).find(
    (el) => el.textContent?.trim() === label,
  );
  if (!item) throw new Error(`menu item "${label}" not found`);
  item.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

async function openColumnMenu(colId: string): Promise<void> {
  const button = host?.querySelector<HTMLElement>(`.ag-header-cell[col-id="${colId}"] .ag-header-cell-menu-button`);
  if (!button) throw new Error(`column menu button for ${colId} not found`);
  button.click();
  await vi.waitFor(() => expect(document.querySelector('.lgr-menu')).not.toBeNull());
}

/** Header cells are absolutely positioned: visual order = `style.left` order. */
function visualHeaderIds(): (string | null)[] {
  return Array.from(host!.querySelectorAll<HTMLElement>('.ag-header-cell'))
    .sort((a, b) => parseFloat(a.style.left || '0') - parseFloat(b.style.left || '0'))
    .map((el) => el.getAttribute('col-id'));
}

/** Hover the parent item (nested menus open on hover) and wait for the submenu. */
async function openSubMenu(parentLabel: string): Promise<void> {
  const parent = Array.from(document.querySelectorAll<HTMLElement>('.lgr-menu-item')).find((el) =>
    el.textContent?.includes(parentLabel),
  );
  if (!parent) throw new Error(`submenu parent "${parentLabel}" not found`);
  parent.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
  await vi.waitFor(() => expect(document.querySelectorAll('.lgr-menu').length).toBeGreaterThanOrEqual(2));
}

afterEach(() => {
  api?.destroy();
  api = undefined;
  document.body.replaceChildren();
});

describe('CalculatedColumnsModule (integration)', () => {
  it('computes declared calculated columns with bracket references', async () => {
    await makeGrid();
    await vi.waitFor(() => expect(cellText(0, 'sum')).toBe('14'));
    expect(cellText(1, 'sum')).toBe('25');
  });

  it('supports chained calculated references', async () => {
    await makeGrid({
      columnDefs: [
        { field: 'a' },
        { field: 'b' },
        { colId: 'ab', calculatedExpression: '[a] * [b]' },
        { colId: 'total', calculatedExpression: '[ab] + [a]' },
      ],
    });
    await vi.waitFor(() => expect(cellText(0, 'total')).toBe('50'));
    expect(cellText(1, 'total')).toBe('120');
  });

  it('renders error codes for invalid expressions and unknown references', async () => {
    await makeGrid({
      columnDefs: [
        { field: 'a' },
        { colId: 'bad', calculatedExpression: '[missing] + 1' },
        { colId: 'parse', calculatedExpression: '[a] +' },
      ],
    });
    await vi.waitFor(() => expect(cellText(0, 'bad')).toBe('#REF!'));
    expect(cellText(0, 'parse')).toBe('#PARSE!');
    // The formula-error CSS class is applied by Community via getFormulaError.
    expect(cell(0, 'bad').classList.contains('formula-error')).toBe(true);
  });

  it('enforces read-only: calculated columns reject edits', async () => {
    const grid = await makeGrid({
      columnDefs: [
        { field: 'a', editable: true },
        { field: 'b' },
        { field: 'c' },
        { colId: 'sum', calculatedExpression: '[a] + [b]', headerName: 'Sum' },
      ],
    });
    await vi.waitFor(() => expect(cellText(0, 'sum')).toBe('14'));
    // v36's startEditingCell is void; the assertion is that no editor opens.
    grid.startEditingCell({ rowIndex: 0, colKey: 'sum' });
    await vi.waitFor(() => expect(host?.querySelector('.ag-cell-inline-editing, .ag-cell-edit-wrapper')).toBeNull());
    expect(cellText(0, 'sum')).toBe('14');
    // Editing a plain column still works, so the gate is calc-column-specific.
    grid.startEditingCell({ rowIndex: 0, colKey: 'a' });
    await vi.waitFor(() => expect(host?.querySelector('.ag-cell-inline-editing')).not.toBeNull());
    grid.stopEditing();
  });

  it('adds a column after the source column through the column menu dialog (live mode)', async () => {
    await makeGrid();
    await vi.waitFor(() => expect(cellText(0, 'sum')).toBe('14'));

    await openColumnMenu('a');
    expect(menuItemLabels()).toContain('Add Calculated Column');
    clickMenuItem('Add Calculated Column');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());

    typeExpression('[a] - [b]');
    await vi.waitFor(() => expect(host?.querySelector('.ag-cell[col-id="lgr-calc-1"]')).not.toBeNull());
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('6'));
    expect(cellText(1, 'lgr-calc-1')).toBe('15');

    // Placed immediately after the source column 'a' (visual order).
    const headerIds = visualHeaderIds();
    const aIndex = headerIds.indexOf('a');
    expect(headerIds[aIndex + 1]).toBe('lgr-calc-1');

    // Public events dispatch asynchronously (non-sync event class).
    await vi.waitFor(() => expect(on('created')).toHaveLength(1));
  });

  it('edits a created column from its column menu and fires expressionChanged', async () => {
    await makeGrid();
    await openColumnMenu('b');
    clickMenuItem('Add Calculated Column');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    typeExpression('[a] + [b]');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('14'));
    // Close the dialog (live mode keeps the latest state).
    dialog()!.querySelector<HTMLElement>('.lgr-calc-dialog-close')!.click();
    await vi.waitFor(() => expect(dialog()).toBeNull());

    await openColumnMenu('lgr-calc-1');
    await openSubMenu('Calculated Column');
    const labels = menuItemLabels();
    expect(labels).toEqual(expect.arrayContaining(['Edit Calculated Column', 'Remove Calculated Column']));
    clickMenuItem('Edit Calculated Column');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    typeExpression('[a] * [c]');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('20'));
    expect(on('expressionChanged').length).toBeGreaterThanOrEqual(1);
  });

  it('flips validation state events and displays errors for invalid edits', async () => {
    await makeGrid();
    await openColumnMenu('a');
    clickMenuItem('Add Calculated Column');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    typeExpression('[a] + [b]');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('14'));
    expect(on('validation')).toHaveLength(0);

    typeExpression('[nope] + 1');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('#REF!'));
    await vi.waitFor(() => expect(on('validation')).toHaveLength(1));
    const flip = on('validation')[0] as { valid: boolean; reason?: string };
    expect(flip.valid).toBe(false);
    expect(flip.reason).toBe('unknownReference');

    typeExpression('[a] + 1');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('11'));
    await vi.waitFor(() => expect(on('validation')).toHaveLength(2));
    expect((on('validation')[1] as { valid: boolean }).valid).toBe(true);
  });

  it('removes a created column and tombstones a declared one', async () => {
    const grid = await makeGrid();
    await openColumnMenu('b');
    clickMenuItem('Add Calculated Column');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    typeExpression('[a] + [b]');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('14'));
    dialog()!.querySelector<HTMLElement>('.lgr-calc-dialog-close')!.click();
    await vi.waitFor(() => expect(dialog()).toBeNull());

    await openColumnMenu('lgr-calc-1');
    await openSubMenu('Calculated Column');
    clickMenuItem('Remove Calculated Column');
    await vi.waitFor(() => expect(host?.querySelector('.ag-header-cell[col-id="lgr-calc-1"]')).toBeNull());
    await vi.waitFor(() => expect(on('removed')).toHaveLength(1));

    // Declared calc column: removed via its menu and tombstoned in state.
    await openColumnMenu('sum');
    await openSubMenu('Calculated Column');
    clickMenuItem('Remove Calculated Column');
    await vi.waitFor(() => expect(host?.querySelector('.ag-header-cell[col-id="sum"]')).toBeNull());
    await vi.waitFor(() => expect(on('removed')).toHaveLength(2));

    const state = grid.getState();
    const tombstone = state.userColumns?.find((c: { colId: string }) => c.colId === 'sum');
    expect(tombstone?.removed).toBe(true);
  });

  it('offers Remove Calculated Column in the cell context menu', async () => {
    await makeGrid();
    const grid = api!;
    await vi.waitFor(() => expect(cellText(0, 'sum')).toBe('14'));
    grid.showContextMenu({ rowNode: grid.getRowNode('0')!, column: grid.getColumn('sum')!, value: null, source: 'api' });
    await vi.waitFor(() => expect(document.querySelector('.lgr-menu')).not.toBeNull());
    expect(menuItemLabels()).toContain('Remove Calculated Column');
    grid.destroy();
    host?.remove();
    api = undefined;

    // Not offered on non-calculated columns (fresh grid: the menu popup
    // service refuses an immediate re-open on the same grid instance).
    await makeGrid();
    api!.showContextMenu({ rowNode: api!.getRowNode('0')!, column: api!.getColumn('a')!, value: null, source: 'api' });
    await vi.waitFor(() => expect(document.querySelector('.lgr-menu')).not.toBeNull());
    expect(menuItemLabels()).not.toContain('Remove Calculated Column');
  });

  it('restores duplicate and legacy calculated entries together and preserves independent state', async () => {
    const copy = { colId: 'copy', type: 'duplicate', created: true, sourceColId: 'a' };
    const grid = await makeGrid({
      initialState: { userColumns: [
        copy,
        { colId: 'extra', created: true, properties: [{ property: 'calculatedExpression', value: '[a] + 1' }] },
      ] },
    });
    expect(grid.getColumn('copy')?.isDuplicate()).toBe(true);
    expect(grid.getAllDisplayedColumns().slice(0, 2).map(col => col.getColId())).toEqual(['a', 'copy']);
    expect(cellText(0, 'copy')).toBe('10');
    expect(cellText(0, 'extra')).toBe('11');
    grid.applyColumnState({ state: [{ colId: 'copy', width: 275 }] });
    const state = grid.getColumnState();
    grid.resetColumnState();
    expect(grid.getColumn('copy')).toBeNull();
    expect(grid.applyColumnState({ state, applyOrder: true })).toBe(true);
    expect(grid.getColumn('copy')?.getActualWidth()).toBe(275);
    expect(grid.getColumn('a')?.getActualWidth()).not.toBe(275);
    expect(grid.getState().userColumns).toContainEqual(copy);
    expect(grid.getColumn('extra')?.isCalculated()).toBe(true);
  });

  it('restores copies with their source group even when calculations are disabled', async () => {
    const grid = await makeGrid({
      calculatedColumns: false,
      columnDefs: [{ groupId: 'numbers', children: [{ field: 'a' }, { field: 'b' }] }, { field: 'c' }],
      initialState: { userColumns: [
        { colId: 'copy', type: 'duplicate', created: true, sourceColId: 'a' },
        { colId: 'other', type: 'duplicate', created: true, sourceColId: 'c' },
      ] },
    });
    expect(grid.getColumn('copy')?.getOriginalParent()?.getGroupId()).toBe('numbers');
    expect(cellText(0, 'copy')).toBe('10');
    expect(cellText(0, 'other')).toBe('2');
    grid.setGridOption('columnDefs', [{ field: 'a', valueGetter: () => 45 }, { field: 'c' }]);
    await vi.waitFor(() => expect(cellText(0, 'copy')).toBe('45'));
  });

  it('retains missing sources as #REF! and resolves them on a later definition update', async () => {
    const copy = { colId: 'copy', type: 'duplicate', created: true, sourceColId: 'missing', parentGroupId: 'g' };
    const grid = await makeGrid({
      columnDefs: [{ groupId: 'g', children: [{ field: 'a' }] }],
      initialState: { userColumns: [copy] },
    });
    expect(cellText(0, 'copy')).toBe('#REF!');
    expect(grid.getColumn('copy')?.getOriginalParent()?.getGroupId()).toBe('g');
    expect(grid.getState().userColumns).toContainEqual(copy);
    grid.setGridOption('columnDefs', [{ colId: 'missing', field: 'b' }]);
    await vi.waitFor(() => expect(cellText(0, 'copy')).toBe('4'));
  });

  it('parks a created column on reset and restores its expression and position from column state', async () => {
    const grid = await makeGrid();
    await openColumnMenu('a');
    clickMenuItem('Add Calculated Column');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    typeExpression('[a] - [c]');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('8'));
    const state = grid.getColumnState();
    grid.resetColumnState();
    expect(grid.getColumn('lgr-calc-1')).toBeNull();
    expect(grid.applyColumnState({ state, applyOrder: true })).toBe(true);
    expect(grid.getColumnState().map(col => col.colId)).toEqual(state.map(col => col.colId));
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('8'));
  });

  it('round-trips created columns through Grid State', async () => {
    const grid = await makeGrid();
    await openColumnMenu('a');
    clickMenuItem('Add Calculated Column');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    typeExpression('[a] - [c]');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('8'));
    const state = grid.getState();
    grid.destroy();
    host?.remove();
    api = undefined;

    // A fresh grid restores the created column from the state's userColumns.
    ModuleRegistry.registerModules([AllCommunityModule, CalculatedColumnsModule, ColumnMenuModule, ContextMenuModule]);
    host = document.createElement('div');
    document.body.appendChild(host);
    events = { created: [], expressionChanged: [], removed: [], validation: [] };
    api = createGrid(host, {
      columnDefs: [
        { field: 'a' },
        { field: 'b' },
        { field: 'c' },
      ],
      rowData: DATA,
      calculatedColumns: true,
      initialState: state,
    });
    await vi.waitFor(() => expect(host?.querySelector('.ag-cell[col-id="lgr-calc-1"]')).not.toBeNull());
    expect(cellText(0, 'lgr-calc-1')).toBe('8');
  });

  it('applies changes only on Apply in deferred mode', async () => {
    await makeGrid({ calculatedColumns: { applyMode: 'deferred' } });
    await openColumnMenu('a');
    clickMenuItem('Add Calculated Column');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());

    typeExpression('[a] + [b]');
    // Deferred: typing must not change the grid yet.
    expect(cellText(0, 'lgr-calc-1')).toBe('');

    dialog()!.querySelector<HTMLElement>('.lgr-calc-dialog-apply')!.click();
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('14'));
    await vi.waitFor(() => expect(dialog()).toBeNull());
  });

  it('leaves calculated columns blank when the option is disabled', async () => {
    await makeGrid({ calculatedColumns: false });
    await vi.waitFor(() => expect(host?.querySelector('.ag-cell[col-id="sum"]')).not.toBeNull());
    expect(cellText(0, 'sum')).toBe('');
    // No menu entry when disabled.
    await openColumnMenu('a');
    expect(menuItemLabels()).not.toContain('Add Calculated Column');
  });

  it('aggregates calculated columns on group rows when an aggFunc is set', async () => {
    await makeGrid({
      rowData: [
        { grp: 'x', v: 1 },
        { grp: 'x', v: 3 },
        { grp: 'y', v: 5 },
      ],
      columnDefs: [
        { field: 'grp', rowGroup: true },
        { field: 'v' },
        { colId: 'double', calculatedExpression: '[v] * 2', aggFunc: 'sum' },
      ],
      groupDefaultExpanded: -1,
    });
    await vi.waitFor(() => expect(host?.querySelectorAll('.ag-row').length).toBeGreaterThan(0));
    const cells = Array.from(host!.querySelectorAll('.ag-row .ag-cell[col-id="double"]')).map((el) => el.textContent?.trim());
    expect(cells).toContain('8'); // group x: (1*2)+(3*2)
    expect(cells).toContain('10'); // group y
  });

  it.skipIf(!AG_36_3)('shows formula error codes without passing them to the valueFormatter', async () => {
    const valueFormatter = vi.fn((p: { value: unknown }) => `fmt:${String(p.value)}`);
    await makeGrid({
      columnDefs: [
        { field: 'a' },
        { colId: 'div', calculatedExpression: '[a] / 0', valueFormatter },
        { colId: 'ok', calculatedExpression: '[a] * 2', valueFormatter },
      ],
    });
    await vi.waitFor(() => expect(cellText(0, 'div')).toBe('#DIV/0!'));
    expect(cellText(0, 'ok')).toBe('fmt:20');
    expect(valueFormatter.mock.calls.some(([p]) => p.value === '#DIV/0!')).toBe(false);
  });

  it.skipIf(!AG_36_3)('exposes openAddCalculatedColumnDialog and openCalculatedColumnDialog on the grid API', async () => {
    const grid = await makeGrid();
    await vi.waitFor(() => expect(cellText(0, 'sum')).toBe('14'));

    // No source column: the new column goes last.
    grid.openAddCalculatedColumnDialog();
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    typeExpression('[a] * [c]');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-1')).toBe('20'));
    const headerIds = visualHeaderIds();
    expect(headerIds[headerIds.length - 1]).toBe('lgr-calc-1');
    dialog()!.querySelector<HTMLElement>('.lgr-calc-dialog-close')!.click();
    await vi.waitFor(() => expect(dialog()).toBeNull());

    // A source column places the new column after it.
    grid.openAddCalculatedColumnDialog('a');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    typeExpression('[b] + 1');
    await vi.waitFor(() => expect(cellText(0, 'lgr-calc-2')).toBe('5'));
    const ids = visualHeaderIds();
    expect(ids[ids.indexOf('a') + 1]).toBe('lgr-calc-2');
    dialog()!.querySelector<HTMLElement>('.lgr-calc-dialog-close')!.click();
    await vi.waitFor(() => expect(dialog()).toBeNull());

    // Edit opens only for calculated columns.
    grid.openCalculatedColumnDialog('a');
    expect(dialog()).toBeNull();
    grid.openCalculatedColumnDialog('sum');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect(expressionInput().value).toContain('+');
  });

  it.skipIf(!AG_36_3)('refreshCalculatedColumns recalculates values through the grid API', async () => {
    const rowData = DATA.map((row) => ({ ...row }));
    const grid = await makeGrid({ rowData });
    await vi.waitFor(() => expect(cellText(0, 'sum')).toBe('14'));
    // Mutate the data in place: nothing tells the grid until the refresh.
    rowData[0]!.a = 100;
    grid.refreshCalculatedColumns({ columns: ['sum'] });
    await vi.waitFor(() => expect(cellText(0, 'sum')).toBe('104'));
    // Unknown and non-calculated keys are ignored without error.
    expect(() => grid.refreshCalculatedColumns({ columns: ['a', 'nope'] })).not.toThrow();
    expect(() => grid.refreshCalculatedColumns()).not.toThrow();
  });

  it.skipIf(!AG_36_3)('round-trips a saved expression error through Grid State and drops it once stale', async () => {
    const error = { expression: '[a] + [b]', reason: 'customValidation' as const, messages: ['No'] };
    const grid = await makeGrid({
      initialState: {
        userColumns: [
          {
            colId: 'sum',
            type: 'calculated',
            properties: [{ property: 'calculatedExpression', value: '[a] + [b]' }],
            calculatedExpressionError: error,
          },
        ],
      },
    });
    await vi.waitFor(() => expect(cellText(0, 'sum')).toBe('14'));
    const saved = () =>
      (grid.getState().userColumns ?? []).find((c) => c.colId === 'sum')?.calculatedExpressionError;
    expect(saved()).toEqual(error);
    // An unchanged expression keeps its saved error across a refresh.
    grid.refreshCalculatedColumns();
    expect(saved()).toEqual(error);
    // Editing the expression drops the error.
    grid.openCalculatedColumnDialog('sum');
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    typeExpression('[a] + 1');
    await vi.waitFor(() => expect(cellText(0, 'sum')).toBe('11'));
    expect(saved()).toBeUndefined();
  });

  it('coexists with per-cell formulas regardless of registration order', async () => {
    for (const reverse of [false, true]) {
      ModuleRegistry.registerModules(
        reverse ? [CalculatedColumnsModule, FormulasModule] : [FormulasModule, CalculatedColumnsModule],
      );
      host = document.createElement('div');
      document.body.appendChild(host);
      const grid = createGrid(host, {
        columnDefs: [
          { field: 'a' },
          { field: 'b' },
          { colId: 'calc', calculatedExpression: '[a] * 10' },
          { colId: 'formula', field: 'formula', allowFormula: true },
        ],
        rowData: [
          { id: 'r1', a: 3, b: 4, formula: '=A1 + B1' },
          { id: 'r2', a: 5, b: 6, formula: '=A2 + B2' },
        ],
        calculatedColumns: true,
        getRowId: (params) => String((params.data as { id: string }).id),
      } as never);
      await vi.waitFor(() => expect(host!.querySelectorAll('.ag-row').length).toBeGreaterThanOrEqual(2));
      await vi.waitFor(() => expect(cellText(0, 'calc')).toBe('30'));
      expect(cellText(0, 'formula')).toBe('7');
      expect(cellText(1, 'formula')).toBe('11');
      grid.destroy();
      host!.remove();
      host = undefined;
      api = undefined;
    }
  });
});
