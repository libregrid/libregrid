import type { BeanCollection, _ReactionSlot } from 'ag-grid-community';
import {
  BeanStub,
  type _IRowNodeFlattenStage,
  type GridOptions,
  type _RefreshModelParams as RefreshModelParams,
  type NamedBean,
  type RowNode,
  _getClientSideRowModel,
} from 'ag-grid-community';
import type { FooterService } from './footerService';

export class FlattenStage extends BeanStub implements _IRowNodeFlattenStage, NamedBean {
  beanName = 'flattenStage' as const;
  public optionReactions!: _ReactionSlot;
  public wireBeans(beans: BeanCollection): void {
    this.optionReactions = beans.syncSvc.reactions.add({ refresh: this.refreshProps }, ['rows', 'rowModel']);
  }

  readonly step = 'map' as const;
  readonly refreshProps: (keyof GridOptions)[] | null = [
    'groupHideOpenParents',
    'groupHideParentOfSingleChild',
    'groupTotalRow',
    'grandTotalRow',
  ];

  public execute(): RowNode[] {
    const csrm = _getClientSideRowModel(this.beans);
    const rootNode = csrm?.rootNode;
    if (!rootNode) return [];

    const result: RowNode[] = [];
    const footerSvc = this.beans.footerSvc;
    const push = (n: RowNode) => result.push(n);
    footerSvc?.addTotalRows(result.length, rootNode, push, true, true, 'top');
    this.beans.masterDetailSvc?.refreshModel({} as RefreshModelParams);
    this.flatten(rootNode, result);
    footerSvc?.addTotalRows(result.length, rootNode, push, true, true, 'bottom');
    // The pinned row model pins the grand total row from this node on
    // `modelUpdated`. `setGrandTotalNode` is new in 36.3; earlier versions do
    // not pin grand totals, so skip the call there.
    const pinnedRowModel = this.beans.pinnedRowModel as
      | { setGrandTotalNode?: (node: RowNode | undefined) => void }
      | undefined;
    if (pinnedRowModel?.setGrandTotalNode) {
      const grandTotal = (footerSvc as Partial<FooterService> | undefined)?.getGrandTotalNode?.(rootNode);
      pinnedRowModel.setGrandTotalNode(grandTotal);
    }
    return result;
  }

  /**
   * `groupHideParentOfSingleChild`: collapses a chain of groups whose only
   * child is itself a lone group (or, for `'leafGroupsOnly'`, whose only
   * child is a leaf) down to the node that should actually represent the
   * branch — its own row is never emitted.
   */
  private resolveDisplayNode(node: RowNode): RowNode {
    const mode = this.gos.get('groupHideParentOfSingleChild');
    if (!mode) return node;

    let current = node;
    while (current.group) {
      const children =
        current.childrenAfterSort ??
        current.childrenAfterAggFilter ??
        current.childrenAfterFilter ??
        current.childrenAfterGroup;
      if (children?.length !== 1) break;
      const only = children[0]!;
      const hide = mode === true || (mode === 'leafGroupsOnly' && !only.group);
      if (!hide) break;
      current = only;
    }
    return current;
  }

  private flatten(node: RowNode, out: RowNode[]): void {
    // childrenAfterSort takes priority: it's the order GroupSortStage (or,
    // pre-grouping, Community's own sortStage on the root) actually produced.
    // Earlier fields are pre-sort fallbacks for when no sort stage ran yet.
    const children =
      node.childrenAfterSort ?? node.childrenAfterAggFilter ?? node.childrenAfterFilter ?? node.childrenAfterGroup;
    if (!children) return;

    const hideOpenParents = this.gos.get('groupHideOpenParents') === true;
    const footerSvc = this.beans.footerSvc;
    const push = (n: RowNode) => out.push(n);

    for (const rawChild of children) {
      const child = rawChild.group ? this.resolveDisplayNode(rawChild) : rawChild;

      const pushRowAndDetail = (row: RowNode) => {
        this.beans.masterDetailSvc?.setMaster(row, row.master !== true, false);
        out.push(row);
        const detail = this.beans.masterDetailSvc?.getDetail(row);
        if (detail) out.push(detail);
      };

      if (!child.group) {
        pushRowAndDetail(child);
        continue;
      }

      // groupHideOpenParents: an expanded group's own row is hidden; its
      // value reappears on the first child via
      // ShowRowGroupColsValueService.getDisplayedNode.
      if (!(hideOpenParents && child.expanded)) {
        pushRowAndDetail(child);
      }
      if (child.expanded) {
        // groupTotalRow: footerSvc no-ops unless the group is expanded and
        // groupTotalRow resolves to this position for this node.
        footerSvc?.addTotalRows(out.length, child, push, true, false, 'top');
        this.flatten(child, out);
        footerSvc?.addTotalRows(out.length, child, push, true, false, 'bottom');
      }
    }
  }
}
