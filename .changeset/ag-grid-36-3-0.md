---
'@libregrid/advanced-filter': minor
'@libregrid/ai-toolkit': minor
'@libregrid/calculated-columns': minor
'@libregrid/cell-selection': minor
'@libregrid/clipboard': minor
'@libregrid/core': minor
'@libregrid/filters-tool-panel': minor
'@libregrid/formulas': minor
'@libregrid/master-detail': minor
'@libregrid/menu': minor
'@libregrid/notes': minor
'@libregrid/pivot': minor
'@libregrid/row-grouping': minor
'@libregrid/row-numbers': minor
'@libregrid/server-side-row-model': minor
'@libregrid/server-side-selection': minor
---

Support `ag-grid-community` 36.3.0.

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
