import {
  BeanStub,
  _createUserColumn,
  type ColumnTreePadder,
  type AgColumn,
  type AgProvidedColumnGroup,
  type ColDef,
  type ColumnEventType,
  type ColumnIdAllocator,
  type ColumnState,
  type ColumnTreeBuild,
  type IUserColumnsService,
  type NamedBean,
  type UserColumnState,
  type CalculatedExpressionError,
  type UserColumnProperty,
} from 'ag-grid-community';
import type {
  CalculatedColumnsService,
  UserColumnEntry,
  UserColumnServiceLike,
} from './calculatedColumnsService';

type CopyState = Extract<UserColumnState, { type: 'duplicate' }>;

/** Community 37 delegates user-column persistence and the column build hook to this bean. */
export class UserColumnsService
  extends BeanStub
  implements NamedBean, IUserColumnsService, UserColumnServiceLike
{
  readonly beanName = 'userColsSvc' as const;
  private readonly entries = new Map<string, UserColumnEntry>();
  private readonly copies = new Map<string, CopyState>();
  private readonly parkedCopies = new Map<string, CopyState>();
  private instances: AgColumn[] = [];
  private pending: AgColumn[] = [];
  private readonly placed = new Set<string>();
  private enabled = () => false;
  private owned = new Set<string>();

  private get calculated() {
    return this.beans.calculatedColsSvc as CalculatedColumnsService;
  }

  registerOwner(isEnabled: () => boolean, properties: readonly string[]): void {
    this.enabled = isEnabled;
    this.owned = new Set(properties);
  }
  hasUserColumns(): boolean {
    return this.copies.size > 0 || (this.entries.size > 0 && this.enabled());
  }
  isDeclared(id: string): boolean {
    return !this.isCreated(id);
  }
  isCreated(id: string): boolean {
    return this.copies.has(id) || this.entries.get(id)?.created === true;
  }
  getSourceColId(id: string): string | null {
    return this.copies.get(id)?.sourceColId ?? null;
  }
  getEntry(id: string) {
    return this.entries.get(id);
  }
  forEachEntry(fn: (entry: UserColumnEntry, id: string) => void): void {
    this.entries.forEach(fn);
  }
  setCreatedColumn(
    id: string,
    properties: ColDef,
    parentGroupId: string | null,
    error?: CalculatedExpressionError,
  ): void {
    this.entries.set(id, {
      created: true,
      properties,
      parentGroupId,
      ...(error && { calculatedExpressionError: error }),
    });
  }
  setOverride(id: string, properties: ColDef, error?: CalculatedExpressionError): void {
    this.entries.set(id, { properties, ...(error && { calculatedExpressionError: error }) });
  }
  removeColumn(id: string, declared: boolean): void {
    if (declared) this.entries.set(id, { removed: true });
    else this.entries.delete(id);
    this.placed.delete(id);
  }
  overrideFor(def: ColDef): ColDef | null | undefined {
    const entry = this.entries.get(def.colId ?? def.field ?? '');
    if (!this.enabled() || !entry || entry.created) return;
    return entry.removed ? null : { ...def, ...entry.properties };
  }
  resolveColDef(def: ColDef, id: string): ColDef {
    if (this.copies.has(id)) {
      const copy = { ...def };
      for (const prop of [
        'rowGroup',
        'rowGroupIndex',
        'pivot',
        'pivotIndex',
        'sort',
        'sortIndex',
        'initialRowGroup',
        'initialRowGroupIndex',
        'initialPivot',
        'initialPivotIndex',
        'initialSort',
        'initialSortIndex',
        'checkboxSelection',
        'headerCheckboxSelection',
        'rowDrag',
        'dndSource',
        'calculatedExpression',
      ] as const)
        delete copy[prop];
      return copy;
    }
    const entry = this.entries.get(id);
    return this.enabled() && entry?.created ? { ...def, ...entry.properties } : def;
  }
  getInstances(): AgColumn[] {
    return this.instances;
  }
  beginBuild(ids: ColumnIdAllocator): void {
    for (const id of this.copies.keys()) ids.claim(id);
    if (!this.enabled()) return;
    for (const [id, entry] of this.entries) if (entry.created) ids.claim(id);
  }
  contributeTo(build: ColumnTreeBuild, padder: ColumnTreePadder): AgColumn[] | null {
    this.calculated.contributeTo(build);
    const copies: AgColumn[] = [];
    // Resolve chains source-first, including when Grid State lists a copy before its source.
    const remaining = new Map(this.copies);
    for (const entry of remaining.values()) {
      const chain: CopyState[] = [];
      let next: CopyState | undefined = entry;
      while (next && remaining.delete(next.colId)) {
        chain.push(next);
        next = remaining.get(next.sourceColId);
      }
      for (const state of chain.reverse()) {
        if (build.colsById.has(state.colId)) continue;
        copies.push(this.buildCopy(build, padder, state));
      }
    }
    this.pending = build.columns.filter((col) => this.isCreated(col.colId));
    return copies.length ? copies : null;
  }

  private buildCopy(build: ColumnTreeBuild, padder: ColumnTreePadder, state: CopyState): AgColumn {
    const { colId, sourceColId, parentGroupId } = state;
    const source = build.colsById.get(sourceColId);
    const userDef = source?.getUserProvidedColDef() ?? source?.getColDef();
    const customize = this.gos.get('processDuplicateColDef');
    const colDef = { ...userDef, colId };
    const custom = customize?.(this.gos.addCommon({ colDef, sourceColumn: source ?? null }));
    const def: ColDef = { ...(custom ?? colDef), colId };
    if (!source) {
      def.headerName = '#REF!';
      def.valueGetter = () => '#REF!';
      def.editable = false;
      def.cellDataType = false;
    }

    // A duplicate has its own identity and state, even if its source is sorted or grouped.
    const old = this.instances.find((col) => col.colId === colId && col.isDuplicate());
    const copy = old ?? _createUserColumn(this.beans, def, colId, true, build.buildToken, true);
    if (old) {
      old.buildToken = build.buildToken;
      old.reapplyColDef(def, build.source);
    }
    const parent = source
      ? source.getFirstRealParent()
      : (parentGroupId && build.groupsById.get(parentGroupId)) || null;
    padder.padColumn(copy, parent ? parent.level + 1 : 0, parent);
    const siblings = parent?.children ?? build.columnTree;
    const top = (leaf: AgColumn) => {
      let item: AgColumn | AgProvidedColumnGroup = leaf;
      while (item.getOriginalParent()?.padding) item = item.getOriginalParent()!;
      return item;
    };
    const index = source ? siblings.indexOf(top(source)) : -1;
    siblings.splice(index < 0 ? siblings.length : index + 1, 0, top(copy));
    if (build.columns !== build.columnTree) {
      const last = (node: AgColumn | AgProvidedColumnGroup): AgColumn => {
        if ('children' in node) return last(node.children[node.children.length - 1]!);
        return node;
      };
      const previous = index < 0 ? siblings[siblings.length - 2] : source;
      const position = previous ? build.columns.indexOf(last(previous)) + 1 : build.columns.length;
      build.columns.splice(position, 0, copy);
    }
    build.colsById.set(colId, copy);
    build.colsByKey.set(colId, copy);
    build.colsByDef.set(def, copy);
    return copy;
  }
  commitBuild(): void {
    this.instances = this.pending;
  }
  markPlacedByOrder(order: readonly AgColumn[], start: number, end: number): void {
    for (const col of order.slice(start, end))
      if (this.isCreated(col.colId)) this.placed.add(col.colId);
  }
  seatUserCols(
    cols: AgColumn[],
    byId: Record<string, AgColumn>,
    kept: ReadonlyMap<AgColumn, number> | null,
  ): AgColumn[] {
    if (!kept) this.placed.clear();
    for (const col of this.instances) {
      if (this.placed.has(col.colId) || kept?.has(col)) continue;
      const anchor = this.getSourceColId(col.colId) ?? this.calculated.getAnchor(col.colId);
      const source = anchor && byId[anchor];
      const index = cols.indexOf(col);
      if (!source || source === col || index === -1 || !cols.includes(source)) continue;
      cols.splice(index, 1);
      cols.splice(cols.indexOf(source) + 1, 0, col);
    }
    return cols;
  }
  resetUserColumnDefs(): void {
    this.entries.clear();
    this.placed.clear();
    this.calculated.resetDynamicColumnDefs();
  }
  parkUserColumns(source: ColumnEventType): void {
    if (!this.entries.size && !this.copies.size) return;
    for (const [id, copy] of this.copies) this.parkedCopies.set(id, copy);
    this.copies.clear();
    this.calculated.resetDynamicColumnDefs(true);
    this.entries.clear();
    this.placed.clear();
    this.beans.colModel.rebuildCols(source);
  }
  restoreUserColumnDefs(state: ColumnState[], source: ColumnEventType): void {
    let changed = this.calculated.restoreDynamicColumnDefs(state);
    for (const { colId } of state) {
      const copy = this.parkedCopies.get(colId);
      if (!copy || this.entries.has(colId)) continue;
      this.parkedCopies.delete(colId);
      this.copies.set(colId, copy);
      changed = true;
    }
    if (changed) this.beans.colModel.rebuildCols(source);
  }
  getUserColumnsState(): UserColumnState[] | undefined {
    if (!this.entries.size && !this.copies.size) return;
    const calculated = Array.from(this.entries, ([colId, { properties, ...entry }]) => {
      const props = Object.entries(properties ?? {})
        .filter(([key]) => this.owned.has(key))
        .map(([property, value]) => ({ property, value }) as UserColumnProperty);
      return {
        colId,
        type: 'calculated' as const,
        ...entry,
        ...(props.length && { properties: props }),
      };
    });
    return [...calculated, ...Array.from(this.copies.values(), (copy) => ({ ...copy }))];
  }
  setUserColumnsState(states: UserColumnState[] | undefined, source: ColumnEventType): void {
    if (!states?.length && !this.entries.size && !this.copies.size) return;
    this.copies.clear();
    this.parkedCopies.clear();
    this.resetUserColumnDefs();
    for (const state of states ?? []) {
      if (this.entries.has(state.colId) || this.copies.has(state.colId)) continue;
      if (state.type === 'duplicate') {
        this.copies.set(state.colId, { ...state });
        continue;
      }
      const { colId, properties, created, parentGroupId, calculatedExpressionError: error } = state;
      const def = Object.fromEntries(
        (properties ?? [])
          .filter((p) => this.owned.has(p.property))
          .map((p) => [p.property, p.value]),
      );
      if (state.removed) this.removeColumn(colId, true);
      else if (created) this.setCreatedColumn(colId, def, parentGroupId ?? null, error);
      else this.setOverride(colId, def, error);
    }
    this.calculated.adoptUserColumns();
    this.beans.colModel.rebuildCols(source);
  }
}
