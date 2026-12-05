/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import {
  createGrid,
  ModuleRegistry,
  AllCommunityModule,
  type GridApi,
  type GridOptions,
  type MenuItemDef,
} from 'ag-grid-community';
import { MenuItemRegistry } from '@libregrid/menu';
import { RowGroupingModule } from './rowGroupingModule';
import './menuItems';

ModuleRegistry.registerModules([AllCommunityModule, RowGroupingModule]);

const rowData = [
  { country: 'US', city: 'NY', year: 2024 },
  { country: 'UK', city: 'London', year: 2025 },
];

async function mount(options: Partial<GridOptions> = {}): Promise<GridApi> {
  const api = createGrid(document.createElement('div'), {
    columnDefs: [
      { field: 'country', enableRowGroup: true },
      { field: 'city', enableRowGroup: true },
      { field: 'year', enableRowGroup: true },
    ],
    rowData,
    ...options,
  });
  await vi.waitFor(() => expect(api.getDisplayedRowCount()).toBeGreaterThan(0));
  return api;
}

const visible = (api: GridApi, colId: string) => api.getColumn(colId)!.isVisible();
const grouped = (api: GridApi) => api.getRowGroupColumns().map((column) => column.getColId());

const registry = new MenuItemRegistry();

/** The column menu item for `colId`, as the user sees it. */
function menuItem(api: GridApi, name: 'rowGroup' | 'rowUnGroup', colId: string): MenuItemDef | null {
  return registry.getItem(name, { api, column: api.getColumn(colId), node: null, value: null });
}

/** Groups `colId` from the column menu ("Group by …"). */
function groupFromMenu(api: GridApi, colId: string): void {
  menuItem(api, 'rowGroup', colId)!.action!({} as never);
}

/** Ungroups `colId` from the column menu ("Stop grouping by …"). */
function ungroupFromMenu(api: GridApi, colId: string): void {
  menuItem(api, 'rowUnGroup', colId)!.action!({} as never);
}

describe('column visibility on group / ungroup', () => {
  it('grouping from the UI hides the column and ungrouping shows it again', async () => {
    const api = await mount();
    groupFromMenu(api, 'country');
    expect(grouped(api)).toEqual(['country']);
    expect(visible(api, 'country')).toBe(false);
    expect(visible(api, 'city')).toBe(true);

    ungroupFromMenu(api, 'country');
    expect(grouped(api)).toEqual([]);
    expect(visible(api, 'country')).toBe(true);
    api.destroy();
  });

  it('does not change visibility when grouping through the API', async () => {
    const api = await mount();
    api.addRowGroupColumns(['country']);
    api.setRowGroupColumns(['country', 'city']);
    expect(visible(api, 'country')).toBe(true);
    expect(visible(api, 'city')).toBe(true);

    api.setColumnsVisible(['country'], false);
    api.removeRowGroupColumns(['country']);
    expect(visible(api, 'country')).toBe(false);

    api.applyColumnState({ state: [{ colId: 'year', rowGroup: true }] });
    expect(visible(api, 'year')).toBe(true);
    api.destroy();
  });

  it('leaves colDef-grouped columns alone at creation', async () => {
    const api = await mount({ columnDefs: [{ field: 'country', rowGroup: true }, { field: 'city' }] });
    expect(visible(api, 'country')).toBe(true);
    api.destroy();
  });

  it('suppressGroupChangesColumnVisibility: true prevents both changes', async () => {
    const api = await mount({ suppressGroupChangesColumnVisibility: true });
    groupFromMenu(api, 'country');
    expect(visible(api, 'country')).toBe(true);
    ungroupFromMenu(api, 'country');
    expect(visible(api, 'country')).toBe(true);
    api.destroy();
  });

  it("'suppressHideOnGroup' keeps the column visible on group but shows it on ungroup", async () => {
    const api = await mount({ suppressGroupChangesColumnVisibility: 'suppressHideOnGroup' });
    groupFromMenu(api, 'country');
    expect(visible(api, 'country')).toBe(true);
    api.setColumnsVisible(['country'], false);
    ungroupFromMenu(api, 'country');
    expect(visible(api, 'country')).toBe(true);
    api.destroy();
  });

  it("'suppressShowOnUngroup' hides on group but leaves the column hidden on ungroup", async () => {
    const api = await mount({ suppressGroupChangesColumnVisibility: 'suppressShowOnUngroup' });
    groupFromMenu(api, 'country');
    expect(visible(api, 'country')).toBe(false);
    ungroupFromMenu(api, 'country');
    expect(visible(api, 'country')).toBe(false);
    api.destroy();
  });

  it('honours the deprecated suppressRowGroupHidesColumns / suppressMakeColumnVisibleAfterUnGroup', async () => {
    const api = await mount({ suppressRowGroupHidesColumns: true });
    groupFromMenu(api, 'country');
    expect(visible(api, 'country')).toBe(true);
    api.destroy();

    const api2 = await mount({ suppressMakeColumnVisibleAfterUnGroup: true });
    groupFromMenu(api2, 'country');
    ungroupFromMenu(api2, 'country');
    expect(visible(api2, 'country')).toBe(false);
    api2.destroy();
  });
});

describe('groupLockGroupColumns in the column menu', () => {
  it('disables "Stop grouping" for locked columns and ignores its action', async () => {
    const api = await mount({
      groupLockGroupColumns: 1,
      columnDefs: [
        { field: 'country', rowGroup: true, enableRowGroup: true },
        { field: 'city', rowGroup: true, enableRowGroup: true },
        { field: 'year', enableRowGroup: true },
      ],
    });
    const locked = menuItem(api, 'rowUnGroup', 'country')!;
    expect(locked.disabled).toBe(true);
    locked.action!({} as never);
    expect(grouped(api)).toEqual(['country', 'city']);

    const free = menuItem(api, 'rowUnGroup', 'city')!;
    expect(free.disabled).toBe(false);
    free.action!({} as never);
    expect(grouped(api)).toEqual(['country']);

    // The API is not restricted.
    api.removeRowGroupColumns(['country']);
    expect(grouped(api)).toEqual([]);
    api.destroy();
  });

  it('-1 locks every group column; 0 locks none', async () => {
    const columnDefs = [
      { field: 'country', rowGroup: true, enableRowGroup: true },
      { field: 'city', rowGroup: true, enableRowGroup: true },
    ];
    const all = await mount({ groupLockGroupColumns: -1, columnDefs });
    expect(menuItem(all, 'rowUnGroup', 'country')!.disabled).toBe(true);
    expect(menuItem(all, 'rowUnGroup', 'city')!.disabled).toBe(true);
    all.destroy();

    const none = await mount({ groupLockGroupColumns: 0, columnDefs });
    expect(menuItem(none, 'rowUnGroup', 'country')!.disabled).toBe(false);
    none.destroy();
  });
});
