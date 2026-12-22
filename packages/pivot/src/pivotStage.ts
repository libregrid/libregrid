import type { BeanCollection, _ReactionSlot } from 'ag-grid-community';
import { BeanStub, _getClientSideRowModel, type NamedBean } from 'ag-grid-community';
import type { AgColumn, ChangedPath, GridOptions, _IRowNodePivotStage, RowNode } from 'ag-grid-community';
import { createGeneratedPivotDefs } from './pivotResultColsService';
import type { PivotResultColsService } from './pivotResultColsService';

function pivotKey(value: unknown): string {
  if (value === null) return '\u0000null';
  if (value === undefined) return '\u0000undefined';
  return String(value);
}

/** Builds result columns from the current leaf rows before the aggregation stage runs. */
export class PivotStage extends BeanStub implements _IRowNodePivotStage, NamedBean {
  public beanName = 'pivotStage' as const;
  public optionReactions!: _ReactionSlot;
  public wireBeans(beans: BeanCollection): void {
    this.optionReactions = beans.syncSvc.reactions.add({ refresh: this.refreshProps }, ['rows', 'rowModel']);
  }

  public readonly step = 'pivot' as const;
  public readonly refreshProps: (keyof GridOptions)[] | null = ['pivotMode', 'pivotMaxGeneratedColumns'];
  public applyOptions(): void { this.signature = null; }
  public refreshColDefs(): void { this.signature = null; this.execute(undefined); }
  private signature: string | null = null;

  public execute(_changedPath: ChangedPath | undefined): boolean {
    const csrm = _getClientSideRowModel(this.beans);
    const pivotColumns = this.beans.pivotColsSvc?.columns ?? [];
    const result = this.beans.pivotResultCols as PivotResultColsService | undefined;
    if (!csrm || !result) return false;
    if (!this.beans.colModel.isPivotActive()) {
      const changed = this.signature !== null || result.pivotCols !== null;
      this.signature = null;
      if (changed) result.hide('api');
      return changed;
    }
    if (result.suppliedColDefs) {
      const wasHidden = result.pivotCols === null;
      result.restoreSupplied('api');
      return wasHidden;
    }
    const valueColumns = this.beans.valueColsSvc?.columns ?? [];
    const rows = csrm.rootNode?.allLeafChildren ?? [];
    const keys = this.collectKeys(rows, pivotColumns);
    const limit = this.gos.get('pivotMaxGeneratedColumns');
    const max = typeof limit === 'number' ? limit : -1;
    const used = max >= 0 ? keys.slice(0, Math.floor(max / Math.max(valueColumns.length, 1))) : keys;
    const signature = JSON.stringify({ keys: used, values: valueColumns.map((column) => column.getColId()) });
    if (signature === this.signature) return false;
    this.signature = signature;
    result.setGenerated(createGeneratedPivotDefs(used, valueColumns), 'api');
    return true;
  }

  private collectKeys(rows: RowNode[], columns: AgColumn[]): string[][] {
    const unique = new Map<string, string[]>();
    for (const row of rows) {
      const keys = columns.map((column) => pivotKey(this.beans.valueSvc.getValue(column, row, 'data', true)));
      unique.set(JSON.stringify(keys), keys);
    }
    return [...unique.values()].sort((a, b) => {
      for (const [i, column] of columns.entries()) {
        const left = a[i]!;
        const right = b[i]!;
        if (left === right) continue;
        if (column.pivotSort === null) return 0;
        const compare = column.getColDef().pivotComparator;
        const order = compare ? compare(left, right) : left.localeCompare(right);
        return column.pivotSort === 'desc' ? -order : order;
      }
      return 0;
    });
  }
}

export function pivotKeyForValue(value: unknown): string { return pivotKey(value); }
