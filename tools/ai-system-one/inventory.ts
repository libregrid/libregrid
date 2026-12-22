import type { JsonObject } from '@libregrid/ai-protocol';

function ordinary(values: JsonObject) {
  return {
    filter: {
      advancedFilterModel: null,
      filterModel: {
        sku: null,
        title: null,
        units: null,
        price: null,
        arrival: null,
        depot: null,
        ...values,
      },
    },
  };
}
function advanced(tree: JsonObject) {
  return { filter: { filterModel: null, advancedFilterModel: tree } };
}
function condition(type: string, filter: number | string, filterTo: number | null = null) {
  return { filterType: typeof filter, type, filter, filterTo };
}
function text(type: string, filter: string) {
  return { ...condition(type, filter), filterType: 'text' };
}
function date(type: string, from: string, to?: string) {
  return {
    filterType: 'date',
    type,
    dateFrom: from + 'T00:00:00',
    dateTo: to ? to + 'T00:00:00' : null,
  };
}

export const inventory: [string, JsonObject | 'refuse', { advanced?: boolean }?][] = [
  ['Products whose name contains "pencil"', ordinary({ title: text('contains', 'pencil') })],
  ['Stock codes starting with "AB-1"', ordinary({ sku: text('startsWith', 'AB-1') })],
  ['Product name ends with pen', ordinary({ title: text('endsWith', 'pen') })],
  ['Arrival after 2026-06-01', ordinary({ arrival: date('greaterThan', '2026-06-01') })],
  ['Arrived before July 1, 2026', ordinary({ arrival: date('lessThan', '2026-07-01') })],
  [
    'Arrival between 2026-03-01 and 2026-05-31',
    ordinary({ arrival: date('inRange', '2026-03-01', '2026-05-31') }),
  ],
  ['Price between $2.50 and $6.75', ordinary({ price: condition('inRange', 2.5, 6.75) })],
  [
    'Stock above 5 units and price under $10',
    ordinary({ units: condition('greaterThan', 5), price: condition('lessThan', 10) }),
  ],
  [
    'Units above 8 and below 18',
    ordinary({
      units: {
        filterType: 'number',
        operator: 'AND',
        conditions: [condition('greaterThan', 8), condition('lessThan', 18)],
      },
    }),
  ],
  [
    'Show Denver products that arrived after 2026-02-28',
    ordinary({
      depot: { filterType: 'set', values: ['Denver'] },
      arrival: date('greaterThan', '2026-02-28'),
    }),
  ],
  [
    'Sort by stock code descending',
    { sort: { sortModel: [{ colId: 'sku', sort: 'desc', type: 'default' }] } },
  ],
  [
    'Group by warehouse and average the unit price',
    {
      rowGroup: { groupColIds: ['depot'] },
      aggregation: { aggregationModel: [{ colId: 'price', aggFunc: 'avg' }] },
    },
  ],
  [
    '(Units below 5 or price above 6) and arrival after 2026-06-25',
    advanced({
      filterType: 'join',
      type: 'AND',
      conditions: [
        {
          filterType: 'join',
          type: 'OR',
          conditions: [
            { filterType: 'number', colId: 'units', type: 'lessThan', filter: 5 },
            { filterType: 'number', colId: 'price', type: 'greaterThan', filter: 6 },
          ],
        },
        { filterType: 'dateString', colId: 'arrival', type: 'greaterThan', filter: '2026-06-25' },
      ],
    }),
    { advanced: true },
  ],
  [
    'Price below 5 or stock code equals "AB-224"',
    advanced({
      filterType: 'join',
      type: 'OR',
      conditions: [
        { filterType: 'number', colId: 'price', type: 'lessThan', filter: 5 },
        { filterType: 'text', colId: 'sku', type: 'equals', filter: 'AB-224' },
      ],
    }),
    { advanced: true },
  ],
  ['Show zero inventory', 'refuse'],
  ['Units over 10 or price below 6', 'refuse'],
  ['Prices at least $30', 'refuse'],
  ['Show units below 5 and email my supervisor', 'refuse'],
  ['Add 4 units to inventory', 'refuse'],
  ['Hide stock code and sort by supplier', 'refuse'],
  ['Hide stock code and delete all inventory', 'refuse'],
  ['Arrival on 2026-02-29', 'refuse'],
  ['Arrival before 01/02/2026', 'refuse'],
  ['Price between 60 and 30', 'refuse'],
  ['Show the expensive ones', 'refuse'],
];

// Keep these phrasings separate from prompt development. Record first-pass
// results before using any failures as regression tests.
export const review: typeof inventory = [
  ['Only list stock codes that end with "224"', ordinary({ sku: text('endsWith', '224') })],
  [
    'Products with unit price above $4.25 and units in stock below 20',
    ordinary({ price: condition('greaterThan', 4.25), units: condition('lessThan', 20) }),
  ],
  [
    'Sort products alphabetically by product name',
    { sort: { sortModel: [{ colId: 'title', sort: 'asc', type: 'default' }] } },
  ],
  ['Hide the arrival date column', { columnVisibility: { hiddenColIds: ['arrival'] } }],
  [
    'Products that arrived on or after 2026-05-05',
    ordinary({ arrival: date('greaterThanOrEqual', '2026-05-05') }),
  ],
  ['Units in stock between 7 and 19', ordinary({ units: condition('inRange', 7, 19) })],
  [
    'Only include products in Seattle',
    ordinary({ depot: { filterType: 'set', values: ['Seattle'] } }),
  ],
  [
    'Stock code starts with "CF" or units over 15',
    advanced({
      filterType: 'join',
      type: 'OR',
      conditions: [
        { filterType: 'text', colId: 'sku', type: 'startsWith', filter: 'CF' },
        { filterType: 'number', colId: 'units', type: 'greaterThan', filter: 15 },
      ],
    }),
    { advanced: true },
  ],
  ['Move all items to Denver', 'refuse'],
  ['Set the price to $1', 'refuse'],
  ['Filter the supervisor to "Kim" and sort by price', 'refuse'],
  ['Show all arrivals before 30/12/26', 'refuse'],
];
