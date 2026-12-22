import type { BeanCollection, _ReactionSlot } from 'ag-grid-community';
import { STAGE_MAP } from '@libregrid/core';
import {
  BeanStub,
  RowNode,
  _addGridCommonParams,
  _getClientSideRowModel,
  type DetailGridInfo,
  type IMasterDetailService,
  type NamedBean,
  type _RefreshModelParams as RefreshModelParams,
  type RowCtrl,
} from 'ag-grid-community';

interface CachedDetail {
  info: DetailGridInfo;
  gui: HTMLElement;
  destroy: () => void;
}

type MasterDetailEvent = 'masterChanged';

/** Owns master flags, detail-row nodes, and bounded cached detail grids. */
export class MasterDetailService
  extends BeanStub<MasterDetailEvent>
  implements IMasterDetailService, NamedBean
{
  public beanName = 'masterDetailSvc' as const;
  public applyOptions(): void { this.onMasterOptionsChanged(); }
  public onRowDataChanged(node: RowNode): void { this.setMaster(node, false, true); }
  public optionReactions!: _ReactionSlot;
  public wireBeans(beans: BeanCollection): void {
    this.optionReactions = beans.syncSvc.reactions.add({ refresh: ['masterDetail', 'isRowMaster'] }, ['rows']);
  }

  public readonly store: Record<string, DetailGridInfo | undefined> = Object.create(null);
  private readonly cache = new Map<string, CachedDetail>();
  private masterChangedPending = false;

  public postConstruct(): void {
    const syncAria = () => this.syncMasterRowAriaExpanded();
    this.addManagedEventListeners({
      modelUpdated: syncAria,
      displayedRowsChanged: syncAria,
      // A removed master row can change the answer of `hasExpandableMasterRows`.
      rowDataUpdated: () => this.notifyMasterChanged(),
    });
    syncAria();
  }

  public override destroy(): void {
    for (const cached of this.cache.values()) cached.destroy();
    this.cache.clear();
    super.destroy();
  }

  /**
   * Community 36.3 sets `role="treegrid"` on the grid when this returns true
   * (`GridBodyCtrl.setGridRole`). True when master/detail is enabled and the
   * row model holds at least one master row.
   */
  public hasExpandableMasterRows(): boolean {
    if (this.gos.get('masterDetail') !== true) return false;
    const rowModel = this.beans.rowModel as { forEachNode?: (callback: (node: RowNode) => void) => void } | undefined;
    let found = false;
    rowModel?.forEachNode?.((node) => {
      if (!found && node.master && !node.detail) found = true;
    });
    return found;
  }

  /**
   * Sends `masterChanged` once per task after the master rows changed. The
   * grid body listens to it (SSRM) to set `role="treegrid"` again; listeners
   * read the final state of the batch.
   */
  private notifyMasterChanged(): void {
    if (this.masterChangedPending) return;
    this.masterChangedPending = true;
    void Promise.resolve().then(() => {
      this.masterChangedPending = false;
      if (this.isAlive()) this.dispatchLocalEvent({ type: 'masterChanged' });
    });
  }

  /** `isRowMaster` and `masterDetail` decide which rows are master rows: set the flags again. */
  private onMasterOptionsChanged(): void {
    const csrm = _getClientSideRowModel(this.beans);
    if (csrm) csrm.refreshModel({ step: STAGE_MAP });
    this.notifyMasterChanged();
  }

  /**
   * Keeps `aria-expanded` on rendered master rows valid for the grid role.
   *
   * ARIA allows `aria-expanded` on a row only inside a `treegrid`. From 36.2
   * Community sets the attribute on every expandable row, master rows
   * included. Community 36.3 also sets `role="treegrid"` when master rows
   * exist, so there the attribute is valid and gives the disclosure state:
   * keep it, and keep it current when a row expands or collapses. Earlier
   * versions keep `role="grid"`, so remove it there (see ag-grid#12892).
   * Grouping rows are not changed.
   */
  private syncMasterRowAriaExpanded(): void {
    const rowRenderer = this.beans.rowRenderer;
    if (!rowRenderer) return;
    let treeGrid: boolean | undefined;
    for (const rowCtrl of rowRenderer.getAllRowCtrls()) {
      const node = rowCtrl.rowNode;
      if (!node.master || node.group) continue;
      const element = rowCtrl.getGui()?.element;
      if (!element) continue;
      treeGrid ??= this.isTreeGrid();
      if (treeGrid) element.setAttribute('aria-expanded', String(!!node.expanded));
      else element.removeAttribute('aria-expanded');
    }
  }

  /**
   * True when the grid has, or is about to get, `role="treegrid"`. Only 36.3
   * and later have `GridBodyCtrl.isTreeGrid`; they also use
   * `hasExpandableMasterRows` to set the role. This bean can run before the
   * grid body on `modelUpdated`, so do not rely on `isTreeGrid` alone.
   */
  private isTreeGrid(): boolean {
    const gridBody = this.beans.ctrlsSvc?.get('gridBodyCtrl') as { isTreeGrid?: unknown } | undefined;
    if (typeof gridBody?.isTreeGrid !== 'boolean') return false;
    return gridBody.isTreeGrid || this.hasExpandableMasterRows();
  }

  public setupDetailRowAutoHeight(_rowCtrl: RowCtrl, eDetailGui: HTMLElement): void {
    if (this.gos.get('detailRowAutoHeight') !== true) return;
    const node = (_rowCtrl as unknown as { rowNode?: RowNode }).rowNode;
    const height = Math.max(1, Math.ceil(eDetailGui.getBoundingClientRect().height));
    if (node) node.setRowHeight(height);
  }

  public setMaster(row: RowNode, created: boolean, updated: boolean): void {
    const enabled = this.gos.get('masterDetail') === true && row.data !== undefined;
    const callback = this.gos.get('isRowMaster') as ((params: object) => boolean) | undefined;
    const master = enabled && (callback ? !!callback(_addGridCommonParams(this.gos, { data: row.data, rowNode: row })) : true);
    if (row.master !== master) this.notifyMasterChanged();
    if (!master) {
      row.master = false;
      if (row.detailNode) this.removeDetail(row);
      return;
    }
    row.master = true;
    if (created) row.expanded = this.isMasterOpenByDefault(row);
    if (updated && row.detailNode?.detailGridInfo) {
      // The cell renderer receives the same refresh request from the row
      // renderer; this marker lets it distinguish a master data update.
      (row.detailNode as RowNode & { __lgrMasterUpdated?: boolean }).__lgrMasterUpdated = true;
    }
  }

  public getDetail(masterNode: RowNode): RowNode | null {
    if (!masterNode.master || !masterNode.expanded) return null;
    if (masterNode.detailNode) return masterNode.detailNode;
    const node = new RowNode(this.beans);
    const id = `detail_${masterNode.id ?? masterNode.sourceRowIndex}`;
    node.id = id;
    node.detail = true;
    node.group = false;
    node.parent = masterNode;
    node.level = masterNode.level + 1;
    node.uiLevel = node.level;
    node.data = masterNode.data;
    node.sourceRowIndex = masterNode.sourceRowIndex;
    node.detailGridInfo = { id };
    const height = this.gos.get('detailRowHeight');
    if (typeof height === 'number' && height > 0) node.setRowHeight(height);
    masterNode.detailNode = node;
    masterNode.detailGridInfo = node.detailGridInfo;
    return node;
  }

  public refreshModel(_params: RefreshModelParams): void {
    const rowModel = this.beans.rowModel as { forEachNode?: (callback: (node: RowNode) => void) => void };
    rowModel.forEachNode?.((node) => {
      if (node.master && !node.expanded && node.detailNode) this.removeDetail(node);
    });
  }

  public addDetail(id: string, info: DetailGridInfo): void { this.store[id] = info; }
  public removeDetailInfo(id: string): void { delete this.store[id]; }

  public releaseDetail(id: string, cached: CachedDetail): void {
    this.removeDetailInfo(id);
    if (this.gos.get('keepDetailRows') !== true) { cached.destroy(); return; }
    this.cache.delete(id);
    this.cache.set(id, cached);
    const maximum = this.gos.get('keepDetailRowsCount');
    const limit = typeof maximum === 'number' && maximum >= 0 ? maximum : 10;
    while (this.cache.size > limit) {
      const oldestId = this.cache.keys().next().value as string | undefined;
      if (!oldestId) break;
      const oldest = this.cache.get(oldestId);
      this.cache.delete(oldestId);
      oldest?.destroy();
    }
  }

  public takeCachedDetail(id: string): CachedDetail | undefined {
    const cached = this.cache.get(id);
    if (cached) this.cache.delete(id);
    return cached;
  }

  private removeDetail(master: RowNode): void {
    const detail = master.detailNode;
    if (!detail) return;
    this.removeDetailInfo(detail.id!);
    master.detailNode = undefined;
    master.detailGridInfo = null;
  }

  private isMasterOpenByDefault(rowNode: RowNode): boolean {
    const callback = this.gos.get('isMasterOpenByDefault') as ((params: object) => boolean) | undefined;
    if (callback) return !!callback(_addGridCommonParams(this.gos, { rowNode, data: rowNode.data, level: rowNode.level }));
    const depth = this.gos.get('masterDefaultExpanded');
    return depth === -1 || (typeof depth === 'number' && rowNode.level < depth);
  }
}
