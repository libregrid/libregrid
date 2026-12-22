import { AllCommunityModule, ModuleRegistry, createGrid } from 'ag-grid-community';
import { AdvancedFilterModule } from '@libregrid/advanced-filter';
import { AiToolkitModule } from '@libregrid/ai-toolkit';
import { RowGroupingModule } from '@libregrid/row-grouping';
import { PivotModule } from '@libregrid/pivot';
import { SetFilterModule } from '@libregrid/set-filter';
import {
  AI_PROTOCOL,
  revisionFor,
  type GridCommandRequest,
  type JsonObject,
  type JsonSchema,
} from '@libregrid/ai-protocol';
ModuleRegistry.registerModules([
  AllCommunityModule,
  AdvancedFilterModule,
  AiToolkitModule,
  RowGroupingModule,
  PivotModule,
  SetFilterModule,
]);

export function captureGrid(
  options: { advanced?: boolean; seeded?: boolean; regions?: string[] } = {},
): {
  currentState: JsonObject;
  gridSchema: JsonSchema;
} {
  const host = document.createElement('div');
  host.style.width = '800px';
  host.style.height = '400px';
  document.body.append(host);
  const api = createGrid(host, {
    columnDefs: [
      {
        field: 'order',
        headerName: 'Sales order',
        cellDataType: 'text',
        filter: 'agTextColumnFilter',
      },
      {
        field: 'amountUsd',
        headerName: 'Sales amount (USD)',
        cellDataType: 'number',
        filter: 'agNumberColumnFilter',
        enableValue: true,
      },
      {
        field: 'region',
        headerName: 'Sales region',
        cellDataType: 'text',
        filter: 'agSetColumnFilter',
        filterParams: { values: options.regions ?? ['North America', 'Europe'] },
        enableRowGroup: true,
        enablePivot: true,
      },
      {
        field: 'category',
        headerName: 'Product category',
        cellDataType: 'text',
        filter: 'agSetColumnFilter',
        filterParams: { values: ['Hardware', 'Software License'] },
        enableRowGroup: true,
        enablePivot: true,
      },
    ],
    defaultColDef: { sortable: true, resizable: true },
    enableAdvancedFilter: options.advanced === true,
    rowData: [
      { order: 'SO-1', amountUsd: 7_800, region: 'North America', category: 'Hardware' },
      { order: 'SO-2', amountUsd: 3_100, region: 'North America', category: 'Software License' },
      { order: 'SO-3', amountUsd: 5_450, region: 'Europe', category: 'Hardware' },
    ],
  });

  if (options.seeded) {
    api.setFilterModel({
      amountUsd: { filterType: 'number', type: 'greaterThan', filter: 1_000 },
      region: { filterType: 'set', values: ['Europe'] },
    });
    api.applyColumnState({
      state: [
        { colId: 'amountUsd', sort: 'asc' },
        { colId: 'order', hide: true },
      ],
    });
  }

  const gridSchema = api.getStructuredSchema({
    columns: {
      amountUsd: { description: 'The sales order total in US dollars' },
      region: { description: 'Sales territory', includeSetValues: true },
      category: { description: 'Hardware or Software License', includeSetValues: true },
    },
  }) as JsonSchema;
  const currentState = JSON.parse(JSON.stringify(api.getState())) as JsonObject;
  api.destroy();
  host.remove();
  return { currentState, gridSchema };
}

export function request(
  command: string,
  captured: { currentState: JsonObject; gridSchema: JsonSchema },
): GridCommandRequest {
  return {
    protocol: AI_PROTOCOL,
    requestId: `openrouter-${command.slice(0, 12)}`,
    revision: revisionFor({
      gridSchema: captured.gridSchema as JsonObject,
      currentState: captured.currentState,
    }),
    command,
    gridSchema: captured.gridSchema,
    currentState: captured.currentState,
    context: {},
  };
}
