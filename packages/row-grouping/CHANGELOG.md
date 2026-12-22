# @libregrid/row-grouping

## 2.0.1

### Patch Changes

- @libregrid/core@2.0.1
  - @libregrid/menu@2.0.1

## 2.0.0

### Patch Changes

- Updated dependencies [d7a56d3]
  - @libregrid/core@2.0.0
  - @libregrid/menu@2.0.0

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

- 870f984: Implement `suppressAggFuncInHeader`. Value columns now show their aggregation
  function in the header (`sum(Sales)`), as Community does; set
  `suppressAggFuncInHeader: true` for the plain name. Pivot result columns are
  unchanged.

  Behaviour change: headers of aggregated columns now include the function name
  by default.

- 855cb13: When the user groups a column from the row-group panel, the columns tool panel
  or the column menu, hide it; when the user ungroups it, show it again. This
  matches the documented AG Grid behaviour for user grouping. Implement
  `suppressGroupChangesColumnVisibility` (`true`, `'suppressHideOnGroup'`,
  `'suppressShowOnUngroup'`) and the deprecated `suppressRowGroupHidesColumns` /
  `suppressMakeColumnVisibleAfterUnGroup`.

  Grouping through the API (`addRowGroupColumns`, `removeRowGroupColumns`,
  `setRowGroupColumns`, column state, `colDef.rowGroup`) does not change column
  visibility. `@libregrid/core` exports `changeRowGroupsFromUi` for UI packages.

- 61c1bb2: Implement `groupDisplayType: 'groupRows'` and `'custom'`.

  `groupRows` renders each group as a full-width row (default `agGroupRowRenderer`,
  overridable with `groupRowRenderer` / `groupRowRendererParams`) and generates no
  auto group column. `custom` also generates no auto column and routes group
  values to the application's own `showRowGroup` columns.

- 42096ed: Implement `groupHideColumnsUntilExpanded` for `groupDisplayType: 'multipleColumns'`
  (client-side row model). The first group column is always visible; each further
  one appears once at least one group of the preceding level is expanded.
- 8291a1c: Implement `groupLockGroupColumns`. The user can no longer remove or reorder the
  first N row-group columns (`-1` for all), or move other columns into their
  positions, from the row-group panel, the columns tool panel's Row Groups
  section, or the column menu ("Stop grouping" is disabled for a locked column).
  The grid API is unaffected. `@libregrid/core` exports `getLockedGroupCount` and
  `isRowGroupColumnLocked`.
- e28b1fc: Implement `groupDisplayType: 'multipleColumns'`.

  One auto group column is generated per row-group column
  (`ag-Grid-AutoColumn-<colId>`, `showRowGroup` set to the source column id).
  Each column shows only the groups of its own level, and the group cell
  renderer leaves other levels empty.

### Patch Changes

- Updated dependencies [dae02dd]
- Updated dependencies [855cb13]
- Updated dependencies [8291a1c]
  - @libregrid/core@1.4.0
  - @libregrid/menu@1.4.0

## 1.3.5

### Patch Changes

- bab329a: Support `ag-grid-community` 36.2.0.

  Bumped the `ag-grid-community` and `ag-grid-angular` pins to `36.2.0` and
  `ag-charts-community` to `^14.2.0`. The peer range is unchanged at
  `>=36.1.0 <37`, so no action is required for consumers.

  The bump required six seam updates. Community 36.2 added
  `refreshAggregateDependentCells` to the `aggStage` bean, so `row-grouping`
  implements it. `IFindService` gained `getState`/`setState`, which `find`
  now provides. `textFormatter` gained a `FilterInputCallbackParams` argument,
  which `set-filter` passes. The Advanced Filter model gained a `set`
  condition type, which `advanced-filter` evaluates and serialises. The grid
  state model gained `find` and `quickFilter`, which `ai-protocol` mirrors in
  `GRID_STATE_KEYS`.

  Community 36.2 also sets `aria-expanded` on every expandable row, not only
  on grouping rows. Master rows are expandable, but the grid keeps
  `role="grid"` unless row grouping or tree data is active, and ARIA allows
  `aria-expanded` on a row only inside a `treegrid`. This raised an
  `aria-conditional-attr` violation in axe. `master-detail` now restores the
  36.1 contract: a master row that is not a grouping row does not carry the
  attribute. This is the same defect reported upstream as ag-grid#12892 for
  pinned rows.

- @libregrid/core@1.3.5
  - @libregrid/menu@1.3.5

## 1.3.4

### Patch Changes

- Updated dependencies
  - @libregrid/core@1.3.4
  - @libregrid/menu@1.3.4

## 1.3.3

### Patch Changes

- Add group row value editing — `RowGroupingEditModule` (gap-plan A8, Phase 21).

  Correctness follow-up: refresh visible ancestor totals through Community's
  deferred change detection, distribute nested edits in one aggregation pass,
  preserve weighted averages and exact bigint totals, and inherit group-editing
  configuration on pivot result columns while isolating edits to matching leaves.

  - `colDef.groupRowEditable` (`boolean | callback`) makes a group row's cell
    editable, and `colDef.groupRowValueSetter`
    (`boolean | callback | options`) distributes the edit across the group's
    descendants. Both validate against the `RowGroupingEdit` module name, so the
    new module fills the two bean slots Community declares and never provides:
    `rowGroupingEditValueSvc` (`RowGroupingEditService`) and `aggChildrenSvc`
    (`AggregatedChildrenService`).
  - `distributeGroupValue(params, options?)` implements the documented strategies —
    `'uniform'`, `'percentage'` (zero-total falls back to uniform), `'increment'`
    and `'overwrite'` — with the per-aggFunc defaults (`sum` → uniform, `avg` →
    overwrite, no aggFunc → overwrite, `count`/`min`/`max`/`first`/`last` and custom
    aggFuncs disabled unless explicitly enabled), per-aggFunc `distribution` records
    with a `default` fallback, `precision` rounding that spreads the remainder so
    child values still total the edited number, and `getValue`/`setValue` overrides.
    A per-aggFunc record entry of `true` (for example `distribution: { count: true }`)
    enables a default-disabled aggFunc with `'overwrite'`, while a top-level
    `distribution: true` keeps those five disabled — as documented.
  - `refreshAfterGroupEdit` re-evaluates the grouping hierarchy after an edit to an
    active row-group column, moving the row to the correct group while preserving
    expansion; it also unblocks managed drag-between-groups (A11).
  - Fixes `rowNode.getAggregatedChildren()`, which returned `[]` unconditionally
    because `aggChildrenSvc` was unfilled.
  - The group-editing beans (`RowGroupingEditService`, `AggregatedChildrenService`)
    are registered through the modules, not exported as values: `standards.md` §6.6
    keeps beans out of the public API. The only new public value is
    `distributeGroupValue`.
  - Docs app: `/group-editing` route, feature-catalog and route-guide entries, and a
    Playwright e2e battery (distribution, isolation, axe light/dark).

- @libregrid/core@1.3.3
  - @libregrid/menu@1.3.3

## 1.3.1

### Patch Changes

- @libregrid/core@1.3.1
  - @libregrid/menu@1.3.1

## 1.3.0

### Patch Changes

- @libregrid/core@1.3.0
  - @libregrid/menu@1.3.0

## 1.2.3

### Patch Changes

- cc24da1: minor bug fixes
- Updated dependencies [cc24da1]
  - @libregrid/core@1.2.3
  - @libregrid/menu@1.2.3

## 1.2.2

### Patch Changes

- Updated dependencies [982d1cd]
  - @libregrid/menu@1.2.2
  - @libregrid/core@1.2.2

## 1.2.1

### Patch Changes

- Updated dependencies [b6836f0]
  - @libregrid/menu@1.2.1
  - @libregrid/core@1.2.1

## 1.2.0

### Minor Changes

- 3a7c86d: P0 enterprise-parity batch: Row Numbers, live column/group header editing, Show Values As, SSRM row grouping, and the group-header column menu.

  - **New `@libregrid/row-numbers`** — the AG Grid Community row-number column with 1-based numbering, RTL lock, and the row-height resizer handle. Clicking a row number selects the whole visible row (the press is consumed by the row-numbers feature and recorded through the cell-selection range service).
  - **New `@libregrid/column-header-edit`** — inline `headerName` editing for `headerNameEditable` columns and column groups, in `live` (Enter commits) and `deferred` (Apply commits) modes, exposed as the `Edit Column Name` column-menu item.
  - **Column menu now accepts a column-group target** — right-clicking a group header opens the column menu with the `AgProvidedColumnGroup` as the menu target. Per-column items (sort, auto-size this column, column chooser, column filter) are hidden for group targets; grid-level items (auto-size all, reset columns) and group-capable items (edit column name) remain. `MenuActionParams.column` is widened to `Column | AgProvidedColumnGroup | null`.
  - **Show Values As** — `colDef.showValuesAsDef`, built-in number/currency/percent/scientific/bytes modes, grid-wide `defaultColDef` merging, the `Show Values As` column-menu item, and `setColumnShowValuesAs`/`getColumnsShowValuesAs` API.
  - **Server-Side Row Model row grouping** — row group/pivot support for SSRM (group by, aggregation, expand/contract, value-agg menu) so `@libregrid/row-grouping` works across row models.
  - **Cell selection** — the row-numbers feature owns the press on its column; a cell drag never starts from a row-number cell, so a row-number click selects the row instead of a single cell.
  - **`@libregrid/all`** re-exports the two new modules.

### Patch Changes

- Updated dependencies [3a7c86d]
- Updated dependencies [192f180]
- Updated dependencies [c4c47ae]
- Updated dependencies [3a7c86d]
  - @libregrid/menu@1.2.0
  - @libregrid/core@1.2.0

## 1.1.1

### Patch Changes

- Updated dependencies [8735c38]
  - @libregrid/core@1.1.1
  - @libregrid/menu@1.1.1

## 1.0.1

### Patch Changes

- 1fe2b96: Rewrote every package README with install instructions, usage examples,
  and an API table, and added a LICENSE file to every package (previously
  only NOTICE and README shipped in the published tarball). No runtime
  behavior changed.
- Updated dependencies [1fe2b96]
  - @libregrid/core@1.0.1
  - @libregrid/menu@1.0.1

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

- 7aa7801: PR 2.1 — Stage plumbing: GroupStage, FlattenStage, and package scaffolding for AG Grid Community row grouping.
- 7aa7801: PR 2.2 — Aggregation: AggFuncService with seven built-ins, aggStage/filterAggStage pipeline beans, ValueColsService and RowGroupColsService (enabling `treegrid` role and the row-group/value column APIs), minimal GroupFilterStage, and `groupDefaultExpanded` support.
- 39bdeb0: PR 2.3 — Auto group column: `AutoGenColsService` (bean `autoColSvc`), `ShowRowGroupColsService`/`ShowRowGroupColsValueService` (the seam Community's `ValueService` routes group-column values through), `ExpansionService` (bean `expansionSvc`, required for `RowNode.setExpanded` to do anything), and the `agGroupCellRenderer` user component with a click/dblclick/Enter expand-collapse affordance. Supports `autoGroupColumnDef`, `groupDisplayType: 'singleColumn'`, `showOpenedGroup`, `groupHideOpenParents`, `groupHideParentOfSingleChild`, and `groupAllowUnbalanced`.
- 1bbfdc5: PR 2.4 — Expand/collapse, ordering & totals: `GroupSortStage` (bean `groupSortStage`, which Community calls _instead of_ its own `sortStage` once grouping is active, so it owns root-level sorting too), `FooterService` (bean `footerSvc`) for `groupTotalRow`/`grandTotalRow`, `initialGroupOrderComparator` and `isGroupOpenByDefault` support in `GroupStage`, and stable `RowNode.id`s on group nodes. `api.expandAll`/`collapseAll`/`resetRowGroupExpansion` now work end-to-end (Community's own API functions were inert without `expansionSvc`, registered in PR 2.3). Also fixes two latent bugs found while building this: `FlattenStage` never read `childrenAfterSort`, so sorting never affected display order since PR 2.1; and `AggregationStage` never aggregated the root node unless `alwaysAggregateAtRootLevel` was set, so `grandTotalRow` had nothing to show. Sticky group/total rows are explicitly out of scope — a separate, self-contained `RowRenderer`/`RowCtrl` DOM-pinning feature; see `docs/parity/row-grouping.md`.
- 1bbfdc5: PR 2.5 — Group filter & Show Values As: full `groupAggFiltering` support in `GroupFilterStage` (reusing Community's own `FilterManager.doesRowPassAggregateFilters`, with a fix for a filter-bucket classification quirk that otherwise silently disabled per-leaf filtering once `groupAggFiltering` was configured), a new `ShowValuesAsService` (bean `showValuesAsSvc`) implementing the five built-in "Show Values As" percent-of-total modes, and menu-item contributions (`rowGroup`, `rowUnGroup`, `expandAll`, `contractAll`, `valueAggSubMenu`) registered into `@libregrid/menu`'s registry with zero edits to that package. Also fixes a production-build bug where the menu registration's side effect was silently dropped by esbuild despite being reachable — `menuItems.ts` needed an explicit `sideEffects` array entry, not just an import.

### Patch Changes

- 4bad79b: Add the client-side Pivot module with generated nested result columns,
  intersection aggregation, pivot APIs, functional Columns-panel controls, and
  the documented high-cardinality guard.
- 4bad79b: Add Tree Data source shapes and managed reparenting plus Master/Detail nested-grid lifecycle, caching, and refresh strategies.
- 985c5f9: Preserve group expansion state across row-data updates by restoring deterministic group IDs after regrouping, and restore every nested group's rows when filters are cleared.
- Updated dependencies [4bad79b]
- Updated dependencies [f0d2329]
- Updated dependencies [a3b983c]
- Updated dependencies [ee4f9cc]
- Updated dependencies [7aa7801]
  - @libregrid/menu@1.0.0
  - @libregrid/core@1.0.0
