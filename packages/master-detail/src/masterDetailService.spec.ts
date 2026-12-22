import { STAGE_MAP } from '@libregrid/core';
/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest';
import type { RowNode } from 'ag-grid-community';
import { makeBeanHarness } from '@libregrid/core/testing';
import { MasterDetailService } from './masterDetailService';

const master = (id: string, data: Record<string, unknown>) => ({ id, data, level: 0, sourceRowIndex: 0, master: false, expanded: false, detailNode: undefined, detailGridInfo: null } as unknown as RowNode);

describe('MasterDetailService', () => {
  it('creates and removes detail nodes only for eligible master rows', () => {
    const row = master('one', { id: 'one' });
    const { bean } = makeBeanHarness(MasterDetailService, { gridOptions: { masterDetail: true, masterDefaultExpanded: 1, isRowMaster: ({ data }: { data: { enabled?: boolean } }) => data.enabled !== false }, beans: { rowModel: { forEachNode: (callback: (node: RowNode) => void) => callback(row) } } });
    bean.setMaster(row, true, false);
    expect(row.master).toBe(true);
    expect(row.expanded).toBe(true);
    expect(bean.getDetail(row)?.detail).toBe(true);
    row.expanded = false;
    bean.refreshModel({} as never);
    expect(row.detailNode).toBeUndefined();

    const notMaster = master('two', { enabled: false });
    bean.setMaster(notMaster, true, false);
    expect(notMaster.master).toBe(false);
  });

  it('bounds cached grids and stays bounded across one thousand release cycles', () => {
    const destroyed = vi.fn();
    const { bean } = makeBeanHarness(MasterDetailService, { gridOptions: { keepDetailRows: true, keepDetailRowsCount: 2 } });
    for (let index = 0; index < 1_000; index += 1) {
      const id = `detail_${index}`;
      bean.releaseDetail(id, { info: { id }, gui: document.createElement('div'), destroy: destroyed });
    }
    expect(destroyed).toHaveBeenCalledTimes(998);
    bean.destroy();
    expect(destroyed).toHaveBeenCalledTimes(1_000);
  });

  it('uses callbacks to set master default expansion', () => {
    const row = master('one', { id: 'one' });
    const { bean } = makeBeanHarness(MasterDetailService, { gridOptions: { masterDetail: true, isMasterOpenByDefault: () => true }, beans: { rowModel: {} } });
    bean.setMaster(row, true, false);
    expect(row.expanded).toBe(true);
  });

  it('reports expandable master rows only when master/detail is on and a master row exists', () => {
    const rows = [master('one', { id: 'one' }), master('two', { id: 'two' })];
    const rowModel = { getType: () => 'clientSide', refreshModel: vi.fn(), forEachNode: (callback: (node: RowNode) => void) => rows.forEach(callback) };
    const { bean, gos } = makeBeanHarness(MasterDetailService, { gridOptions: { masterDetail: true }, beans: { rowModel } });
    expect(bean.hasExpandableMasterRows()).toBe(false);
    rows[1]!.master = true;
    expect(bean.hasExpandableMasterRows()).toBe(true);
    gos.set('masterDetail', false);
    expect(bean.hasExpandableMasterRows()).toBe(false);
  });

  it('sends one masterChanged event per batch of master flag changes', async () => {
    const rows = [master('one', { id: 'one' }), master('two', { id: 'two' })];
    const { bean } = makeBeanHarness(MasterDetailService, { gridOptions: { masterDetail: true }, beans: { rowModel: {} } });
    const listener = vi.fn();
    bean.addEventListener('masterChanged', listener);
    for (const row of rows) bean.setMaster(row, true, false);
    expect(listener).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);

    // Unchanged flags do not send the event.
    for (const row of rows) bean.setMaster(row, false, false);
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('sets the master flags again and sends masterChanged when isRowMaster changes', async () => {
    const refreshModel = vi.fn();
    const { bean, gos } = makeBeanHarness(MasterDetailService, {
      gridOptions: { masterDetail: true },
      beans: { rowModel: { getType: () => 'clientSide', refreshModel } },
    });
    const listener = vi.fn();
    bean.addEventListener('masterChanged', listener);
    gos.set('isRowMaster', () => false);
    bean.applyOptions();
    expect(refreshModel).toHaveBeenCalledWith({ step: STAGE_MAP });
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('sends masterChanged when row data changes', async () => {
    const eventSvc = { handlers: new Map<string, (event: unknown) => void>(), addEventListener(type: string, fn: (event: unknown) => void) { this.handlers.set(type, fn); }, removeEventListener: () => undefined };
    const { bean } = makeBeanHarness(MasterDetailService, { gridOptions: { masterDetail: true }, beans: { rowModel: {}, eventSvc } });
    const listener = vi.fn();
    bean.addEventListener('masterChanged', listener);
    eventSvc.handlers.get('rowDataUpdated')?.({ type: 'rowDataUpdated' });
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  const makeRowCtrl = (node: RowNode) => {
    const element = document.createElement('div');
    element.setAttribute('role', 'row');
    element.setAttribute('aria-expanded', 'false');
    return { rowNode: node, getGui: () => ({ element }), element };
  };

  // Community 36.2 sets `aria-expanded` on every expandable row, including
  // master rows, while the container stays `role="grid"` unless grouping or tree
  // data is active. ARIA only allows `aria-expanded` on a row inside a
  // `treegrid`, so axe reports `aria-conditional-attr`. See ag-grid#12892.
  it('removes aria-expanded from master rows but leaves grouping rows alone when the grid role stays grid', () => {
    const masterRow = master('master', { id: 'master' });
    masterRow.master = true;
    const groupRow = master('group', { id: 'group' });
    groupRow.group = true;
    groupRow.master = true;

    const masterCtrl = makeRowCtrl(masterRow);
    const groupCtrl = makeRowCtrl(groupRow);
    const { beans } = makeBeanHarness(MasterDetailService, {
      gridOptions: { masterDetail: true },
      // No `isTreeGrid` on the grid body: Community 36.2 or earlier.
      beans: { rowModel: {}, ctrlsSvc: { get: () => ({}) }, rowRenderer: { getAllRowCtrls: () => [masterCtrl, groupCtrl] } },
    });

    (beans.eventSvc as unknown as { dispatchEvent(event: { type: string }): void }).dispatchEvent({ type: 'modelUpdated' });

    expect(masterCtrl.element.hasAttribute('aria-expanded')).toBe(false);
    expect(groupCtrl.element.getAttribute('aria-expanded')).toBe('false');
  });

  // Community 36.3 sets `role="treegrid"` when `hasExpandableMasterRows()` is
  // true, so `aria-expanded` on a master row is valid and gives its state.
  it('keeps aria-expanded on master rows in a treegrid and keeps it current', () => {
    const masterRow = master('master', { id: 'master' });
    masterRow.master = true;
    const masterCtrl = makeRowCtrl(masterRow);
    // The grid body has not set the role yet: this bean can run first on `modelUpdated`.
    const gridBodyCtrl = { isTreeGrid: false };
    const { beans } = makeBeanHarness(MasterDetailService, {
      gridOptions: { masterDetail: true },
      beans: {
        rowModel: { forEachNode: (callback: (node: RowNode) => void) => callback(masterRow) },
        ctrlsSvc: { get: () => gridBodyCtrl },
        rowRenderer: { getAllRowCtrls: () => [masterCtrl] },
      },
    });
    const dispatch = (type: string) => (beans.eventSvc as unknown as { dispatchEvent(event: { type: string }): void }).dispatchEvent({ type });

    masterRow.expanded = true;
    dispatch('modelUpdated');
    expect(masterCtrl.element.getAttribute('aria-expanded')).toBe('true');

    gridBodyCtrl.isTreeGrid = true;
    masterRow.expanded = false;
    dispatch('displayedRowsChanged');
    expect(masterCtrl.element.getAttribute('aria-expanded')).toBe('false');
  });
});
