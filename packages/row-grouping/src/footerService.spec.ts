/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { makeBeanHarness } from '@libregrid/core/testing';
import type { Column, IRowNode, RowNode } from 'ag-grid-community';
import type { GridOptions } from 'ag-grid-community';
import { FooterService } from './footerService';

function makeNode(overrides: Record<string, unknown> = {}): RowNode {
  return { expanded: true, ...overrides } as unknown as RowNode;
}

const harness = (gridOptions: Partial<GridOptions> = {}, beans: Record<string, unknown> = {}) =>
  makeBeanHarness(FooterService, { gridOptions, beans });

describe('FooterService', () => {
  describe('addTotalRows', () => {
    it('returns startIndex unchanged when footer nodes are not included', () => {
      const { bean, destroy } = harness({ grandTotalRow: 'top' });
      const callback = vi.fn();
      expect(bean.addTotalRows(3, makeNode(), callback, false, true, 'top')).toBe(3);
      expect(callback).not.toHaveBeenCalled();
      destroy();
    });

    it('skips a collapsed non-root group', () => {
      const { bean, destroy } = harness({ groupTotalRow: 'top' });
      const callback = vi.fn();
      const node = makeNode({ expanded: false });
      expect(bean.addTotalRows(3, node, callback, true, false, 'top')).toBe(3);
      expect(callback).not.toHaveBeenCalled();
      destroy();
    });

    it('skips when the configured position does not match the requested position', () => {
      const { bean, destroy } = harness({ grandTotalRow: 'bottom' });
      const callback = vi.fn();
      expect(bean.addTotalRows(3, makeNode(), callback, true, true, 'top')).toBe(3);
      expect(callback).not.toHaveBeenCalled();
      destroy();
    });

    it('emits the grand total footer at the matching position and syncs aggData', () => {
      const { bean, destroy } = harness({ grandTotalRow: 'top' });
      const footer = { aggData: undefined } as unknown as RowNode;
      const node = makeNode({ aggData: { sales: 5 }, sibling: footer });
      const callback = vi.fn();
      expect(bean.addTotalRows(3, node, callback, true, true, 'top')).toBe(4);
      expect(callback).toHaveBeenCalledWith(footer, 3);
      expect(footer.aggData).toBe(node.aggData);
      destroy();
    });

    it('emits a group total footer for an expanded group', () => {
      const { bean, destroy } = harness({ groupTotalRow: 'top' });
      const footer = {} as unknown as RowNode;
      const node = makeNode({ expanded: true, sibling: footer });
      const callback = vi.fn();
      expect(bean.addTotalRows(0, node, callback, true, false, 'top')).toBe(1);
      expect(callback).toHaveBeenCalledWith(footer, 0);
      destroy();
    });
  });

  describe('getGrandTotalNode', () => {
    it('returns undefined when grandTotalRow is not set', () => {
      const { bean, destroy } = harness();
      expect(bean.getGrandTotalNode(makeNode())).toBeUndefined();
      destroy();
    });

    it('returns the root total row for inline and pinned positions', () => {
      for (const grandTotalRow of ['top', 'bottom', 'pinnedTop', 'pinnedBottom'] as const) {
        const { bean, destroy } = harness({ grandTotalRow });
        const footer = {} as unknown as RowNode;
        const root = makeNode({ aggData: { sales: 5 }, sibling: footer });
        expect(bean.getGrandTotalNode(root)).toBe(footer);
        expect(footer.aggData).toBe(root.aggData);
        destroy();
      }
    });

    it('re-syncs aggData on the pinned copy of the total row', () => {
      const { bean, destroy } = harness({ grandTotalRow: 'pinnedTop' });
      const pinnedCopy = { aggData: { sales: 1 } } as unknown as RowNode;
      const footer = { pinnedSibling: pinnedCopy } as unknown as RowNode;
      const root = makeNode({ aggData: { sales: 9 }, sibling: footer });
      bean.getGrandTotalNode(root);
      expect(pinnedCopy.aggData).toBe(root.aggData);
      destroy();
    });
  });

  describe('pinned grand total refresh', () => {
    it('refreshes the pinned copy of the grand total row on modelUpdated', () => {
      const pinned = { rowPinned: 'top' } as unknown as RowNode;
      const rootNode = { sibling: { pinnedSibling: pinned } };
      const rowRenderer = { refreshRowByNode: vi.fn() };
      const rowModel = { getType: () => 'clientSide', rootNode };
      const { beans, destroy } = harness({ grandTotalRow: 'pinnedTop' }, { rowModel, rowRenderer });
      beans.eventSvc.dispatchEvent({ type: 'modelUpdated' } as never);
      expect(rowRenderer.refreshRowByNode).toHaveBeenCalledWith(pinned);
      destroy();
    });

    it('does nothing when the grand total row is not pinned', () => {
      const rootNode = { sibling: {} };
      const rowRenderer = { refreshRowByNode: vi.fn() };
      const rowModel = { getType: () => 'clientSide', rootNode };
      const { beans, destroy } = harness({ grandTotalRow: 'bottom' }, { rowModel, rowRenderer });
      beans.eventSvc.dispatchEvent({ type: 'modelUpdated' } as never);
      expect(rowRenderer.refreshRowByNode).not.toHaveBeenCalled();
      destroy();
    });
  });

  describe('getTopDisplayIndex', () => {
    const defaultIndex = (i: number) => i * 10;

    it('adds 1 when the grand total row sits at the top of rowsToDisplay', () => {
      const { bean, destroy } = harness({ grandTotalRow: 'top' });
      const rows = [{ footer: true } as unknown as RowNode];
      expect(bean.getTopDisplayIndex(rows, 2, [], defaultIndex)).toBe(21);
      destroy();
    });

    it('adds 0 when rowsToDisplay does not start with a footer', () => {
      const { bean, destroy } = harness({ grandTotalRow: 'top' });
      const rows = [{ footer: false } as unknown as RowNode];
      expect(bean.getTopDisplayIndex(rows, 2, [], defaultIndex)).toBe(20);
      expect(bean.getTopDisplayIndex([], 2, [], defaultIndex)).toBe(20);
      destroy();
    });

    it('adds 0 when the grand total row is not positioned at top', () => {
      const { bean, destroy } = harness({ grandTotalRow: 'bottom' });
      const rows = [{ footer: true } as unknown as RowNode];
      expect(bean.getTopDisplayIndex(rows, 2, [], defaultIndex)).toBe(20);
      destroy();
    });
  });

  describe('total prefix helpers', () => {
    it('getTotalValue returns the literal Total', () => {
      const { bean, destroy } = harness();
      expect(bean.getTotalValue(123)).toBe('Total');
      destroy();
    });

    it('doesCellShowTotalPrefix requires a footer node and an undefined or showRowGroup column', () => {
      const { bean, destroy } = harness();
      const footer = { footer: true } as unknown as IRowNode;
      const normal = { footer: false } as unknown as IRowNode;
      const showCol = { showRowGroup: true } as unknown as Column;
      const otherCol = { showRowGroup: 'country' } as unknown as Column;

      expect(bean.doesCellShowTotalPrefix(normal)).toBe(false);
      expect(bean.doesCellShowTotalPrefix(footer)).toBe(true);
      expect(bean.doesCellShowTotalPrefix(footer, showCol)).toBe(true);
      expect(bean.doesCellShowTotalPrefix(footer, otherCol)).toBe(false);
      expect(bean.doesCellShowTotalPrefix(normal, showCol)).toBe(false);
      destroy();
    });

    it('applyTotalPrefix returns Total for prefixed footer cells', () => {
      const { bean, destroy } = harness();
      const footer = { footer: true } as unknown as IRowNode;
      const showCol = { showRowGroup: true } as unknown as Column;
      expect(bean.applyTotalPrefix(300, '300', footer, showCol)).toBe('Total');
      destroy();
    });

    it('applyTotalPrefix falls back to the formatted value, then the raw value, then empty string', () => {
      const { bean, destroy } = harness();
      const normal = { footer: false } as unknown as IRowNode;
      const col = { showRowGroup: true } as unknown as Column;
      expect(bean.applyTotalPrefix(300, '£300', normal, col)).toBe('£300');
      expect(bean.applyTotalPrefix(300, null, normal, col)).toBe('300');
      expect(bean.applyTotalPrefix(null, null, normal, col)).toBe('');
      destroy();
    });
  });
});
