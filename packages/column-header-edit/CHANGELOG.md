# @libregrid/column-header-edit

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

### Patch Changes

- Updated dependencies [dae02dd]
- Updated dependencies [855cb13]
- Updated dependencies [8291a1c]
  - @libregrid/core@1.4.0
  - @libregrid/menu@1.4.0

## 1.3.5

### Patch Changes

- @libregrid/core@1.3.5
  - @libregrid/menu@1.3.5

## 1.3.4

### Patch Changes

- Updated dependencies
  - @libregrid/core@1.3.4
  - @libregrid/menu@1.3.4

## 1.3.3

### Patch Changes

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
