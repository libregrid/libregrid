/** @vitest-environment jsdom */
import { it, expect } from 'vitest';
import { inventory, review } from './inventory';
import { captureInventory } from '../../packages/ai-gateway/src/testing/inventoryGrid';
import { interpretGridCommand } from '@libregrid/ai-client';
import { vocabulary } from './vocabulary';
import { demoChat, chatModel } from './chat';
import { demoKey } from './key';
import {
  createGridCommandHandler,
  createSystemOneProvider,
  createOpenRouterJevEngine,
} from '@libregrid/ai-gateway';
import { stableJson, type GridCommandResponse, type JsonObject } from '@libregrid/ai-protocol';
import { captureGrid, request } from '../../packages/ai-gateway/src/testing/openRouterGrid';

const sort = { sort: { sortModel: [{ colId: 'amountUsd', sort: 'desc', type: 'default' }] } };
const group = { rowGroup: { groupColIds: ['region'] } };
const sum = { aggregation: { aggregationModel: [{ colId: 'amountUsd', aggFunc: 'sum' }] } };
const europe = { filterType: 'set', values: ['Europe'] };
const amount = { filterType: 'number', type: 'greaterThan', filter: 5000, filterTo: null };
function filter(values: JsonObject) {
  return {
    filter: {
      advancedFilterModel: null,
      filterModel: { order: null, amountUsd: null, region: null, category: null, ...values },
    },
  };
}

// Exact expected state for the changed features. A refusal is correct only when
// explicitly expected. Invalid output and transport errors never count as passes.
const cases: [
  string,
  JsonObject | 'refuse' | 'clarify',
  { seeded?: boolean; advanced?: boolean; regions?: string[] }?,
][] = [
  ['Sort the sales amount from highest to lowest', sort],
  ['Group the rows by sales region', group],
  ['Total the sales amount', sum],
  ['Group by region and total the sales amount', { ...group, ...sum }],
  [
    'Pivot by product category',
    { pivot: { pivotMode: true, pivotColIds: ['category'], pivotSortModel: null } },
  ],
  ['Hide the sales order column', { columnVisibility: { hiddenColIds: ['order'] } }],
  [
    'Hide category',
    { columnVisibility: { hiddenColIds: ['order', 'category'] } },
    { seeded: true },
  ],
  [
    'Show hardware sales over $5,000',
    filter({ amountUsd: amount, category: { filterType: 'set', values: ['Hardware'] } }),
  ],
  [
    'Show only European sales over $5,000, sorted highest first',
    { ...filter({ amountUsd: amount, region: europe }), ...sort },
  ],
  ['Show sales under 3500', filter({ amountUsd: { ...amount, type: 'lessThan', filter: 3500 } })],
  [
    'Clear every filter',
    { filter: { filterModel: null, advancedFilterModel: null } },
    { seeded: true },
  ],
  [
    'Set the sales order column width to 240 pixels',
    { columnSizing: { columnSizingModel: [{ colId: 'order', width: 240, flex: null }] } },
  ],
  ['Hide the sales rep column', 'refuse'],
  ['Size the columns to fit their content', 'refuse'],
  ['Order me a pizza', 'refuse'],
  ['Sort it', 'refuse'],
  [
    'Show sales in North America over $1,000 that closed after March 2026',
    'refuse',
    { advanced: true },
  ],
];

const extra: typeof cases = [
  [
    'Order sales amount from smallest to largest',
    { sort: { sortModel: [{ colId: 'amountUsd', sort: 'asc', type: 'default' }] } },
  ],
  [
    'Average sales amount by product category',
    {
      rowGroup: { groupColIds: ['category'] },
      aggregation: { aggregationModel: [{ colId: 'amountUsd', aggFunc: 'avg' }] },
    },
  ],
  [
    'Show orders of at least $2,500.50',
    filter({ amountUsd: { ...amount, type: 'greaterThanOrEqual', filter: 2500.5 } }),
  ],
  ['Unhide the sales order column', { columnVisibility: { hiddenColIds: [] } }, { seeded: true }],
  ['Remove sorting', { sort: { sortModel: [] } }, { seeded: true }],
  [
    'Only show software licenses from North America',
    filter({
      region: { filterType: 'set', values: ['North America'] },
      category: { filterType: 'set', values: ['Software License'] },
    }),
  ],
  ['What are my top 10 deals?', 'refuse'],
  ['Sort by profit and hide the region column', 'refuse'],
  ['Hide both region and category', 'refuse'],
  ['Show Europe or North America', 'refuse'],
  [
    'Only show hardware',
    filter({
      region: europe,
      amountUsd: { ...amount, filter: 1000 },
      category: { filterType: 'set', values: ['Hardware'] },
    }),
    { seeded: true },
  ],
  ['Show orders closed yesterday', 'refuse'],
];

const asia = { filterType: 'set', values: ['Asia Pacific'] };
const asiaOnly = filter({ region: asia });
const matching: typeof cases = [
  ['Region is Asia', asiaOnly],
  ['Region is "asia pacific"', asiaOnly],
  ['Region is aSiA-PACIFIC', asiaOnly],
  ['region is Aisa Pacific', asiaOnly],
  ['Regoin is Asia Pacfic', asiaOnly],
  ['territory equals APAC', asiaOnly],
  ['Market is Pacific', asiaOnly],
  ['show Asian sales', asiaOnly],
  [
    'show me asian sales over 5k biggest first',
    { ...filter({ region: asia, amountUsd: amount }), ...sort },
  ],
  [
    'Show European sales over $5,000, sorted highest first',
    { ...filter({ region: europe, amountUsd: amount }), ...sort },
  ],
  ['Region is America', filter({ region: { filterType: 'set', values: ['North America'] } })],
  ['region is america', 'clarify', { regions: ['North America', 'South America'] }],
  ['region is Australia', 'clarify'],
  [
    'category is software licenses',
    filter({ category: { filterType: 'set', values: ['Software License'] } }),
  ],
  [
    'Region is Asia',
    {
      filter: {
        filterModel: null,
        advancedFilterModel: {
          colId: 'region',
          filterType: 'text',
          type: 'equals',
          filter: 'Asia Pacific',
        },
      },
    },
    { advanced: true },
  ],
];

const live = process.env.LIBREGRID_JEV_BENCHMARK === '1' ? it : it.skip;
live('measures provider command accuracy on synthetic grids', { timeout: 300_000 }, async () => {
  const apiKey = demoKey();
  let cost = 0;
  let correct = 0;
  let errors = 0;
  let refused = 0;
  let unexpectedRefusals = 0;
  let incorrectProposals = 0;
  let calls = 0;
  let clarifications = 0;
  let costMissing = false;
  const latencies: number[] = [];
  const chat = process.env.AI_BENCHMARK_MODEL === 'nemotron';
  const transport: typeof fetch = async (url, options) => {
    calls++;
    const response = await fetch(url, options);
    const data = await response.clone().json();
    if (typeof data.usage?.cost === 'number') cost += data.usage.cost;
    else if (response.ok) costMissing = true;
    if (process.env.JEV_DEBUG === '1') {
      const questions = JSON.parse(String(options?.body)).questions;
      for (const [key, answer] of Object.entries(data.answers ?? {}) as [
        string,
        { choice: string; confidence: number },
      ][]) {
        if (answer.choice !== 'skip' || answer.confidence < 0.8)
          console.log(key, questions[key].criteria[answer.choice], answer.confidence);
      }
    }
    return response;
  };
  const engine = createOpenRouterJevEngine({ apiKey, fetch: transport });
  const handler = createGridCommandHandler({
    provider: chat ? demoChat(apiKey, transport) : createSystemOneProvider({ engine }),
    timeoutMs: chat ? 60_000 : 8000,
  });
  const suite = process.env.JEV_SUITE ?? 'sales';
  if (!['inventory', 'sales', 'review', 'matching'].includes(suite))
    throw new Error('Unknown JEV_SUITE');
  if (chat && suite !== 'matching') throw new Error('Use JEV_SUITE=matching for Nemotron');
  const examples =
    suite === 'matching'
      ? matching
      : suite === 'review'
        ? review
        : suite === 'inventory'
          ? inventory
          : [...cases, ...extra];
  for (const [command, expected, options] of examples) {
    if (cost >= 0.1 || calls >= 30) throw new Error('Stopped at benchmark budget guard');
    const captured =
      suite === 'matching'
        ? captureGrid({ regions: ['Asia Pacific', 'North America', 'Europe'], ...options })
        : suite !== 'sales'
          ? captureInventory(options?.advanced)
          : captureGrid(options);
    const start = performance.now();
    const interpreted = interpretGridCommand(
      command,
      captured.gridSchema,
      suite === 'matching' ? vocabulary : {},
    );
    if (interpreted.clarification) {
      const ok = expected === 'clarify' && interpreted.clarification.choices.length >= 2;
      if (ok) {
        correct++;
        clarifications++;
      } else unexpectedRefusals++;
      console.log(ok ? 'CLARIFIED' : 'MISS', command);
      continue;
    }
    const callsBefore = calls;
    const payload = request(interpreted.command, captured);
    if (chat)
      payload.context = {
        facts: {
          columns: {
            order: 'Order ID (text)',
            amountUsd: 'Sales in USD (number)',
            region: options?.advanced
              ? 'Region (text)'
              : { filterType: 'set', values: ['Asia Pacific', 'North America', 'Europe'] },
            category: options?.advanced
              ? 'Category (text)'
              : { filterType: 'set', values: ['Hardware', 'Software License'] },
          },
        },
      };
    const response = await handler(
      new Request('http://localhost/v1/grid-command', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    );
    if (costMissing) throw new Error('Missing usage cost, stopping');
    const elapsed = Math.round(performance.now() - start);
    if (calls !== callsBefore) latencies.push(elapsed);
    const result = (await response.json()) as GridCommandResponse;
    if (result.status === 'error' && process.env.JEV_DEBUG === '1')
      console.log(result.error.message.slice(0, 400));
    const actual =
      result.status === 'ok'
        ? Object.fromEntries(
            Object.entries(result.output.gridState).filter(([, value]) => value !== null),
          )
        : result.error.code === 'MODEL_REFUSAL'
          ? 'refuse'
          : result.error.code;
    if (actual === 'refuse') {
      refused++;
      if (expected !== 'refuse') unexpectedRefusals++;
    } else if (typeof actual === 'string') errors++;
    if (typeof actual === 'object' && actual.columnSizing) {
      const model = (actual.columnSizing as { columnSizingModel: JsonObject[] }).columnSizingModel;
      actual.columnSizing = { columnSizingModel: model.filter((item) => item.colId === 'order') };
    }
    const match = stableJson(actual) === stableJson(expected);
    if (match) correct++;
    else if (typeof actual === 'object') incorrectProposals++;
    console.log(match ? 'OK' : 'MISS', elapsed, command, match ? '' : JSON.stringify(actual));
  }
  latencies.sort((a, b) => a - b);
  const medianMs =
    ((latencies[Math.floor((calls - 1) / 2)] ?? 0) + (latencies[Math.floor(calls / 2)] ?? 0)) / 2;
  console.log({
    suite,
    model: chat ? chatModel : engine.model,
    correct,
    total: examples.length,
    refused,
    unexpectedRefusals,
    incorrectProposals,
    clarifications,
    errors,
    calls,
    medianMs,
    p95Ms: latencies[Math.ceil(calls * 0.95) - 1],
    cost,
  });
  expect(clarifications).toBe(examples.filter(([, expected]) => expected === 'clarify').length);
  expect(errors).toBe(0);
  expect(incorrectProposals).toBe(0);
  const supported = examples.filter(
    ([, expected]) => expected !== 'refuse' && expected !== 'clarify',
  ).length;
  expect((supported - unexpectedRefusals) / supported).toBeGreaterThanOrEqual(0.9);
});
