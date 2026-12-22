import { UserColumnsService } from './userColumnsService';
import type {
  AgColumn,
  BeanCollection,
  ColKey,
  RefreshCalculatedColumnsParams,
  _ModuleWithApi,
} from 'ag-grid-community';
import { EnterpriseCoreModule } from '@libregrid/core';
import { FormulaService } from '@libregrid/formulas';
import { CalculatedColumnsService } from './calculatedColumnsService';
import { calculatedColumnsCss } from './calculatedColumnsCss';
import { VERSION } from './version';

/** The GridApi surface contributed by this module's `apiFunctions`. */
export interface CalculatedColumnsGridApi {
  /**
   * Open the dialog for an existing calculated column. Does nothing when
   * Calculated Columns are disabled or the key is not a calculated column.
   */
  openCalculatedColumnDialog(column: ColKey): void;
  /**
   * Open the Add Calculated Column dialog. The new column goes after
   * `sourceColumn`, or last when it is omitted or unknown. Does not open in
   * pivot mode.
   */
  openAddCalculatedColumnDialog(sourceColumn?: ColKey): void;
  /**
   * Revalidate committed calculated expressions (all calculated columns, or
   * only `params.columns`), update saved errors and recalculate the cells.
   */
  refreshCalculatedColumns(params?: RefreshCalculatedColumnsParams): void;
}

function calculatedColsSvc(beans: BeanCollection): CalculatedColumnsService | undefined {
  return beans.calculatedColsSvc as CalculatedColumnsService | undefined;
}

/** A primary (non-pivot-result) column for `key`, or `undefined`. */
function primaryColumn(beans: BeanCollection, key: ColKey | undefined): AgColumn | undefined {
  if (key == null) return undefined;
  const colModel = beans.colModel as unknown as { colDefList: AgColumn[] };
  return colModel.colDefList.find((col) => col === key || col.colId === key || col.getColDef() === key);
}

function openCalculatedColumnDialog(beans: BeanCollection, column: ColKey): void {
  const col = primaryColumn(beans, column);
  if (!col?.isCalculated()) return;
  calculatedColsSvc(beans)?.openCalculatedColumnDialog(col, 'edit', true);
}

function openAddCalculatedColumnDialog(beans: BeanCollection, sourceColumn?: ColKey): void {
  calculatedColsSvc(beans)?.openCalculatedColumnDialog(primaryColumn(beans, sourceColumn) ?? null, 'add', true);
}

function refreshCalculatedColumns(beans: BeanCollection, params?: RefreshCalculatedColumnsParams): void {
  calculatedColsSvc(beans)?.refreshCalculatedColumns(params);
}

/**
 * Registers the beans Community's calculated-column seams expect:
 *
 * - `formula` (`FormulaService`, from `@libregrid/formulas`) — the canonical
 *   expression evaluator Community routes calculated-column cell values
 *   through (`ValueService.getValueFromData`), plus the formula-error hooks
 *   driving the `formula-error` CSS class and cell tooltips. Declaring the
 *   same class as `FormulasModule` means exactly one instance serves both
 *   features (the context dedupes module beans by class identity).
 * - `calculatedColsSvc` (`CalculatedColumnsService`) — the dynamic-column
 *   lifecycle: dialog-created columns spliced into the column build
 *   (`contributeTo`), user-column-layer record, add/edit/remove dialog,
 *   menu items, edit highlighting, and the `calculatedColumn*` events.
 *
 * `calculatedColumns` on the grid options (boolean or
 * `{ dataTypes, expressionPickers, applyMode, suppressColumnHighlighting }`)
 * enables the feature. Calculated columns are always read-only; Community
 * enforces that in its edit/paste/setValue paths via `AgColumn.isCalculated()`.
 *
 * Grid API: `openCalculatedColumnDialog`, `openAddCalculatedColumnDialog` and
 * `refreshCalculatedColumns` (the reserved `_CalculatedColumnsGridApi` slots).
 *
 * @feature CalculatedColumns
 */
export const CalculatedColumnsModule: _ModuleWithApi<CalculatedColumnsGridApi> = {
  moduleName: 'CalculatedColumns',
  version: VERSION,
  enterprise: true,
  dependsOn: [EnterpriseCoreModule],
  beans: [FormulaService, UserColumnsService, CalculatedColumnsService],
  css: [calculatedColumnsCss],
  apiFunctions: { openCalculatedColumnDialog, openAddCalculatedColumnDialog, refreshCalculatedColumns },
};
