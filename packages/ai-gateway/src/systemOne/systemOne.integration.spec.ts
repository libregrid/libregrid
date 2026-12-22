/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest';
import { createGrid } from 'ag-grid-community';
import { createGridAssistant } from '@libregrid/ai-client';
import { inventoryGrid } from '../testing/inventoryGrid';
import { calendar, scan } from './literals';
import { createGridCommandHandler } from '../gateway';
import { createMockProvider } from '../mockProvider';
import { captureGrid, request } from '../testing/openRouterGrid';
import { createSystemOneProvider, type DecisionEngine } from './engine';
import { createOpenRouterJevEngine } from './openRouter';
import { ModelProviderError } from '../provider';

type Picks = Record<string, string>;

function engine(picks: Picks, confidence = 1): DecisionEngine {
  return {
    service: 'test',
    model: 'choices',
    async decide(_, questions) {
      const answers = Object.fromEntries(
        Object.entries(questions).map(([name, question]) => {
          const label = picks[name];
          const choice =
            label === undefined
              ? name === 'scope'
                ? 'supported'
                : 'skip'
              : (Object.keys(question.criteria).find((id) => question.criteria[id] === label) ??
                label);
          return [name, { choice, confidence }];
        }),
      );
      return { answers, providerRequestId: 'test-id' };
    },
  };
}

async function run(
  command: string,
  decisions: DecisionEngine,
  options: { seeded?: boolean; advanced?: boolean; fallback?: boolean } = {},
) {
  const handler = createGridCommandHandler({
    provider: createSystemOneProvider({
      engine: decisions,
      ...(options.fallback ? { fallback: createMockProvider() } : {}),
    }),
  });
  const response = await handler(
    new Request('http://test/v1/grid-command', {
      method: 'POST',
      body: JSON.stringify(request(command, captureGrid(options))),
    }),
  );
  return response.json();
}

describe('System One compilation against the live toolkit', () => {
  it('composes typed decisions with literal operands and ignores unrelated features', async () => {
    const result = await run(
      'Show European sales over $5,000.50 highest first',
      engine({
        sort: 'Sort amountUsd descending',
        set0: 'Filter region to Europe',
        value0: 'Filter amountUsd greaterThan 5000.5',
      }),
    );
    expect(result.output.gridState).toEqual({
      sort: { sortModel: [{ colId: 'amountUsd', sort: 'desc', type: 'default' }] },
      filter: {
        advancedFilterModel: null,
        filterModel: {
          order: null,
          category: null,
          region: { filterType: 'set', values: ['Europe'] },
          amountUsd: { filterType: 'number', type: 'greaterThan', filter: 5000.5, filterTo: null },
        },
      },
      aggregation: null,
      columnSizing: null,
      rowGroup: null,
      pivot: null,
      columnVisibility: null,
    });
    expect(result.output.propertiesToIgnore).toHaveLength(5);
  });

  it('preserves hidden columns and adds a filter to existing sparse AG Grid filters', async () => {
    const result = await run(
      'Hide category and only show hardware',
      engine({
        visibility: 'Hide column category',
        set1: 'Filter category to Hardware',
      }),
      { seeded: true },
    );
    expect(result.output?.gridState).toMatchObject({
      columnVisibility: { hiddenColIds: ['order', 'category'] },
      filter: {
        filterModel: {
          region: { values: ['Europe'] },
          amountUsd: { filter: 1000, filterTo: null },
          category: { values: ['Hardware'] },
        },
      },
    });
  });

  it('supports grouping with aggregation without enabling pivot mode', async () => {
    const result = await run(
      'Average sales by region',
      engine({ group: 'Group rows by region', aggregate: 'Calculate avg of amountUsd' }),
    );
    expect(result.output.gridState).toMatchObject({
      rowGroup: { groupColIds: ['region'] },
      aggregation: { aggregationModel: [{ colId: 'amountUsd', aggFunc: 'avg' }] },
      pivot: null,
    });
  });

  it('handles explicit sizing and pivot choices', async () => {
    const result = await run(
      'Set order width to 250px and pivot by category',
      engine({
        value0: 'Resize order to 250 pixels wide',
        pivot: 'Pivot by category',
      }),
    );
    expect(result.output?.gridState.columnSizing.columnSizingModel).toContainEqual({
      colId: 'order',
      width: 250,
      flex: null,
    });
    expect(result.output.gridState.pivot).toEqual({
      pivotMode: true,
      pivotColIds: ['category'],
      pivotSortModel: null,
    });
  });

  it('rejects conflicting decisions instead of partially applying the command', async () => {
    const picks = { clear: 'Remove all filters', set0: 'Filter region to Europe' };
    expect((await run('Clear filters and show Europe', engine(picks))).error.code).toBe(
      'MODEL_REFUSAL',
    );
    const numeric = {
      value0: 'Filter amountUsd greaterThan 10',
      value1: 'Filter amountUsd lessThan 20',
    };
    const range = await run('Sales over 10 and under 20', engine(numeric));
    expect(range.output.gridState.filter.filterModel.amountUsd).toMatchObject({
      operator: 'AND',
      conditions: [
        { type: 'greaterThan', filter: 10 },
        { type: 'lessThan', filter: 20 },
      ],
    });
  });

  it.each(['$1,20', '10%', '2026-03-10', '3k', '1e6', '9007199254740999'])(
    'refuses ambiguous or unsafe literal %s before inference',
    async (literal) => {
      const model = engine({});
      const spy = vi.spyOn(model, 'decide');
      expect((await run('Sales over ' + literal, model)).error.code).toBe('MODEL_REFUSAL');
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it('refuses unsupported, empty or low-confidence choices and validates confidence settings', async () => {
    expect(() => createSystemOneProvider({ engine: engine({}), minConfidence: NaN })).toThrow();
    for (const model of [
      engine({ scope: 'unsupported', sort: 'Clear sorting' }),
      engine({}),
      engine({ sort: 'Clear sorting' }, 0.79),
    ]) {
      expect((await run('Sort it', model)).error.code).toBe('MODEL_REFUSAL');
    }
  });

  it('delegates only refusals, attributing the response to the fallback', async () => {
    const result = await run('Sort it', engine({ scope: 'unsupported' }), { fallback: true });
    expect(result.provider.service).toBe('libregrid-mock');
    for (const model of [engine({ sort: 'invented' }), engine({}, 1.5), engine({}, NaN)]) {
      expect((await run('Sort it', model, { fallback: true })).error.code).toBe(
        'INVALID_PROVIDER_OUTPUT',
      );
    }
  });
});

describe('OpenRouter Decisions', () => {
  const signal = new AbortController().signal;
  const state = { command: 'Sort sales', columns: 'sales', supported: [] };
  it('sends only typed choices and the minimized decision state', async () => {
    const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) =>
      Response.json({
        id: 'decision',
        answers: { pick: { type: 'choice', choice: 'a', confidence: 1 } },
      }),
    );
    const model = createOpenRouterJevEngine({ fetch, apiKey: async () => 'test-key' });
    const question = { instructions: 'Which?', criteria: { a: 'A', b: 'B' } };
    expect(await model.decide(state, { pick: question }, signal)).toEqual({
      providerRequestId: 'decision',
      answers: { pick: { type: 'choice', choice: 'a', confidence: 1 } },
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://openrouter.ai/api/v1/decisions');
    expect(init?.signal).toBe(signal);
    expect(JSON.parse(String(init?.body))).toEqual({
      model: 'typesafe/jev-1.16',
      state,
      questions: { pick: { type: 'choice', ...question } },
    });
  });

  it.each([
    [429, 'RATE_LIMITED'],
    [504, 'TIMEOUT'],
    [401, 'PROVIDER_ERROR'],
  ] as const)('maps HTTP %s', async (status, code) => {
    const model = createOpenRouterJevEngine({
      apiKey: 'test',
      fetch: async () => new Response('', { status }),
    });
    await expect(model.decide(state, {}, signal)).rejects.toMatchObject({ code });
  });

  it('fails closed on missing keys, invalid JSON and aborts', async () => {
    const model = createOpenRouterJevEngine({
      apiKey: 'test',
      fetch: async () => new Response('invalid'),
    });
    await expect(model.decide(state, {}, signal)).rejects.toMatchObject({
      code: 'INVALID_PROVIDER_OUTPUT',
    });
    const aborted = createOpenRouterJevEngine({
      apiKey: 'test',
      fetch: async () => {
        throw new Error();
      },
    });
    await expect(aborted.decide(state, {}, AbortSignal.abort())).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
    await expect(
      createOpenRouterJevEngine({ apiKey: '' }).decide(state, {}, signal),
    ).rejects.toBeInstanceOf(ModelProviderError);
  });
});

describe('multi-word equality values', () => {
  it.each([false, true])(
    'matches the same rows with and without quotes (advanced=%s)',
    async (advanced) => {
      const decisions = engine(
        advanced
          ? { value0: 'Filter region equals Asia Pacific' }
          : { set0: 'Filter region to Asia Pacific' },
      );
      const decide = vi.spyOn(decisions, 'decide');
      const handler = createGridCommandHandler({
        provider: createSystemOneProvider({ engine: decisions }),
      });
      for (const command of ['Region is Asia Pacific', 'Region is "Asia Pacific"']) {
        const host = document.createElement('div');
        document.body.append(host);
        const api = createGrid(host, {
          enableAdvancedFilter: advanced,
          columnDefs: [
            {
              field: 'region',
              cellDataType: 'text',
              filter: 'agSetColumnFilter',
              filterParams: { values: ['Asia Pacific', 'Europe'] },
            },
            { field: 'product', cellDataType: 'text', filter: 'agTextColumnFilter' },
          ],
          rowData: [
            { region: 'Asia Pacific', product: 'Analytics Pro' },
            { region: 'Europe', product: 'Asia Pacific' },
          ],
        });
        try {
          const assistant = createGridAssistant({
            api,
            schema: { columns: { region: { includeSetValues: true } } },
            transport: {
              async send(payload) {
                return (
                  await handler(
                    new Request('http://test/v1/grid-command', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    }),
                  )
                ).json();
              },
            },
          });
          const proposal = await assistant.run(command);
          expect(proposal.request.command).toBe(command);
          proposal.apply();
          await vi.waitFor(() => expect(api.getDisplayedRowCount()).toBe(1));
          expect(api.getDisplayedRowAtIndex(0)?.data?.product).toBe('Analytics Pro');
        } finally {
          api.destroy();
          host.remove();
        }
      }
      expect(decide.mock.calls[0]?.slice(0, 2)).toEqual(decide.mock.calls[1]?.slice(0, 2));
    },
  );

  it('uses the live set key, keeps later predicates and refuses unknown keys', async () => {
    for (const region of ['north america', '"North America"']) {
      const result = await run(
        'Region is ' + region + ' and sales over $5,000',
        engine({
          set0: 'Filter region to North America',
          value1: 'Filter amountUsd greaterThan 5000',
        }),
      );
      expect(result.output.gridState.filter.filterModel).toMatchObject({
        region: { filterType: 'set', values: ['North America'] },
        amountUsd: { type: 'greaterThan', filter: 5000 },
      });
    }
    expect(
      (await run('Region is Atlantis', engine({ set0: 'Filter region to Europe' }))).error.code,
    ).toBe('MODEL_REFUSAL');
  });
});

describe('inventory grid through the real assistant and gateway', () => {
  async function preview(command: string, picks: Picks, advanced = false) {
    const grid = inventoryGrid(advanced);
    const handler = createGridCommandHandler({
      provider: createSystemOneProvider({ engine: engine(picks) }),
    });
    const assistant = createGridAssistant({
      api: grid.api,
      schema: { columns: { depot: { includeSetValues: true } } },
      transport: {
        async send(payload) {
          return (
            await handler(
              new Request('http://test/v1/grid-command', {
                method: 'POST',
                body: JSON.stringify(payload),
              }),
            )
          ).json();
        },
      },
    });
    try {
      return { ...grid, proposal: await assistant.run(command) };
    } catch (error) {
      grid.destroy();
      throw error;
    }
  }

  it('round trips text with embedded numbers, numeric ranges, and ISO dates', async () => {
    const { api, proposal, destroy } = await preview(
      'Stock code starts with "AB-" and units between 10 and 30 and arrival after May 31, 2026',
      {
        value0: 'Filter sku startsWith AB-',
        value1: 'Filter units inRange 10 and 30',
        value2: 'Filter arrival greaterThan 2026-05-31',
      },
    );
    try {
      expect(api.getDisplayedRowCount()).toBe(3);
      expect(proposal.response.output.gridState.filter).toMatchObject({
        filterModel: { arrival: { dateFrom: '2026-05-31T00:00:00', dateTo: null } },
      });
      proposal.apply();
      await vi.waitFor(() => expect(api.getDisplayedRowCount()).toBe(1));
      expect(api.getDisplayedRowAtIndex(0)?.data?.sku).toBe('AB-224');
    } finally {
      destroy();
    }
  });

  it('round trips nested advanced filters with explicit boolean grouping', async () => {
    const { api, proposal, destroy } = await preview(
      '(units below 5 or price above 6) and arrival after 2026-06-25',
      {
        value0: 'Filter units lessThan 5',
        value1: 'Filter price greaterThan 6',
        value2: 'Filter arrival greaterThan 2026-06-25',
      },
      true,
    );
    try {
      expect(proposal.response.output.explanation).toContain(
        '(units < 5 OR price > 6) AND arrival > "2026-06-25"',
      );
      proposal.apply();
      await vi.waitFor(() => expect(api.getDisplayedRowCount()).toBe(1));
      expect(api.getDisplayedRowAtIndex(0)?.data?.sku).toBe('CF-103');
      expect(api.getState().filter?.advancedFilterModel).toMatchObject({
        type: 'AND',
        conditions: [
          { type: 'OR', conditions: [{ colId: 'units' }, { colId: 'price' }] },
          { filterType: 'dateString', colId: 'arrival', filter: '2026-06-25' },
        ],
      });
    } finally {
      destroy();
    }
  });

  it('refuses missing actions, dropped values, and unrepresentable OR conditions', async () => {
    const cases: [string, Picks, boolean?][] = [
      ['Hide stock code and sort by price', { sort: 'Sort price ascending' }],
      [
        'Hide stock code and filter price over 10',
        { visibility: 'Hide column sku', value0: 'unsupported' },
      ],
      [
        'Units over 5 or price under 7',
        { value0: 'Filter units greaterThan 5', value1: 'Filter price lessThan 7' },
      ],
      [
        'Units over 5 or price under 7 and price over 3',
        {
          value0: 'Filter units greaterThan 5',
          value1: 'Filter price lessThan 7',
          value2: 'Filter price greaterThan 3',
        },
        true,
      ],
      [
        '(Units over 5 or price under 7',
        { value0: 'Filter units greaterThan 5', value1: 'Filter price lessThan 7' },
        true,
      ],
    ];
    for (const args of cases)
      await expect(preview(...args)).rejects.toMatchObject({ details: { code: 'MODEL_REFUSAL' } });
  });

  it('resolves local dates only with explicit zone and rejects bad calendar values', () => {
    expect(() => calendar('invalid/zone')).toThrow();
    expect(() => scan('yesterday')).toThrow();
    expect(scan('yesterday and tomorrow', '2024-03-01').operands.map((x) => x.value)).toEqual([
      '2024-02-29',
      '2024-03-02',
    ]);
    expect(scan('between 2026-01-01 and 2026-03-01').operands[0]).toMatchObject({
      value: '2026-01-01',
      to: '2026-03-01',
    });
    expect(scan('name contains Blue').operands[0]?.value).toBe('Blue');
    expect(scan('sku equals "X-22B"').operands[0]?.value).toBe('X-22B');
    for (const bad of [
      '2026-02-29',
      'March 2026',
      'between 70 and 20',
      '"unfinished',
      '2026-04-20T03:00:00',
      '3/4/26',
    ]) {
      expect(() => scan(bad)).toThrow();
    }
  });
});
