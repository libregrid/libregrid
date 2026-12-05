# Gap List

Every ✅/🟡/❌ verdict lives in the per-domain checklists under [`docs/parity/`](.).
This page is the honest, prominent summary — read it before adopting LibreGrid, and
always re-check the domain file for the exact option-level notes.

Audited 2026-08-14; counts refreshed 2026-09-10 against the domain files (1.3.1 baseline, Phase 21). Legend: ✅ done+tested · 🟡 partial (note names the missing part) · ❌ not shipped (rationale in the domain file).

## The headline gaps

1. **Excel export ships, minus three optional sub-features.** Phase 5 delivered the
   OOXML writer and the full export API; sub-PR 5.9 was descoped, so cell images
   (`addImageToCell`), Excel tables (`exportAsExcelTable`) and cell notes are ❌ with
   rationale (see [`excel-export.md`](excel-export.md)). Nested-submenu expansion in the
   Phase 1 context menu is tracked as OPEN-ACTIONS C3.
2. **PDF export is not planned.** No equivalent of AG Grid Enterprise's PDF export;
   documented as out of scope (see the 13A long-tail list below).
3. **Charts are built on MIT ag-charts-community.** Chart types that exist only in the
   commercial AG Charts are ❌ with the rationale "not available in ag-charts-community;
   would require reimplementing a commercial charting product" (see [`integrated-charts.md`](integrated-charts.md)).
4. **Sticky group/total rows are not implemented** (the sticky-row service is never
   registered). Group and total rows render correctly but scroll normally
   (see [`row-grouping.md`](row-grouping.md)).
5. **Drag-and-drop long-tail items** in the columns tool panel are post-1.0: dragging
   into the column-header area, custom drag images, and in-panel function-member
   reordering (see [`columns-tool-panel.md`](columns-tool-panel.md)).
6. **The remaining Class A wave is group-row dragging (A11) alone.** Calculated
   columns, batch editing, cell notes, row numbers, column header editing,
   show-values-as, formulas and group-value editing all shipped in Phases 14–21
   (see [`ENTERPRISE-GAP-PLAN.md`](../../ENTERPRISE-GAP-PLAN.md)). The AI Toolkit
   (Phase 19) now uses a pure live-schema module plus a language-neutral BYOM
   protocol/client/gateway architecture (ADR 0007); live-provider egress is the
   remaining validation gate (see [`ai-toolkit.md`](ai-toolkit.md)).
7. **Incremental aggregation remains an optimisation gap.** The A8 follow-up
   supplies the changed-path factory, fixing stale group totals after leaf edits
   and refreshing visible ancestors in Community's deferred pass. Aggregation
   still recomputes all value columns rather than only changed columns
   (see [`row-grouping.md`](row-grouping.md) → "Editing Groups").

## AG Grid 36.3 additions not yet shipped

Release 1.4.0 supports ag-grid-community 36.3.0: every Community seam that
changed in 36.3 is implemented (see [ADR 0003](../adr/0003-version-compat-policy.md)).
36.3 also adds these Enterprise features. LibreGrid does not have them yet:

- **Set filter:** `preservePreviousValues`, `preservePreviousValuesLimit` and
  `preservePreviousValuesLabel` (keep values that leave the data in the filter
  list), and the `clearPreservedValues` / `clearUnselectedPreservedValues`
  filter actions. The actions do nothing.
- **Calculated columns:** the `isColumnReferenceable`, `getValidationErrors`,
  `applyDebounce` and `processColDef` options; `ColDef.calculatedColumnReadOnly`;
  the `calculatedColumnChanged` event. LibreGrid keeps and returns saved
  expression errors (`calculatedExpressionError` in grid state) but does not
  create them. The three new grid API functions ship.
- **Grand total:** `alwaysShowGrandTotalRow`.
- **Menus:** the `moveLeft` / `moveRight` column menu items; the drop-zone pill
  menu (`getColumnDropZoneMenuItems`, items `moveUp`, `moveDown`, `moveLeft`,
  `moveRight`); the `moveUp` / `moveDown` columns tool panel items.
- **Columns tool panel:** the `reset` button (`ColumnToolPanelAction`).
- **Filters tool panel:** `api.getToolPanelInstance('filters-new')` does not
  return the LibreGrid panel, which is registered as `'filters'`.

## Post-1.0 candidates (phase-13 13A) and remaining Class A items

Documented as optional long-tail work, only shipped if justified after a clean audit:

- testIdSvc (test-ID service)
- PDF export — only if warranted; otherwise out of scope
- Sticky group/total rows
- Columns-panel header-area drag target, custom drag-image component, function-member reordering
- rowGroupPanelSuppressSort alongside a real row-group sorting surface
- Formulas (`@libregrid/formulas` — the largest remaining Class A item; Phase 18's expression engine is the shared core)
- AI Toolkit live-provider validation (the pure module, protocol, browser
  client, gateway, mock, and local wire tests are implemented in Phase 19;
  [ADR 0007](../adr/0007-pure-ai-schema-and-byom-gateway.md))
- Group row dragging (parity row first, then the drag surface)

## Per-domain summary

| Domain | ✅ | 🟡 | ❌ | File |
| --- | --- | --- | --- | --- |
| Row grouping | 65 | 4 | 19 | [`row-grouping.md`](row-grouping.md) — Phase 21 (A8) adds group-value editing and deferred aggregate refresh; `aggregateOnlyChangedColumns` remains partial |
| Aggregation | 32 | 6 | 2 | [`aggregation.md`](aggregation.md) |
| Pivoting | 23 | 2 | 0 | [`pivoting.md`](pivoting.md) |
| Server-side row model | 55 | 0 | 0 | [`server-side-row-model.md`](server-side-row-model.md) |
| Viewport row model | 15 | 0 | 0 | [`viewport-row-model.md`](viewport-row-model.md) |
| Tree data | 15 | 2 | 1 | [`tree-data.md`](tree-data.md) |
| Master / detail | 16 | 0 | 0 | [`master-detail.md`](master-detail.md) |
| Cell selection | 20 | 5 | 0 | [`cell-selection.md`](cell-selection.md) |
| Clipboard | 31 | 4 | 0 | [`clipboard.md`](clipboard.md) |
| Status bar | 25 | 0 | 0 | [`status-bar.md`](status-bar.md) |
| Set filter | 42 | 1 | 0 | [`set-filter.md`](set-filter.md) |
| Multi filter | 15 | 6 | 0 | [`multi-filter.md`](multi-filter.md) |
| Filters tool panel | 28 | 0 | 0 | [`filters-tool-panel.md`](filters-tool-panel.md) |
| Advanced filter | 35 | 0 | 0 | [`advanced-filter.md`](advanced-filter.md) |
| Find | 27 | 0 | 0 | [`find.md`](find.md) |
| Rich select | 9 | 0 | 0 | [`rich-select.md`](rich-select.md) |
| Context menu | 37 | 8 | 0 | [`context-menu.md`](context-menu.md) |
| Column menu | 29 | 16 | 0 | [`column-menu.md`](column-menu.md) |
| Row numbers | 14 | 0 | 0 | [`row-numbers.md`](row-numbers.md) |
| Column header edit | 18 | 0 | 0 | [`column-header-edit.md`](column-header-edit.md) |
| Cell notes | 23 | 0 | 0 | [`cell-notes.md`](cell-notes.md) |
| Side bar | 31 | 0 | 0 | [`side-bar.md`](side-bar.md) |
| Columns tool panel | 46 | 2 | 4 | [`columns-tool-panel.md`](columns-tool-panel.md) |
| Integrated charts | 54 | 1 | 3 | [`integrated-charts.md`](integrated-charts.md) |
| Sparklines | 4 | 0 | 0 | [`integrated-charts.md`](integrated-charts.md) — Sparklines section |
| Excel export | 61 | 8 | 5 | [`excel-export.md`](excel-export.md) — shipped; images, tables and notes descoped (5.9) |
| Batch edit | 13 | 3 | 1 | [`batch-edit.md`](batch-edit.md) — SSRM batch editing ❌ (Enterprise is CSR only) |
| Calculated columns | 26 | 5 | 0 | [`calculated-columns.md`](calculated-columns.md) |
| Formulas | 46 | 3 | 5 | [`formulas.md`](formulas.md) — 🟡: long-hand grammar is LibreGrid-defined (site documents the concept only), Excel formula export unverified, row-number click-to-insert |
| AI toolkit | 19 | 0 | 3 | [`ai-toolkit.md`](ai-toolkit.md) — pure seven-feature schema + protocol/client/BYOM gateway; live OpenAI battery passed 2026-08-25 (`gpt-5.6`) |

The menu domains carry the most 🟡 rows: their checklists track per-item state, and each 🟡
names the exact missing item. Read the domain file before treating a 🟡 count as a
feature-sized gap.
