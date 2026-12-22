# @libregrid/calculated-columns

## 2.0.1

### Patch Changes

- @libregrid/core@2.0.1
  - @libregrid/formulas@2.0.1
  - @libregrid/menu@2.0.1

## 2.0.0

### Patch Changes

- Updated dependencies [d7a56d3]
  - @libregrid/core@2.0.0
  - @libregrid/formulas@2.0.0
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

### Patch Changes

- Updated dependencies [dae02dd]
- Updated dependencies [855cb13]
- Updated dependencies [8291a1c]
  - @libregrid/core@1.4.0
  - @libregrid/formulas@1.4.0
  - @libregrid/menu@1.4.0

## 1.3.5

### Patch Changes

- @libregrid/core@1.3.5
  - @libregrid/formulas@1.3.5
  - @libregrid/menu@1.3.5

## 1.3.4

### Patch Changes

- Updated dependencies
  - @libregrid/core@1.3.4
  - @libregrid/formulas@1.3.4
  - @libregrid/menu@1.3.4

## 1.3.3

### Patch Changes

- @libregrid/core@1.3.3
  - @libregrid/formulas@1.3.3
  - @libregrid/menu@1.3.3

## 1.3.1

### Patch Changes

- c1c53ea: Add `@libregrid/formulas` — per-cell spreadsheet formulas (gap-plan A1, Phase 20) —
  and move the shared expression engine out of `@libregrid/calculated-columns`.

  - New `@libregrid/formulas` package: `=…` cell formulas with A1 notation (`B2`,
    `$A$1`), ranges (`A1:B10`), and the LibreGrid long-hand col/row-ID storage form
    (`[colId:rowId]`, `[colIdStart:rowIdStart..colIdEnd:rowIdEnd]`); the canonical
    `formula` bean (`FormulaService`), `formulaDataSource` external store
    (`FormulaDataService`), `formulaInputManager` editor coordination, the
    tokenising `agFormulaCellEditor` (autocomplete, live validation, range
    highlights), and the reserved `refreshFormulas` grid API.
  - `@libregrid/calculated-columns` now declares the same `FormulaService` class, so
    both modules share one bean instance per grid in either registration order.
    Its engine re-exports (`parseExpression`, `FormulaError`, …) resolve to
    `@libregrid/formulas`; `CalculatedColumnFormulaService` is an alias of
    `FormulaService`.
  - `SUMIF`/`COUNTIF` accept cell ranges in both features (previously array-only).
  - `@libregrid/cell-selection` fill shifts relative references through the
    `formula` bean when it is registered (`updateFormulaByOffset`); without the
    module the fill copies values verbatim.
  - Restriction guards: tree data, pivot mode, active row grouping, and non-CSR row
    models keep formulas inactive and render formula cells blank, per the docs
    compatibility table.
  - Docs app: Formulas route (`/formulas`), feature-catalog entry, and a Playwright
    e2e battery (axe light/dark included).

- Updated dependencies [c1c53ea]
  - @libregrid/formulas@1.3.1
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
  - @libregrid/core@1.2.1
  - @libregrid/menu@1.2.1

## 1.2.0

### Minor Changes

- 192f180: Calculated columns (gap-plan A2, Phase 18): read-only derived data columns with spreadsheet-style expressions. New `@libregrid/calculated-columns` package — the `calculatedColsSvc` + `formula` bean implementations over Community's v36.1.0 seams: bracket-reference expression engine with provided functions and formula error codes, dialog-created columns with anchor placement and Grid State persistence, menu contributions, edit highlighting and the four `calculatedColumn*` events. The accessible add/edit modal includes a visual token canvas, draggable and keyboard-insertable Columns/Functions/Operators/Values palettes, movable and removable expression pills, inline literal editing, a synchronized raw formula field, and live/deferred apply modes. `@libregrid/menu` gains the `calculatedColumn` (column menu) and `calculatedColumnRemove` (context menu) default stubs.

### Patch Changes

- Updated dependencies [3a7c86d]
- Updated dependencies [192f180]
- Updated dependencies [c4c47ae]
- Updated dependencies [3a7c86d]
  - @libregrid/menu@1.2.0
  - @libregrid/core@1.2.0
