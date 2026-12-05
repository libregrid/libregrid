import {
  BeanStub,
  isProvidedColumnGroup,
  type NamedBean,
  type MenuItemDef,
  type AgProvidedColumnGroup,
  type Column,
  type ColumnGroup,
  type GridApi,
  type PopupService,
  type IMenuFactory,
  type ContainerType,
  type ProvidedColumnGroup,
  type ShowMenuAfterButtonClickOptions,
} from 'ag-grid-community';
import type { MenuItemMapper } from './menuItemMapper';
import type { MenuActionParams } from './menuItemRegistry';
import { DEFAULT_COLUMN_MENU_ITEMS } from './defaultItems';
import { createMenuDom, instantiateMenuItemComponent, normalizeSeparators, type MenuDom } from './menuDomRenderer';
import { getMenuRenderer } from './menuRenderer';
import { withViewportPopupParent } from './menuUtils';

/**
 * Column menu factory — builds the column menu content.
 *
 * Registered as `colMenuFactory` (a reserved UntypedBeanName). The grid's
 * MenuService delegates to this bean when showing the column menu.
 */
export class ColumnMenuFactory extends BeanStub implements NamedBean, IMenuFactory {
  beanName = 'enterpriseMenuFactory' as const;

  private mapper!: MenuItemMapper;
  private activeMenuHideFunc: (() => void) | null = null;
  private fallbackDom: MenuDom | null = null;

  public postConstruct(): void {
    this.mapper = this.beans.menuItemMapper as unknown as MenuItemMapper;
  }

  /**
   * Build the column menu items for a given column or column group
   * (group-header menu).
   */
  public buildColumnMenuItems(
    column: MenuColumnTarget | null,
    source: 'columnMenu' | 'columnsToolPanel' | 'columnChooser' = 'columnMenu',
  ): MenuItemDef[] {
    const api = this.beans.gridApi as GridApi | undefined;
    if (!api) return [];

    // Internal item factories receive the target in `column` (a group for
    // group-header menus); user callbacks receive the documented shape where
    // `column` is null and `columnGroup` carries the group.
    const params: MenuActionParams = { column, node: null, value: null, api, context: this.gos.get('context') };
    const callbackColumn = isColumn(column as Column | ColumnGroup | ProvidedColumnGroup) ? (column as Column) : null;
    const callbackColumnGroup = isProvidedColumnGroup(column) ? (column.displayInstances?.[0] ?? null) : null;

    const userCallback = this.gos.get('getColumnMenuItems');
    if (userCallback && typeof userCallback === 'function') {
      const userItems = userCallback({
        ...params,
        column: callbackColumn,
        columnGroup: callbackColumnGroup,
        defaultItems: DEFAULT_COLUMN_MENU_ITEMS as never,
        source,
      } as never);
      if (Array.isArray(userItems)) {
        const mapped = this.mapper.mapMixed(userItems as (string | MenuItemDef)[], params);
        return normalizeSeparators(mapped);
      }
    }

    const legacyCallback = this.gos.get('getMainMenuItems');
    if (legacyCallback && typeof legacyCallback === 'function') {
      const legacyItems = legacyCallback({
        ...params,
        column: callbackColumn,
        columnGroup: callbackColumnGroup,
        defaultItems: DEFAULT_COLUMN_MENU_ITEMS as never,
      } as never);
      if (Array.isArray(legacyItems)) {
        const mapped = this.mapper.mapMixed(legacyItems as (string | MenuItemDef)[], params);
        return normalizeSeparators(mapped);
      }
    }

    if (column) {
      const colDef = (column as unknown as { getColDef?: () => { columnMenuItems?: unknown } }).getColDef?.();
      const colItems = colDef?.columnMenuItems;
      if (Array.isArray(colItems)) {
        const mapped = this.mapper.mapMixed(colItems as (string | MenuItemDef)[], params);
        return normalizeSeparators(mapped);
      }
    }

    return normalizeSeparators(this.mapper.mapItems(DEFAULT_COLUMN_MENU_ITEMS, params));
  }

  public isMenuEnabled(column: Column): boolean {
    return !column.getColDef().suppressHeaderMenuButton;
  }

  public showMenuAfterButtonClick(
    column: unknown,
    eventSource: HTMLElement,
    _containerType: ContainerType,
    onClosedCallback?: (event?: Event) => void,
    options?: ShowMenuAfterButtonClickOptions,
  ): boolean {
    if (!isColumn(column)) return false;
    const colDef = column.getColDef();
    if (options?.filtersOnly ? colDef.suppressHeaderFilterButton : colDef.suppressHeaderMenuButton) return false;
    const getEventSource = options?.getEventSource;
    return this.showMenu(column, onClosedCallback, (popupSvc, menuEl) => {
      popupSvc.positionPopupByComponent({
        type: 'columnMenu',
        // The header can render again while the menu is open; Community 36.3
        // gives a resolver for the current button.
        eventSource: getEventSource?.() ?? eventSource,
        ePopup: menuEl,
        position: 'under',
        keepWithinBounds: true,
      });
    }, menuSource(eventSource, getEventSource));
  }

  public showMenuAfterMouseEvent(
    column: unknown,
    mouseEvent: MouseEvent | Touch,
    _containerType: ContainerType,
    onClosedCallback?: () => void,
    _filtersOnly?: boolean,
    getEventSource?: () => HTMLElement,
  ): boolean {
    if (!isMenuTarget(column)) return false;
    const suppressed = isColumn(column)
      ? column.getColDef().suppressHeaderMenuButton
      : groupSuppressFlag(column, 'suppressHeaderMenuButton');
    if (suppressed) return false;
    const target = mouseEvent.target instanceof HTMLElement ? mouseEvent.target : undefined;
    return this.showMenu(column, onClosedCallback, (popupSvc, menuEl) => {
      popupSvc.positionPopupUnderMouseEvent({
        type: 'columnMenu',
        mouseEvent,
        ePopup: menuEl,
        // See contextMenuSvc.ts: skip the resize observer so a late re-position
        // does not anchor to the grid root after the viewport-popup override is
        // restored.
        skipObserver: true,
      });
    }, menuSource(target, getEventSource));
  }

  public showMenuAfterContextMenuEvent(
    column: unknown,
    mouseEvent?: MouseEvent | null,
    touchEvent?: TouchEvent | null,
    getEventSource?: () => HTMLElement,
  ): void {
    const event = mouseEvent ?? touchEvent?.touches[0];
    if (!isMenuTarget(column) || !event) return;
    const suppressed = isColumn(column)
      ? column.getColDef().suppressHeaderContextMenu
      : column.getColGroupDef()?.suppressHeaderContextMenu;
    if (suppressed) return;
    // Community only honours its global preventDefaultOnContextMenu option.
    // Once LibreGrid has accepted this header event and opened a column menu,
    // suppress the native browser menu locally instead. Suppressed headers
    // intentionally return above without altering browser behaviour.
    if (this.showMenuAfterMouseEvent(column, event, 'columnMenu', undefined, undefined, getEventSource) && mouseEvent) {
      mouseEvent.preventDefault();
    }
  }

  public hideActiveMenu(): void {
    this.activeMenuHideFunc?.();
    this.activeMenuHideFunc = null;
  }

  public override destroy(): void {
    this.hideActiveMenu();
    super.destroy();
  }

  private showMenu(
    column: MenuColumnTarget,
    onClosedCallback: ((event?: Event) => void) | undefined,
    position: (popupSvc: PopupService, menuEl: HTMLElement) => void,
    source?: MenuSource,
  ): boolean {
    const popupSvc = this.beans.popupSvc as PopupService | undefined;
    if (!popupSvc) return false;

    this.hideActiveMenu();
    const params: MenuActionParams = { column, node: null, value: null, api: this.beans.gridApi as GridApi, context: this.gos.get('context') };
    const items = this.buildColumnMenuItems(column);
    const rendered = getMenuRenderer()?.render({
      kind: 'column',
      items,
      params,
      onItemSelected: () => this.hideActiveMenu(),
      fallback: () => this.createMenuElement(items, params),
    });
    const menuEl = rendered?.element ?? this.createMenuElement(items, params);
    this.fallbackDom?.focusFirst?.();
    const popupOptions = {
      eChild: menuEl,
      modal: true,
      closeOnEsc: true,
      ariaLabel: 'Column Menu',
      ...(source ? { anchorToElement: source.anchor, eventSourceToIgnore: source.anchor } : {}),
      afterGuiAttached: () => {
        menuEl.querySelector<HTMLElement>('.lgr-menu-item:not(.lgr-menu-item-disabled)')?.focus();
      },
      closedCallback: (event) => {
        this.activeMenuHideFunc = null;
        // A pointer event outside the menu closed it: focus stays where the
        // user put it. Otherwise (Escape, Tab, item chosen) focus goes back to
        // the header that opened the menu.
        if (!(event instanceof MouseEvent) && !isTouchEvent(event)) source?.restoreFocus(menuEl);
        rendered?.destroy?.();
        this.fallbackDom?.destroy();
        this.fallbackDom = null;
        this.dispatchVisibleChanged(column, false);
        onClosedCallback?.(event);
      },
      positionCallback: () => position(popupSvc, menuEl),
    } satisfies Parameters<PopupService['addPopup']>[0];

    let popup: { hideFunc: () => void } | undefined;
    // Render in a viewport-level popup by default so the menu is not clipped
    // at the grid edge (an app-set popupParent is still honoured).
    withViewportPopupParent(this.beans.gridApi as GridApi | undefined, () => {
      popup = popupSvc.addPopup(popupOptions);
    });

    this.activeMenuHideFunc = popup!.hideFunc;
    this.dispatchVisibleChanged(column, true);
    return true;
  }

  private dispatchVisibleChanged(column: MenuColumnTarget, visible: boolean): void {
    (this.beans.eventSvc as unknown as { dispatchEvent: (event: object) => void } | undefined)?.dispatchEvent({
      type: 'columnMenuVisibleChanged',
      visible,
      switchingTab: false,
      key: 'columnMenu',
      column: isColumn(column) ? column : null,
      columnGroup: isProvidedColumnGroup(column) ? (column.displayInstances?.[0] ?? null) : null,
    });
  }

  private createMenuElement(items: MenuItemDef[], params: MenuActionParams): HTMLElement {
    this.fallbackDom?.destroy();
    this.fallbackDom = createMenuDom('column', items, params, {
      closeAll: () => this.hideActiveMenu(),
      resolveComponent: (component, initParams) =>
        instantiateMenuItemComponent(this.beans.userCompFactory, component, initParams),
    });
    return this.fallbackDom.element;
  }
}

/** The element that opened a menu: popup anchor and focus target on close. */
interface MenuSource {
  anchor: HTMLElement | (() => HTMLElement);
  /** Focuses the source when focus is in `menuEl` or was lost with it. */
  restoreFocus(menuEl: HTMLElement): void;
}

/**
 * Community 36.3 passes `getEventSource`, which gives the current header
 * element when the header rendered again after the menu opened. Earlier
 * versions give only the element of the event.
 */
function menuSource(element: HTMLElement | undefined, getEventSource?: () => HTMLElement): MenuSource | undefined {
  if (!getEventSource && !element) return undefined;
  const resolve = getEventSource ?? (() => element!);
  return {
    anchor: getEventSource ?? element!,
    restoreFocus: (menuEl) => {
      const active = menuEl.ownerDocument.activeElement;
      if (active && active !== menuEl.ownerDocument.body && !menuEl.contains(active)) return;
      const target = resolve();
      if (!target?.isConnected) return;
      const focusable = target.closest<HTMLElement>('[tabindex]') ?? target;
      focusable.focus({ preventScroll: true });
    },
  };
}

function isTouchEvent(event: unknown): boolean {
  return typeof TouchEvent !== 'undefined' && event instanceof TouchEvent;
}

function isColumn(value: unknown): value is Column {
  return !!value && typeof (value as Column).getColDef === 'function';
}

/** A column or a column group (group-header menu) — anything the column menu can target. */
type MenuColumnTarget = Column | AgProvidedColumnGroup;

function isMenuTarget(value: unknown): value is MenuColumnTarget {
  if (value == null) return false;
  if (isColumn(value as Column | ColumnGroup | ProvidedColumnGroup)) return true;
  return isProvidedColumnGroup(value as Column | ProvidedColumnGroup | null);
}

/**
 * A runtime-only `ColGroupDef` suppress flag — Community honours
 * `suppressHeaderContextMenu` on group defs (its header context-menu gate),
 * but the public v36 typings omit these fields, hence the structural cast.
 */
function groupSuppressFlag(group: AgProvidedColumnGroup, flag: 'suppressHeaderMenuButton' | 'suppressHeaderContextMenu'): boolean {
  return (group.getColGroupDef() as Record<string, unknown> | null)?.[flag] === true;
}
