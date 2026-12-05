---
'@libregrid/columns-tool-panel': minor
'@libregrid/row-grouping': minor
'@libregrid/core': minor
---

When the user groups a column from the row-group panel, the columns tool panel
or the column menu, hide it; when the user ungroups it, show it again. This
matches the documented AG Grid behaviour for user grouping. Implement
`suppressGroupChangesColumnVisibility` (`true`, `'suppressHideOnGroup'`,
`'suppressShowOnUngroup'`) and the deprecated `suppressRowGroupHidesColumns` /
`suppressMakeColumnVisibleAfterUnGroup`.

Grouping through the API (`addRowGroupColumns`, `removeRowGroupColumns`,
`setRowGroupColumns`, column state, `colDef.rowGroup`) does not change column
visibility. `@libregrid/core` exports `changeRowGroupsFromUi` for UI packages.
