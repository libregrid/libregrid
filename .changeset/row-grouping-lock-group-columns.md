---
'@libregrid/columns-tool-panel': minor
'@libregrid/row-grouping': minor
'@libregrid/core': minor
---

Implement `groupLockGroupColumns`. The user can no longer remove or reorder the
first N row-group columns (`-1` for all), or move other columns into their
positions, from the row-group panel, the columns tool panel's Row Groups
section, or the column menu ("Stop grouping" is disabled for a locked column).
The grid API is unaffected. `@libregrid/core` exports `getLockedGroupCount` and
`isRowGroupColumnLocked`.
