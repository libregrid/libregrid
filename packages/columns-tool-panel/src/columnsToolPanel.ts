import type {
  ColDef,
  ColGroupDef,
  Column,
  ColumnPinnedType,
  ColumnChooserParams,
  ColumnToolPanelAction,
  GridApi,
  IColumnToolPanel,
  IToolPanelParams,
  IToolPanelColumnCompParams,
  IconName,
} from 'ag-grid-community';
import { changeRowGroupsFromUi, getLockedGroupCount, iconSvg } from '@libregrid/core';
import {
  attachColumnsToolPanelDragDrop,
  detachColumnsToolPanelDragDrop,
} from './columnsToolPanelDragDropAdapter';

type PanelParams = Partial<IToolPanelColumnCompParams> & IToolPanelParams & { api: GridApi };
type GridEventName = 'columnVisible' | 'columnPinned' | 'columnEverythingChanged' | 'columnsReset' | 'columnRowGroupChanged' | 'columnValueChanged' | 'columnPivotChanged' | 'columnPivotModeChanged' | 'columnMoved';
type ColumnApi = Pick<GridApi, 'setColumnsVisible' | 'setColumnsPinned' | 'getAllGridColumns'> & Partial<Pick<GridApi,
  'getColumnDefs' | 'moveColumns' | 'getDisplayNameForColumn' | 'getRowGroupColumns' | 'getValueColumns' | 'getPivotColumns' | 'addRowGroupColumns' |
  'removeRowGroupColumns' | 'addValueColumns' | 'removeValueColumns' | 'addPivotColumns' | 'removePivotColumns' | 'setRowGroupColumns' | 'setValueColumns' | 'setPivotColumns' | 'getGridOption' | 'setGridOption' |
  'addEventListener' | 'removeEventListener'
>>;
type ColumnDef = Pick<ColDef, 'field' | 'headerName' | 'colId' | 'suppressColumnsToolPanel' | 'toolPanelClass' | 'enableRowGroup' | 'enableValue' | 'enablePivot'>;
type ColumnTreeNode = ColumnLeaf | ColumnGroup;
let nextPanelId = 0;

interface ColumnLeaf {
  kind: 'leaf';
  column: Column;
}

interface ColumnGroup {
  kind: 'group';
  id: string;
  label: string;
  children: ColumnTreeNode[];
  leaves: Column[];
}

/**
 * Framework-neutral Columns tool panel component.
 *
 * @feature Columns Tool Panel
 */
export class ColumnsToolPanel implements IColumnToolPanel {
  private readonly gui = document.createElement('section');
  private readonly panelId = nextPanelId++;
  private api: ColumnApi | undefined;
  private hasGrouping = false;
  private hasPivot = false;
  private params: PanelParams | undefined;
  private search = '';
  private customLayout: (ColDef | ColGroupDef)[] | undefined;
  private readonly sectionVisibility = new Map<string, boolean>();
  private readonly groupExpansion = new Map<string, boolean>();
  private readonly eventListeners = new Map<GridEventName, () => void>();
  private pendingVisibility: Map<string, boolean> | undefined;
  private pendingPinned: Map<string, ColumnPinnedType> | undefined;
  private pendingRowGroupColumns: Column[] | undefined;
  private pendingValueColumns: Column[] | undefined;
  private pendingPivotColumns: Column[] | undefined;
  private draggedColumn: Column | undefined;
  private applyingPendingChanges = false;

  public constructor() {
    this.gui.className = 'lgr-columns-tool-panel';
    this.gui.setAttribute('aria-label', 'Columns tool panel');
  }

  public init(params: PanelParams): void {
    this.removeApiListeners();
    this.params = params;
    this.api = params.api as ColumnApi;
    // Grid API stubs can exist even when the corresponding module is absent.
    this.hasGrouping = params.api.isModuleRegistered?.('RowGroupingModule') ?? true;
    this.hasPivot = params.api.isModuleRegistered?.('PivotModule') ?? true;
    const initialState = params.initialState as { expandedGroupIds?: string[] } | undefined;
    this.groupExpansion.clear();
    for (const groupId of initialState?.expandedGroupIds ?? []) this.groupExpansion.set(groupId, true);
    this.clearPendingChanges();
    this.addApiListeners();
    this.render();
  }

  public getGui(): HTMLElement {
    return this.gui;
  }

  public refresh(params: IToolPanelParams): boolean {
    if (this.params) this.params = { ...this.params, ...params };
    this.render();
    return true;
  }

  public destroy(): void {
    this.removeApiListeners();
    detachColumnsToolPanelDragDrop(this.gui);
    this.gui.replaceChildren();
  }

  public expandColumnGroups(groupIds?: string[]): void {
    this.setGroupsExpanded(groupIds, true);
    this.params?.onStateUpdated();
  }

  public collapseColumnGroups(groupIds?: string[]): void {
    this.setGroupsExpanded(groupIds, false);
    this.params?.onStateUpdated();
  }

  public setColumnLayout(colDefs: (ColDef | ColGroupDef)[]): void {
    this.customLayout = colDefs;
    this.render();
  }

  public syncLayoutWithGrid(): void {
    if (!this.params?.suppressSyncLayoutWithGrid) this.customLayout = undefined;
    this.render();
  }

  public setPivotModeSectionVisible(visible: boolean): void {
    this.setSectionVisible('pivot-mode', visible);
  }

  public setRowGroupsSectionVisible(visible: boolean): void {
    this.setSectionVisible('row-groups', visible);
  }

  public setValuesSectionVisible(visible: boolean): void {
    this.setSectionVisible('values', visible);
  }

  public setPivotSectionVisible(visible: boolean): void {
    this.setSectionVisible('pivots', visible);
  }

  public getState(): { expandedGroupIds: string[] } {
    return { expandedGroupIds: this.getGroups().filter((group) => this.isGroupExpanded(group)).map((group) => group.id) };
  }

  private setSectionVisible(section: string, visible: boolean): void {
    this.sectionVisibility.set(section, visible);
    this.render();
  }

  private render(): void {
    const api = this.api;
    if (!api) return;
    this.gui.replaceChildren();
    this.appendHeaderControls();
    if (!this.params?.suppressColumnExpandAll && this.getGroups().length > 0) this.appendColumnExpandControls();
    if (this.hasPivot && !this.params?.suppressPivotMode && this.isVisible('pivot-mode')) this.appendPivotMode();
    this.appendColumnList();
    if (this.hasGrouping && !this.params?.suppressRowGroups && this.isVisible('row-groups')) this.appendFunctionSection('Row Groups', 'group');
    if (this.hasGrouping && !this.params?.suppressValues && this.isVisible('values')) this.appendFunctionSection('Values', 'value');
    if (this.hasPivot && !this.params?.suppressPivots && this.isVisible('pivots')) this.appendFunctionSection('Column Labels (Pivot)', 'pivot');
    if (this.isDeferredActionsEnabled()) this.appendActionButtons();
    attachColumnsToolPanelDragDrop(this.gui);
  }

  /**
   * Top area: the select-all checkbox and the search input share one row,
   * like the native panel header. Each control is suppressed independently.
   */
  private appendHeaderControls(): void {
    const header = document.createElement('div');
    header.className = 'lgr-columns-header';
    if (!this.params?.suppressColumnSelectAll) {
      const columns = this.getColumnsMatchingSearch();
      const visible = columns.filter((column) => this.isColumnVisible(column)).length;
      const { wrapper, input } = this.createCheckbox(
        'Select all columns',
        visible === columns.length && visible > 0,
        (checked) => this.setVisibleColumns(checked),
      );
      input.indeterminate = visible > 0 && visible < columns.length;
      input.title = 'Select all columns';
      header.appendChild(wrapper);
    }
    if (!this.params?.suppressColumnFilter) {
      const wrapper = document.createElement('div');
      wrapper.className = 'lgr-search';
      const icon = document.createElement('span');
      icon.className = 'lgr-search-icon';
      icon.innerHTML = iconSvg('search') ?? '';
      const input = document.createElement('input');
      input.type = 'search';
      input.className = 'lgr-input';
      input.value = this.search;
      input.placeholder = 'Search...';
      input.setAttribute('aria-label', 'Search columns');
      input.addEventListener('input', () => {
        const caret = input.selectionStart;
        this.search = input.value;
        this.render();
        // render() rebuilds the input — restore focus and the caret so typing
        // never drops out of the search box.
        const next = this.gui.querySelector<HTMLInputElement>('.lgr-search input');
        next?.focus();
        if (caret !== null) next?.setSelectionRange(caret, caret);
      });
      wrapper.append(icon, input);
      header.appendChild(wrapper);
    }
    if (header.children.length > 0) this.gui.appendChild(header);
  }

  private appendColumnExpandControls(): void {
    const toolbar = document.createElement('div');
    toolbar.className = 'lgr-columns-toolbar lgr-columns-expand-toolbar';
    toolbar.append(this.createButton('Expand all column groups', () => this.expandColumnGroups(), 'lgr-button'));
    toolbar.append(this.createButton('Collapse all column groups', () => this.collapseColumnGroups(), 'lgr-button'));
    this.gui.appendChild(toolbar);
  }

  private appendActionButtons(): void {
    const actions: ColumnToolPanelAction[] = this.params?.buttons ?? [];
    const toolbar = document.createElement('div');
    toolbar.className = 'lgr-columns-actions';
    if (actions.includes('apply')) toolbar.append(this.createButton('Apply', () => this.applyPendingChanges(), 'lgr-button'));
    if (actions.includes('cancel')) toolbar.append(this.createButton('Cancel', () => this.cancelPendingChanges(), 'lgr-button'));
    this.gui.appendChild(toolbar);
  }

  private appendColumnList(): void {
    const list = document.createElement('div');
    list.className = 'lgr-columns-list';
    list.setAttribute('aria-label', 'Column visibility');
    list.setAttribute('role', 'tree');
    const definitions = this.api?.getColumnDefs?.();
    const columns = definitions ? this.appendColumnTree(list, this.buildColumnTree(this.customLayout ?? definitions)) : this.appendFlatColumns(list);
    const status = document.createElement('div');
    status.className = 'lgr-columns-status';
    status.setAttribute('role', 'status');
    status.textContent = `${columns.length} column${columns.length === 1 ? '' : 's'} available`;
    this.gui.append(list, status);
  }

  private appendFlatColumns(list: HTMLElement): Column[] {
    const columns = this.getColumns().filter((column) => this.matchesSearch(column));
    for (const column of columns) list.appendChild(this.createLeafRow(column, 1));
    return columns;
  }

  private appendColumnTree(list: HTMLElement, tree: ColumnTreeNode[]): Column[] {
    const columns: Column[] = [];
    this.appendTreeNodes(list, tree, 1, columns, false);
    return columns;
  }

  private appendTreeNodes(parent: HTMLElement, nodes: ColumnTreeNode[], depth: number, displayed: Column[], includeAll: boolean): void {
    for (const node of nodes) {
      if (node.kind === 'leaf') {
        if (includeAll || this.matchesSearch(node.column)) {
          parent.appendChild(this.createLeafRow(node.column, depth));
          displayed.push(node.column);
        }
        continue;
      }
      const groupMatches = this.matchesText(node.label);
      if (!includeAll && !groupMatches && !node.children.some((child) => this.nodeMatchesSearch(child))) continue;
      const expanded = this.search.length > 0 || this.isGroupExpanded(node);
      const row = this.createGroupRow(node, depth, expanded);
      parent.appendChild(row);
      if (expanded) {
        const children = document.createElement('div');
        children.className = 'lgr-columns-children';
        children.setAttribute('role', 'group');
        this.appendTreeNodes(children, node.children, depth + 1, displayed, includeAll || groupMatches);
        parent.appendChild(children);
      }
    }
  }

  private createGroupRow(group: ColumnGroup, depth: number, expanded: boolean): HTMLElement {
    const row = document.createElement('div');
    row.className = 'lgr-columns-row lgr-columns-group-row';
    row.setAttribute('role', 'treeitem');
    row.setAttribute('aria-level', String(depth));
    row.setAttribute('aria-expanded', String(expanded));
    row.style.setProperty('--lgr-column-depth', String(depth - 1));
    const toggle = this.createIconButton(
      `${expanded ? 'Collapse' : 'Expand'} ${group.label}`,
      expanded ? 'columnGroupOpened' : 'columnGroupClosed',
      () => {
        this.groupExpansion.set(group.id, !this.isGroupExpanded(group));
        this.params?.onStateUpdated();
        this.render();
      },
    );
    toggle.className = 'lgr-icon-button lgr-columns-group-toggle';
    toggle.setAttribute('aria-expanded', String(expanded));
    const visible = group.leaves.filter((column) => this.isColumnVisible(column)).length;
    const { wrapper, input } = this.createCheckbox(
      `Show ${group.label}`,
      visible === group.leaves.length && visible > 0,
      (checked) => this.setColumnsVisible(group.leaves, checked),
    );
    input.indeterminate = visible > 0 && visible < group.leaves.length;
    const label = document.createElement('span');
    label.textContent = group.label;
    row.append(toggle, wrapper, label);
    return row;
  }

  private createLeafRow(column: Column, depth: number): HTMLElement {
    const row = document.createElement('div');
    row.className = 'lgr-columns-row';
    row.setAttribute('role', 'treeitem');
    row.setAttribute('aria-level', String(depth));
    row.dataset['columnId'] = this.getColumnId(column);
    row.dataset['columnName'] = this.getColumnName(column);
    row.dataset['columnIndex'] = String(this.getAllColumns().indexOf(column));
    row.style.setProperty('--lgr-column-depth', String(depth - 1));
    const colDef = this.getColDef(column);
    this.applyToolPanelClass(row, column, colDef);
    const name = this.getColumnName(column);
    const { wrapper, input } = this.createCheckbox(`Show ${name}`, this.isColumnVisible(column), (checked) =>
      this.setColumnsVisible([column], checked),
    );
    input.id = `lgr-column-${this.panelId}-${this.getColumnId(column)}`;
    const label = document.createElement('label');
    label.htmlFor = input.id;
    label.textContent = name;
    row.append(wrapper, label);
    const actions = document.createElement('span');
    actions.className = 'lgr-columns-row-actions';
    this.addColumnPinControls(actions, column);
    if (!this.params?.suppressColumnMove) {
      row.dataset['columnMovable'] = 'true';
      this.addColumnDragListeners(row, column);
      this.addColumnMoveControls(actions, column);
    }
    if (actions.children.length > 0) row.appendChild(actions);
    const grip = document.createElement('span');
    grip.className = 'lgr-columns-drag-handle';
    grip.setAttribute('aria-hidden', 'true');
    grip.innerHTML = iconSvg('columnDrag') ?? '';
    row.appendChild(grip);
    return row;
  }

  private addColumnPinControls(container: HTMLElement, column: Column): void {
    const name = this.getColumnName(column);
    if (this.getColumnPinned(column) === null) {
      container.append(
        this.createIconButton(`Pin ${name} left`, 'menuPin', () => this.setColumnPinned(column, 'left')),
        this.createIconButton(`Pin ${name} right`, 'menuPin', () => this.setColumnPinned(column, 'right')),
      );
      return;
    }
    container.append(this.createIconButton(`Unpin ${name}`, 'rowUnpin', () => this.setColumnPinned(column, null)));
  }

  private addColumnDragListeners(row: HTMLElement, column: Column): void {
    row.draggable = true;
    row.addEventListener('dragstart', (event) => {
      this.draggedColumn = column;
      event.dataTransfer?.setData('text/plain', this.getColumnId(column));
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    });
    row.addEventListener('dragend', () => { this.draggedColumn = undefined; });
    row.addEventListener('dragover', (event) => {
      const dragged = this.getDraggedColumn(event);
      if (dragged && dragged !== column) event.preventDefault();
    });
    row.addEventListener('drop', (event) => {
      event.preventDefault();
      const dragged = this.getDraggedColumn(event);
      if (dragged && dragged !== column) this.moveColumn(dragged, this.getAllColumns().indexOf(column));
      this.draggedColumn = undefined;
    });
  }

  private addColumnMoveControls(container: HTMLElement, column: Column): void {
    const index = this.getAllColumns().indexOf(column);
    const name = this.getColumnName(column);
    const up = this.createIconButton(`Move ${name} up`, 'sortAscending', () => this.moveColumn(column, index - 1));
    const down = this.createIconButton(`Move ${name} down`, 'sortDescending', () => this.moveColumn(column, index + 1));
    up.disabled = index <= 0;
    down.disabled = index < 0 || index >= this.getAllColumns().length - 1;
    container.append(up, down);
  }

  private appendFunctionSection(title: string, kind: 'group' | 'value' | 'pivot'): void {
    const section = document.createElement('section');
    section.className = 'lgr-columns-section lgr-columns-drop-zone';
    section.dataset['functionKind'] = kind;
    section.setAttribute('aria-label', `Drop columns into ${title}`);
    if (this.canDropIntoFunctionSection()) {
      const acceptDrop = (event: DragEvent) => {
        // Chromium hides the drag payload until drop. Accept here, then validate
        // the resolved column in the drop handler before changing grid state.
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      };
      section.addEventListener('dragenter', (event) => {
        section.classList.add('lgr-drop-zone-drag-over');
        acceptDrop(event);
      });
      section.addEventListener('dragover', acceptDrop);
      section.addEventListener('dragleave', (event) => {
        if (!(event.relatedTarget instanceof Node) || !section.contains(event.relatedTarget)) {
          section.classList.remove('lgr-drop-zone-drag-over');
        }
      });
      section.addEventListener('drop', (event) => {
        event.preventDefault();
        section.classList.remove('lgr-drop-zone-drag-over');
        const dragged = this.getDraggedColumn(event);
        if (dragged) this.addFunctionColumn(dragged, kind);
        this.draggedColumn = undefined;
      });
    }
    const heading = document.createElement('h2');
    heading.textContent = title;
    section.appendChild(heading);
    const current = this.getFunctionColumns(kind);
    if (current.length === 0) {
      // Native-style dashed empty state.
      const empty = document.createElement('div');
      empty.className = 'lgr-columns-drop-empty';
      empty.textContent = kind === 'group'
        ? 'Drag here to set row groups'
        : kind === 'value'
          ? 'Drag here to aggregate'
          : 'Drag here to set column labels';
      section.appendChild(empty);
    } else {
      const members = document.createElement('div');
      members.className = 'lgr-columns-members';
      for (const column of current) members.append(this.createFunctionMember(column, kind));
      section.appendChild(members);
    }
    const eligible = this.getColumns().filter((column) => this.isEligible(column, kind) && !current.includes(column));
    for (const column of eligible) {
      section.append(this.createButton(
        `${kind === 'group' ? 'Group by' : kind === 'value' ? 'Add value' : 'Add pivot'} ${this.getColumnName(column)}`,
        () => this.addFunctionColumn(column, kind),
      ));
    }
    this.gui.appendChild(section);
  }

  private createFunctionMember(column: Column, kind: 'group' | 'value' | 'pivot'): HTMLElement {
    const member = document.createElement('div');
    member.className = 'lgr-chip lgr-columns-member';
    const name = this.getColumnName(column);
    const label = document.createElement('span');
    label.className = 'lgr-chip-label';
    label.textContent = name;
    label.title = name;
    const section = kind === 'group' ? 'row groups' : kind === 'value' ? 'values' : 'pivots';
    const remove = this.createIconButton(`Remove ${name} from ${section}`, 'close', () => this.removeFunctionColumn(column, kind));
    remove.classList.add('lgr-chip-remove');
    if (this.isGroupLocked(column, kind)) {
      remove.disabled = true;
      member.classList.add('lgr-chip-locked');
    }
    member.append(label, remove);
    return member;
  }

  private appendPivotMode(): void {
    const section = document.createElement('section');
    section.className = 'lgr-columns-section';
    const heading = document.createElement('h2');
    heading.textContent = 'Pivot Mode';
    const label = document.createElement('label');
    label.className = 'lgr-pivot-mode';
    const text = document.createElement('span');
    text.textContent = 'Enable pivot mode';
    const { wrapper, input } = this.createToggle(
      'Enable pivot mode',
      this.api?.getGridOption?.('pivotMode') === true,
      (checked) => this.api?.setGridOption?.('pivotMode', checked),
    );
    input.disabled = this.isFunctionsReadOnly();
    label.append(text, wrapper);
    section.append(heading, label);
    this.gui.appendChild(section);
  }

  private createButton(label: string, onClick: () => void, className = 'lgr-text-button'): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', onClick);
    return button;
  }

  /** Icon-only control; the accessible name comes from the aria-label/title. */
  private createIconButton(label: string, icon: IconName, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lgr-icon-button';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.innerHTML = iconSvg(icon) ?? '';
    button.addEventListener('click', onClick);
    return button;
  }

  /** Painted checkbox; the input stays for semantics, keyboard, and a11y. */
  private createCheckbox(
    ariaLabel: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
  ): { wrapper: HTMLElement; input: HTMLInputElement } {
    const wrapper = document.createElement('span');
    wrapper.className = 'lgr-checkbox';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.setAttribute('aria-label', ariaLabel);
    input.addEventListener('change', () => onChange(input.checked));
    wrapper.appendChild(input);
    return { wrapper, input };
  }

  /** Switch-style toggle (pivot mode). */
  private createToggle(
    ariaLabel: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
  ): { wrapper: HTMLElement; input: HTMLInputElement } {
    const wrapper = document.createElement('span');
    wrapper.className = 'lgr-toggle';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.setAttribute('aria-label', ariaLabel);
    input.addEventListener('change', () => onChange(input.checked));
    wrapper.appendChild(input);
    return { wrapper, input };
  }

  private setVisibleColumns(visible: boolean): void {
    const columns = this.getColumnsMatchingSearch();
    if (columns.length > 0) this.setColumnsVisible(columns, visible);
  }

  private getColumnsMatchingSearch(): Column[] {
    if (!this.search) return this.getColumns();
    const definitions = this.customLayout ?? this.api?.getColumnDefs?.();
    if (!definitions) return this.getColumns().filter((column) => this.matchesSearch(column));
    const matches = new Set<Column>();
    const visit = (node: ColumnTreeNode): void => {
      if (node.kind === 'leaf') {
        if (this.matchesSearch(node.column)) matches.add(node.column);
      } else if (this.matchesText(node.label)) {
        for (const column of node.leaves) matches.add(column);
      } else {
        for (const child of node.children) visit(child);
      }
    };
    for (const node of this.buildColumnTree(definitions)) visit(node);
    return [...matches];
  }

  private getColumns(): Column[] {
    const columns = this.getAllColumns();
    const eligible = columns.filter((column) => !this.getColDef(column).suppressColumnsToolPanel);
    if (!this.customLayout) return eligible;
    const byId = new Map(eligible.map((column) => [this.getColumnId(column), column]));
    const ordered = this.getLayoutColumnIds(this.customLayout)
      .flatMap((id) => byId.has(id) ? [byId.get(id)!] : []);
    const orderedIds = new Set(ordered.map((column) => this.getColumnId(column)));
    return [...ordered, ...eligible.filter((column) => !orderedIds.has(this.getColumnId(column)))];
  }

  private getAllColumns(): Column[] {
    return this.api?.getAllGridColumns() ?? [];
  }

  private getColDef(column: Column): ColumnDef {
    return column.getColDef() as ColumnDef;
  }

  private getLayoutColumnIds(definitions: (ColDef | ColGroupDef)[]): string[] {
    return definitions.flatMap((definition) => {
      if ('children' in definition) return this.getLayoutColumnIds(definition.children);
      const id = definition.colId ?? definition.field;
      return id ? [id] : [];
    });
  }

  private buildColumnTree(definitions: (ColDef | ColGroupDef)[]): ColumnTreeNode[] {
    const byId = new Map(this.getColumns().map((column) => [this.getColumnId(column), column]));
    let generatedGroupId = 0;
    const build = (defs: (ColDef | ColGroupDef)[]): ColumnTreeNode[] => {
      const nodes: ColumnTreeNode[] = [];
      for (const definition of defs) {
        if ('children' in definition) {
          const children = build(definition.children);
          const leaves = this.getLeaves(children);
          if (leaves.length === 0) continue;
          const id = definition.groupId ?? `group-${generatedGroupId++}`;
          nodes.push({ kind: 'group', id, label: definition.headerName ?? id, children, leaves });
          continue;
        }
        if (definition.suppressColumnsToolPanel) continue;
        const column = byId.get(definition.colId ?? definition.field ?? '');
        if (column) nodes.push({ kind: 'leaf', column });
      }
      return nodes;
    };
    const tree = build(definitions);
    const included = new Set(this.getLeaves(tree).map((column) => this.getColumnId(column)));
    return [...tree, ...this.getColumns().filter((column) => !included.has(this.getColumnId(column))).map((column) => ({ kind: 'leaf' as const, column }))];
  }

  private getLeaves(nodes: ColumnTreeNode[]): Column[] {
    return nodes.flatMap((node) => node.kind === 'leaf' ? [node.column] : node.leaves);
  }

  private getGroups(): ColumnGroup[] {
    const definitions = this.api?.getColumnDefs?.();
    if (!definitions) return [];
    const groups: ColumnGroup[] = [];
    const visit = (nodes: ColumnTreeNode[]) => {
      for (const node of nodes) {
        if (node.kind === 'group') {
          groups.push(node);
          visit(node.children);
        }
      }
    };
    visit(this.buildColumnTree(this.customLayout ?? definitions));
    return groups;
  }

  private setGroupsExpanded(groupIds: string[] | undefined, expanded: boolean): void {
    const groups = this.getGroups();
    const ids = groupIds ? new Set(groupIds) : new Set(groups.map((group) => group.id));
    for (const group of groups) if (ids.has(group.id)) this.groupExpansion.set(group.id, expanded);
    this.render();
  }

  private isGroupExpanded(group: ColumnGroup): boolean {
    return this.groupExpansion.get(group.id) ?? (this.params?.contractColumnSelection !== true);
  }

  private nodeMatchesSearch(node: ColumnTreeNode): boolean {
    return node.kind === 'leaf'
      ? this.matchesSearch(node.column)
      : this.matchesText(node.label) || node.children.some((child) => this.nodeMatchesSearch(child));
  }

  private getColumnId(column: Column): string {
    return column.getColId();
  }

  private getColumnName(column: Column): string {
    const name = this.api?.getDisplayNameForColumn?.(column, 'columnToolPanel');
    return name ?? this.getColDef(column).headerName ?? this.getColDef(column).colId ?? this.getColumnId(column);
  }

  private isColumnVisible(column: Column): boolean {
    return this.pendingVisibility?.get(this.getColumnId(column)) ?? column.isVisible();
  }

  private getColumnPinned(column: Column): ColumnPinnedType {
    return this.pendingPinned?.get(this.getColumnId(column)) ?? column.getPinned();
  }

  private matchesSearch(column: Column): boolean {
    return this.matchesText(this.getColumnName(column));
  }

  private matchesText(value: string): boolean {
    return value.toLocaleLowerCase().includes(this.search.toLocaleLowerCase());
  }

  private applyToolPanelClass(element: HTMLElement, column: Column, colDef: ColumnDef): void {
    const value = colDef.toolPanelClass;
    let classes: string | string[] | undefined;
    try {
      classes = typeof value === 'function'
        ? value({ column: column, colDef, api: this.api as GridApi, context: this.params?.context })
        : value;
    } catch {
      return;
    }
    for (const className of typeof classes === 'string' ? [classes] : classes ?? []) {
      try {
        element.classList.add(className);
      } catch {
        // Ignore invalid class names from user supplied callbacks.
      }
    }
  }

  private getFunctionColumns(kind: 'group' | 'value' | 'pivot'): Column[] {
    if (this.isFunctionDeferred(kind)) {
      return kind === 'group' ? this.pendingRowGroupColumns ?? [] : kind === 'value' ? this.pendingValueColumns ?? [] : this.pendingPivotColumns ?? [];
    }
    const getter = kind === 'group' ? this.api?.getRowGroupColumns : kind === 'value' ? this.api?.getValueColumns : this.api?.getPivotColumns;
    return getter?.call(this.api) ?? [];
  }

  private isEligible(column: Column, kind: 'group' | 'value' | 'pivot'): boolean {
    const colDef = this.getColDef(column);
    return kind === 'group' ? colDef.enableRowGroup === true : kind === 'value' ? colDef.enableValue === true : colDef.enablePivot === true;
  }

  private addFunctionColumn(column: Column, kind: 'group' | 'value' | 'pivot'): void {
    if (this.isFunctionsReadOnly() || !this.isEligible(column, kind)) return;
    if (this.isFunctionDeferred(kind)) {
      const current = this.getFunctionColumns(kind);
      if (!current.includes(column)) this.setPendingFunctionColumns(kind, [...current, column]);
      this.render();
      return;
    }
    const add = kind === 'group' ? this.api?.addRowGroupColumns : kind === 'value' ? this.api?.addValueColumns : this.api?.addPivotColumns;
    if (kind === 'group') changeRowGroupsFromUi(this.api, () => add?.call(this.api, [column]));
    else add?.call(this.api, [column]);
  }

  /** `groupLockGroupColumns`: the leading row-group columns can't be removed from the UI. */
  private isGroupLocked(column: Column, kind: 'group' | 'value' | 'pivot'): boolean {
    if (kind !== 'group') return false;
    const columns = this.getFunctionColumns('group');
    return columns.indexOf(column) < getLockedGroupCount(this.api?.getGridOption?.('groupLockGroupColumns'), columns.length);
  }

  private removeFunctionColumn(column: Column, kind: 'group' | 'value' | 'pivot'): void {
    if (this.isFunctionsReadOnly() || this.isGroupLocked(column, kind)) return;
    if (this.isFunctionDeferred(kind)) {
      this.setPendingFunctionColumns(kind, this.getFunctionColumns(kind).filter((current) => current !== column));
      this.render();
      return;
    }
    const remove = kind === 'group' ? this.api?.removeRowGroupColumns : kind === 'value' ? this.api?.removeValueColumns : this.api?.removePivotColumns;
    if (kind === 'group') changeRowGroupsFromUi(this.api, () => remove?.call(this.api, [column]));
    else remove?.call(this.api, [column]);
  }

  private isFunctionsReadOnly(): boolean {
    return this.api?.getGridOption?.('functionsReadOnly') === true;
  }

  private canDropIntoFunctionSection(): boolean {
    return !this.isFunctionsReadOnly();
  }

  private getDraggedColumn(event: DragEvent): Column | undefined {
    if (this.draggedColumn) return this.draggedColumn;
    const id = event.dataTransfer?.getData('text/plain');
    return id ? this.getColumns().find((column) => this.getColumnId(column) === id) : undefined;
  }

  private setColumnsVisible(columns: Column[], visible: boolean): void {
    if (!this.isDeferredActionsEnabled()) {
      this.api?.setColumnsVisible(columns, visible);
      return;
    }
    for (const column of columns) this.pendingVisibility?.set(this.getColumnId(column), visible);
    this.render();
  }

  private setColumnPinned(column: Column, pinned: ColumnPinnedType): void {
    if (!this.isDeferredActionsEnabled()) {
      this.api?.setColumnsPinned([column], pinned);
      return;
    }
    this.pendingPinned?.set(this.getColumnId(column), pinned);
    this.render();
  }

  private setPendingFunctionColumns(kind: 'group' | 'value' | 'pivot', columns: Column[]): void {
    if (kind === 'group') this.pendingRowGroupColumns = columns;
    else if (kind === 'value') this.pendingValueColumns = columns;
    else this.pendingPivotColumns = columns;
  }

  private isDeferredActionsEnabled(): boolean {
    return this.params?.buttons?.includes('apply') === true;
  }

  private isFunctionDeferred(kind: 'group' | 'value' | 'pivot'): boolean {
    const setter = kind === 'group' ? this.api?.setRowGroupColumns : kind === 'value' ? this.api?.setValueColumns : this.api?.setPivotColumns;
    return this.isDeferredActionsEnabled() && typeof setter === 'function';
  }

  private clearPendingChanges(): void {
    this.pendingVisibility = undefined;
    this.pendingPinned = undefined;
    this.pendingRowGroupColumns = undefined;
    this.pendingValueColumns = undefined;
    this.pendingPivotColumns = undefined;
    if (!this.isDeferredActionsEnabled()) return;
    this.pendingVisibility = new Map(this.getColumns().map((column) => [this.getColumnId(column), column.isVisible()]));
    this.pendingPinned = new Map(this.getColumns().map((column) => [this.getColumnId(column), column.getPinned()]));
    this.pendingRowGroupColumns = this.hasGrouping ? this.api?.getRowGroupColumns?.call(this.api) : undefined;
    this.pendingValueColumns = this.hasGrouping ? this.api?.getValueColumns?.call(this.api) : undefined;
    this.pendingPivotColumns = this.hasPivot ? this.api?.getPivotColumns?.call(this.api) : undefined;
  }

  private applyPendingChanges(): void {
    if (!this.isDeferredActionsEnabled()) return;
    this.applyingPendingChanges = true;
    try {
      const visibility = this.pendingVisibility;
      if (visibility) {
        const visible = this.getColumns().filter((column) => visibility.get(this.getColumnId(column)) === true);
        const hidden = this.getColumns().filter((column) => visibility.get(this.getColumnId(column)) === false);
        if (visible.length > 0) this.api?.setColumnsVisible(visible, true);
        if (hidden.length > 0) this.api?.setColumnsVisible(hidden, false);
      }
      const pinned = this.pendingPinned;
      if (pinned) {
        for (const state of ['left', 'right', null] as const) {
          const columns = this.getColumns().filter((column) => pinned.get(this.getColumnId(column)) === state && column.getPinned() !== state);
          if (columns.length > 0) this.api?.setColumnsPinned(columns, state);
        }
      }
      const pendingRowGroupColumns = this.pendingRowGroupColumns;
      if (pendingRowGroupColumns) {
        changeRowGroupsFromUi(this.api, () => this.api?.setRowGroupColumns?.(pendingRowGroupColumns));
      }
      if (this.pendingValueColumns) this.api?.setValueColumns?.(this.pendingValueColumns);
      if (this.pendingPivotColumns) this.api?.setPivotColumns?.(this.pendingPivotColumns);
    } finally {
      this.applyingPendingChanges = false;
    }
    this.clearPendingChanges();
    this.render();
  }

  private cancelPendingChanges(): void {
    this.clearPendingChanges();
    this.render();
  }

  private moveColumn(column: Column, targetIndex: number): void {
    const columns = this.getAllColumns();
    if (targetIndex < 0 || targetIndex >= columns.length || targetIndex === columns.indexOf(column)) return;
    this.api?.moveColumns?.([column], targetIndex);
  }

  private isVisible(section: string): boolean {
    return this.sectionVisibility.get(section) ?? true;
  }

  private addApiListeners(): void {
    const api = this.api;
    if (!api?.addEventListener) return;
    for (const event of ['columnVisible', 'columnPinned', 'columnEverythingChanged', 'columnsReset', 'columnRowGroupChanged', 'columnValueChanged', 'columnPivotChanged', 'columnPivotModeChanged', 'columnMoved'] as const) {
      const eventListener = event === 'columnMoved' && this.params?.suppressSyncLayoutWithGrid
        ? () => undefined
        : () => this.syncPendingState(event);
      api.addEventListener(event, eventListener as never);
      this.eventListeners.set(event, eventListener);
    }
  }

  private syncPendingState(event: GridEventName): void {
    if (this.applyingPendingChanges) return;
    if (this.isDeferredActionsEnabled()) {
      if (event === 'columnVisible') {
        this.pendingVisibility = new Map(this.getColumns().map((column) => [this.getColumnId(column), column.isVisible()]));
      } else if (event === 'columnPinned') {
        this.pendingPinned = new Map(this.getColumns().map((column) => [this.getColumnId(column), column.getPinned()]));
      } else if (event === 'columnRowGroupChanged') {
        this.pendingRowGroupColumns = this.hasGrouping ? this.api?.getRowGroupColumns?.call(this.api) : undefined;
      } else if (event === 'columnValueChanged') {
        this.pendingValueColumns = this.hasGrouping ? this.api?.getValueColumns?.call(this.api) : undefined;
      } else if (event === 'columnPivotChanged') {
        this.pendingPivotColumns = this.hasPivot ? this.api?.getPivotColumns?.call(this.api) : undefined;
      } else if (event === 'columnEverythingChanged' || event === 'columnsReset') {
        this.clearPendingChanges();
      }
    }
    this.render();
  }

  private removeApiListeners(): void {
    const api = this.api;
    if (api?.removeEventListener) {
      for (const [event, listener] of this.eventListeners) api.removeEventListener(event, listener as never);
    }
    this.eventListeners.clear();
  }
}

export type ColumnChooserPanelParams = ColumnChooserParams & { api: GridApi; onStateUpdated: () => void };
