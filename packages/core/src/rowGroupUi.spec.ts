import { describe, expect, it, vi } from 'vitest';
import type { Column } from 'ag-grid-community';
import { changeRowGroupsFromUi, getLockedGroupCount, isRowGroupColumnLocked, type RowGroupUiApi } from './rowGroupUi';

const col = (id: string) => ({ getColId: () => id }) as unknown as Column;

function fakeApi(groups: Column[], options: Record<string, unknown> = {}) {
  let current = groups;
  const api = {
    getGridOption: vi.fn((key: string) => options[key]),
    getRowGroupColumns: vi.fn(() => current),
    setColumnsVisible: vi.fn(),
  };
  const setGroups = (next: Column[]) => {
    current = next;
  };
  return { api: api as unknown as RowGroupUiApi & typeof api, setGroups };
}

describe('getLockedGroupCount', () => {
  it('reads 0, N and -1', () => {
    expect(getLockedGroupCount(0, 3)).toBe(0);
    expect(getLockedGroupCount(undefined, 3)).toBe(0);
    expect(getLockedGroupCount(Number.NaN, 3)).toBe(0);
    expect(getLockedGroupCount(1, 3)).toBe(1);
    expect(getLockedGroupCount(5, 3)).toBe(3);
    expect(getLockedGroupCount(-1, 3)).toBe(3);
  });
});

describe('isRowGroupColumnLocked', () => {
  it('locks only the leading group columns', () => {
    const { api } = fakeApi([col('a'), col('b')], { groupLockGroupColumns: 1 });
    expect(isRowGroupColumnLocked(api, 'a')).toBe(true);
    expect(isRowGroupColumnLocked(api, 'b')).toBe(false);
    expect(isRowGroupColumnLocked(api, 'not-grouped')).toBe(false);
    expect(isRowGroupColumnLocked(undefined, 'a')).toBe(false);
  });
});

describe('changeRowGroupsFromUi', () => {
  it('hides newly grouped columns and shows ungrouped ones', () => {
    const a = col('a');
    const b = col('b');
    const { api, setGroups } = fakeApi([a]);
    changeRowGroupsFromUi(api, () => setGroups([b]));
    expect(api.setColumnsVisible).toHaveBeenCalledWith([b], false);
    expect(api.setColumnsVisible).toHaveBeenCalledWith([a], true);
  });

  it('changes nothing when the groups do not change', () => {
    const { api } = fakeApi([col('a')]);
    const change = vi.fn();
    changeRowGroupsFromUi(api, change);
    expect(change).toHaveBeenCalledOnce();
    expect(api.setColumnsVisible).not.toHaveBeenCalled();
  });

  it('follows suppressGroupChangesColumnVisibility', () => {
    const a = col('a');
    const b = col('b');
    for (const [value, hide, show] of [
      [true, false, false],
      ['suppressHideOnGroup', false, true],
      ['suppressShowOnUngroup', true, false],
    ] as const) {
      const { api, setGroups } = fakeApi([a], { suppressGroupChangesColumnVisibility: value });
      changeRowGroupsFromUi(api, () => setGroups([b]));
      expect(api.setColumnsVisible.mock.calls.some(([, visible]) => visible === false)).toBe(hide);
      expect(api.setColumnsVisible.mock.calls.some(([, visible]) => visible === true)).toBe(show);
    }
  });

  it('still runs the change when the API lacks the visibility calls', () => {
    const change = vi.fn();
    changeRowGroupsFromUi(undefined, change);
    changeRowGroupsFromUi({}, change);
    expect(change).toHaveBeenCalledTimes(2);
  });
});
