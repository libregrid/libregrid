# @libregrid/server-side-selection

## 2.0.1

### Patch Changes

- @libregrid/core@2.0.1
  - @libregrid/server-side-row-model@2.0.1

## 2.0.0

### Patch Changes

- Updated dependencies [d7a56d3]
  - @libregrid/core@2.0.0
  - @libregrid/server-side-row-model@2.0.0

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

### Patch Changes

- Updated dependencies [dae02dd]
- Updated dependencies [855cb13]
- Updated dependencies [8291a1c]
  - @libregrid/core@1.4.0
  - @libregrid/server-side-row-model@1.4.0

## 1.3.5

### Patch Changes

- @libregrid/core@1.3.5
  - @libregrid/server-side-row-model@1.3.5

## 1.3.4

### Patch Changes

- Updated dependencies
  - @libregrid/core@1.3.4
  - @libregrid/server-side-row-model@1.3.4

## 1.3.3

### Patch Changes

- @libregrid/core@1.3.3
  - @libregrid/server-side-row-model@1.3.3

## 1.3.1

### Patch Changes

- @libregrid/core@1.3.1
  - @libregrid/server-side-row-model@1.3.1

## 1.3.0

### Patch Changes

- @libregrid/core@1.3.0
  - @libregrid/server-side-row-model@1.3.0

## 1.2.3

### Patch Changes

- cc24da1: minor bug fixes
- Updated dependencies [cc24da1]
  - @libregrid/core@1.2.3
  - @libregrid/server-side-row-model@1.2.3

## 1.2.2

### Patch Changes

- @libregrid/core@1.2.2
  - @libregrid/server-side-row-model@1.2.2

## 1.2.1

### Patch Changes

- @libregrid/core@1.2.1
  - @libregrid/server-side-row-model@1.2.1

## 1.2.0

### Minor Changes

- 3a7c86d: Phase 16 — server-side selection for SSRM grids over very large data sets.

  - **New `@libregrid/server-side-selection`** — durable, spec-based row selection for AG Grid Community server-side row model grids. Registers a `selectionSvc` bean for SSRM (Community's `RowSelectionModule` gates its service to the client-side/infinite/viewport row models, so SSRM grids previously had no selection service and every selection gesture was a silent no-op). Adds the compact selection spec (`all` filter terms, `group` route terms, server-only exceptions/additions) captured from UI and API selection, debounced into small `applyOps` batches, and hydrated back onto the datasource cache via `resolveSelected`. Includes the footer (per-page + total counts, spec-level Select All / Deselect All, and the R6 "Show All Selected" selection view) and tab-isolated `{gridId}:{tabId}` identity.
  - **`@libregrid/server-side-row-model`** — the row model now keeps a per-node selection working copy: `getSsrmRoute` exposes a node's group route, `forEachNodeAfterFilter` walks the loaded-and-filtered set, node-creation sites call `updateRowSelectable`, `refreshStore` preserves and reapplies the working copy, `setDatasource` resets it, and evicted blocks purge their selection state so it is re-resolved from the spec on reload.
  - **`@libregrid/all`** re-exports the new module, services, and types.

  Selection semantics: terms accumulate (R1), survive filter changes (R2), exceptions override terms (R3), Select All (filtered) clears in-scope exceptions then appends the term (R4), groups are atomic both directions (R5), the selection view is `selected(spec) ∧ filterModel` with filters untouched (R6), and the header checkbox is viewport-only (R7). See `docs/phases/phase-16-server-side-selection.md`.

### Patch Changes

- Updated dependencies [3a7c86d]
  - @libregrid/server-side-row-model@1.2.0
  - @libregrid/core@1.2.0
