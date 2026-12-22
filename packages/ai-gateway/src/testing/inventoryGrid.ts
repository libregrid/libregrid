import { createGrid } from 'ag-grid-community';
import type { JsonObject } from '@libregrid/ai-protocol';
import './openRouterGrid';

/** A second domain with two numeric columns, dates and a restricted operator list. */
export function inventoryGrid(advanced = false) {
  const host = document.createElement('div');
  document.body.append(host);
  const api = createGrid(host, {
    enableAdvancedFilter: advanced,
    defaultColDef: { sortable: true, resizable: true },
    columnDefs: [
      {
        field: 'sku',
        headerName: 'Stock code',
        cellDataType: 'text',
        filter: 'agTextColumnFilter',
      },
      {
        field: 'title',
        headerName: 'Product name',
        cellDataType: 'text',
        filter: 'agTextColumnFilter',
      },
      {
        field: 'units',
        headerName: 'Units in stock',
        cellDataType: 'number',
        filter: 'agNumberColumnFilter',
        enableValue: true,
      },
      {
        field: 'price',
        headerName: 'Unit price',
        cellDataType: 'number',
        filter: 'agNumberColumnFilter',
        enableValue: true,
        filterParams: { filterOptions: ['equals', 'lessThan', 'greaterThan', 'inRange'] },
      },
      {
        field: 'arrival',
        headerName: 'Arrival date',
        cellDataType: 'dateString',
        filter: 'agDateColumnFilter',
        filterParams: { useIsoSeparator: true },
      },
      {
        field: 'depot',
        headerName: 'Warehouse',
        cellDataType: 'text',
        filter: 'agSetColumnFilter',
        filterParams: { values: ['Boston', 'Denver', 'Seattle'] },
        enableRowGroup: true,
        enablePivot: true,
      },
    ],
    rowData: [
      {
        sku: 'AB-102',
        title: 'Blue pencil',
        units: 20,
        price: 4,
        arrival: '2026-05-11',
        depot: 'Boston',
      },
      {
        sku: 'AB-224',
        title: 'Red pencil',
        units: 12,
        price: 7,
        arrival: '2026-06-20',
        depot: 'Denver',
      },
      {
        sku: 'CF-103',
        title: 'Blue pen',
        units: 2,
        price: 3,
        arrival: '2026-07-01',
        depot: 'Seattle',
      },
    ],
  });
  return {
    api,
    destroy() {
      api.destroy();
      host.remove();
    },
  };
}

export function captureInventory(advanced = false) {
  const { api, destroy } = inventoryGrid(advanced);
  try {
    return {
      gridSchema: api.getStructuredSchema({ columns: { depot: { includeSetValues: true } } }),
      currentState: JSON.parse(JSON.stringify(api.getState())) as JsonObject,
    };
  } finally {
    destroy();
  }
}
