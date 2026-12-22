# @libregrid/core

## 2.0.1

## 2.0.0

### Major Changes

- d7a56d3: Upgrade to AG Grid Community 37. Update all LibreGrid packages together and use the same version of AG Grid Angular as Community. Chart integrations now require AG Charts Community 15. The Angular, Material and all-in-one packages require Angular 21 or newer. Applications on Angular 20 or AG Grid 36 can continue using LibreGrid 1.x.

  Use TypeScript 5.9.3 or newer within your framework’s supported range. Await Excel downloads, check saved user columns for duplicate entries and set miniFilterCaseSensitive explicitly for case-sensitive Set Filter searches.

## 1.4.0

### Minor Changes

- dae02dd: Support `ag-grid-community` 36.3.0.

  Bumped the `ag-grid-community`, `ag-grid-angular` and `ag-stack` pins to
  `36.3.0` and `ag-charts-community` to `^14.3.0`. The peer range is unchanged at
  `>=36.1.0 <37`. The packages still work on 36.1 and 36.2: the calls to seams
  that are new in 36.3 are made only when the seam exists.

  Community 36.3 changed these seams, and the packages now implement them:

  - `advanced-filter`: `getLatestModel` and `setModelOrDefer`. A model set through
    the API while cell data types are inferred is held, read back at once, and
    applied with its source when inference completes.
  - `ai-toolkit`: `filter: true` resolves through `_getDefaultFilter` (36.3), or
    `colFilter.getDefaultFilter` on earlier versions.
  - `calculated-columns`: `getExpressionError`, `refreshCalculatedColumns`, and
    saved expression errors in grid state. The module now supplies the
    `openCalculatedColumnDialog`, `openAddCalculatedColumnDialog` and
    `refreshCalculatedColumns` grid API functions.
  - `cell-selection`: `reattachHandle` and `onDisplayedColumnsChanged` replace
    `updateRangeBordersIfRangeCount`.
  - `clipboard`: `copiesRangeOrSelectedRows`.
  - `filters-tool-panel`: `expandFilterCards`, `collapseFilterCards` and
    `setFilterCards`.
  - `formulas`: `onColsRefreshed` and `isFormulaErrorValue`. Formula error codes
    no longer go through the column's `valueFormatter`. `FORMULA_ERROR_CODES` is
    exported.
  - `master-detail`: `hasExpandableMasterRows` and the `masterChanged` event. The
    grid becomes a `treegrid` when master rows exist, so master rows keep
    `aria-expanded` and its value follows expand and collapse. On 36.1 and 36.2
    the attribute is still removed. A runtime `isRowMaster` change now maps the
    rows again.
  - `menu`: the `getEventSource` argument anchors the menu and returns focus to
    the header when the menu closes from the keyboard. `menuItemRole` sets the
    ARIA role of checkable items.
  - `notes`: `getMenuItems`, and `createNotesFeature` accepts the cell's
    component bean.
  - `pivot` and `row-grouping`: `willExtractCol`, the `source` argument of
    `extractCol`, the `masterChanged` row listener, and the `source` argument of
    `dispatchStateUpdatedEvent`. Rendered group rows now keep their expanded CSS
    and `aria-expanded` current.
  - `row-grouping`: `grandTotalRow: 'pinnedTop' | 'pinnedBottom'` now pins the
    grand total row on 36.3 and later.
  - `row-numbers`: `resetColumnState` and `handleKeyDownOnHeader` (Space or Enter
    on the row-number header selects all cells), and batched column updates. A
    user-set width is kept across option updates.
  - `server-side-row-model`: a datasource `success` or `fail` call after the first
    one for a request is ignored, as the 36.3 contract states.
  - `server-side-selection`: `handleSelectionEvent` accepts the column, and
    `isSoleSelection` is implemented.
  - `core`: `@libregrid/core/testing` exports `agGridAtLeast`, to skip specs of
    behaviour that a newer Community minor adds.

  36.3 also adds Enterprise features that LibreGrid does not have yet. See
  `docs/parity/gap-list.md` → "AG Grid 36.3 additions not yet shipped".

- 855cb13: When the user groups a column from the row-group panel, the columns tool panel
  or the column menu, hide it; when the user ungroups it, show it again. This
  matches the documented AG Grid behaviour for user grouping. Implement
  `suppressGroupChangesColumnVisibility` (`true`, `'suppressHideOnGroup'`,
  `'suppressShowOnUngroup'`) and the deprecated `suppressRowGroupHidesColumns` /
  `suppressMakeColumnVisibleAfterUnGroup`.

  Grouping through the API (`addRowGroupColumns`, `removeRowGroupColumns`,
  `setRowGroupColumns`, column state, `colDef.rowGroup`) does not change column
  visibility. `@libregrid/core` exports `changeRowGroupsFromUi` for UI packages.

- 8291a1c: Implement `groupLockGroupColumns`. The user can no longer remove or reorder the
  first N row-group columns (`-1` for all), or move other columns into their
  positions, from the row-group panel, the columns tool panel's Row Groups
  section, or the column menu ("Stop grouping" is disabled for a locked column).
  The grid API is unaffected. `@libregrid/core` exports `getLockedGroupCount` and
  `isRowGroupColumnLocked`.

## 1.3.5

## 1.3.4

### Patch Changes

- Refresh the project and package documentation with complete TypeScript and Angular setup guidance, feature-specific examples, and links to the live documentation.

## 1.3.3

## 1.3.1

## 1.3.0

## 1.2.3

### Patch Changes

- cc24da1: minor bug fixes

## 1.2.2

## 1.2.1

## 1.2.0

## 1.1.1

### Patch Changes

- 8735c38: Fix toolbar and header drop zones so row-group/pivot targets accept header and Columns-panel drags, and restyle drop-zone chips as compact Quartz pills with order badges.

## 1.0.1

### Patch Changes

- 1fe2b96: Rewrote every package README with install instructions, usage examples,
  and an API table, and added a LICENSE file to every package (previously
  only NOTICE and README shipped in the published tarball). No runtime
  behavior changed.

## 1.0.0

### Major Changes

- a3b983c: Phase 13 — 1.0.0 release: parity audit, honest gap list, migration guide,
  bundle budgets with tree-shaking fixtures, dist purity checks, dependency and
  attribution CI checks, Angular signal ergonomics, the @libregrid/all barrel,
  accessibility fixes, and hardened CI across Chromium, Firefox and WebKit.

  Publication is externally owned: run the changesets release workflow from
  main and publish with npm provenance (--provenance) as documented in
  docs/phases/phase-13-hardening.md.

### Minor Changes

- ee4f9cc: Add the Columns tool panel, shared column chooser, standalone row-group panel, and Material CDK drag-drop adapter.

### Patch Changes

- 7aa7801: PR 2.1 — Stage plumbing: GroupStage, FlattenStage, and package scaffolding for AG Grid Community row grouping.
