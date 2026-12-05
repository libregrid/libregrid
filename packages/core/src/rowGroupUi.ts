import { _shouldUpdateColVisibilityAfterGroup, type Column, type GridApi, type GridOptionsService } from 'ag-grid-community';

/** The grid API surface the row-group UI helpers read and call. */
export type RowGroupUiApi = Partial<Pick<GridApi, 'getGridOption' | 'getRowGroupColumns' | 'setColumnsVisible'>>;

/**
 * The number of leading row-group columns that `groupLockGroupColumns` locks:
 * `0` (default) locks none, `1` the first, `-1` all. The user cannot remove or
 * reorder a locked column through the grid UI, and cannot move another column
 * into its position. The grid API is not restricted.
 */
export function getLockedGroupCount(option: unknown, total: number): number {
  if (typeof option !== 'number' || Number.isNaN(option) || option === 0) return 0;
  return option < 0 ? total : Math.min(option, total);
}

/** True when `groupLockGroupColumns` locks the row-group column `colId`. */
export function isRowGroupColumnLocked(api: RowGroupUiApi | undefined, colId: string): boolean {
  const columns = api?.getRowGroupColumns?.() ?? [];
  const index = columns.findIndex((column) => column.getColId() === colId);
  return index >= 0 && index < getLockedGroupCount(api?.getGridOption?.('groupLockGroupColumns'), columns.length);
}

/**
 * Runs a row-group change that the user made through the grid UI (row-group
 * panel, columns tool panel, column menu), then applies the AG Grid rule for
 * user grouping: a column that becomes grouped is hidden, and a column that
 * stops being grouped is shown again. `suppressGroupChangesColumnVisibility`
 * (and its deprecated predecessors) turns either part off, through
 * Community's own `_shouldUpdateColVisibilityAfterGroup`.
 *
 * Row grouping through the API (`api.addRowGroupColumns`, column state,
 * `colDef.rowGroup`) does not change visibility, so the rule lives here and
 * not in the row-group service.
 */
export function changeRowGroupsFromUi(api: RowGroupUiApi | undefined, change: () => void): void {
  const before = new Set<Column>(api?.getRowGroupColumns?.() ?? []);
  change();
  if (!api?.getRowGroupColumns || !api.setColumnsVisible || !api.getGridOption) return;
  const after = new Set<Column>(api.getRowGroupColumns());
  const grouped = [...after].filter((column) => !before.has(column));
  const ungrouped = [...before].filter((column) => !after.has(column));
  const getGridOption = api.getGridOption.bind(api);
  const gos = { get: (key: string) => getGridOption(key as never) } as unknown as GridOptionsService;
  if (grouped.length > 0 && _shouldUpdateColVisibilityAfterGroup(gos, true)) {
    api.setColumnsVisible(grouped, false);
  }
  if (ungrouped.length > 0 && _shouldUpdateColVisibilityAfterGroup(gos, false)) {
    api.setColumnsVisible(ungrouped, true);
  }
}
