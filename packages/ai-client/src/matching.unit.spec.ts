import { describe, expect, it, vi } from 'vitest';
import type { GridApi } from 'ag-grid-community';
import { AI_PROTOCOL, type GridCommandRequest, type JsonObject } from '@libregrid/ai-protocol';
import { createGridAssistant } from './assistant';
import { interpretGridCommand, type GridVocabulary } from './matching';

function set(keys: string[]) {
  return { properties: { filterType: { enum: ['set'] }, values: { items: { enum: keys } } } };
}
function schema(regions = ['North America', 'Europe', 'Asia Pacific']) {
  const models = {
    region: set(regions),
    category: set(['Software License', 'Hardware']),
    invoiceId: set(['Asia Pacific', 'SO-1005']),
    contact: set(['Taylor', 'Avery']),
    product: { properties: { filterType: { enum: ['text'] } } },
    amountUsd: { anyOf: [{ properties: { filterType: { enum: ['number'] } } }] },
    salesRep: { properties: { filterType: { enum: ['text'] } } },
  };
  return {
    $defs: { allColumnIds: { enum: Object.keys(models) } },
    properties: { filter: { properties: { filterModel: { properties: models } } } },
  };
}
const vocabulary: GridVocabulary = {
  matching: {},
  columns: {
    region: {
      aliases: ['market'],
      valueAliases: { 'Asia Pacific': ['APAC', 'Asian'], 'Not listed': ['Hidden'] },
    },
    amountUsd: { aliases: ['sales', 'order total'] },
    contact: { exact: true },
  },
};
const interpret = (command: string, regions?: string[]) =>
  interpretGridCommand(command, schema(regions), vocabulary);

describe('local command matching', () => {
  it.each([
    'asia',
    'pacific',
    '  AsIA   Pacific',
    '"Asia Pacific"',
    '“Asia Pacific”',
    "'asia'",
    'Asia-Pacific',
    'Ａｓｉａ',
    'Asia—Pacific',
    'APAC',
    'Asian',
    'Aisa Pacific',
    'Aisa',
    'Asia Pacfic',
  ])('resolves %s to the live key', (input) => {
    expect(interpret('Regoin is ' + input).command).toBe('region is "Asia Pacific"');
  });

  it('handles vocabulary, longer column names and standalone values', () => {
    expect(interpret('market = APAC').command).toBe('region is "Asia Pacific"');
    expect(interpret('Hide the sales rep column').command).toBe('Hide the salesRep column');
    expect(interpret('show me asian sales over 5k biggest first')).toEqual({
      command: 'show me region is "Asia Pacific" and amountUsd over 5000 biggest first',
      filters: [
        { column: 'region', type: 'equals', value: 'Asia Pacific' },
        { column: 'amountUsd', type: 'greaterThan', value: 5000 },
      ],
    });
    expect(interpret('category is software licenses').command).toBe(
      'category is "Software License"',
    );
    expect(interpret('order total at least $5,120.50').filters).toEqual([
      { column: 'amountUsd', type: 'greaterThanOrEqual', value: 5120.5 },
    ]);
  });

  it('prefers a complete value and offers all tied matches without guessing', () => {
    expect(interpret('region is America', ['North America', 'America']).command).toBe(
      'region is "America"',
    );
    const regions = ['North America', 'South America'];
    for (const command of ['region is america and sales over 5k', 'show America']) {
      const result = interpret(command, regions);
      expect(result.clarification?.reason).toBe('ambiguous');
      expect(result.clarification?.choices.map((choice) => choice.label)).toEqual([
        'region = North America',
        'region = South America',
      ]);
      const resolved = interpret(result.clarification!.choices[1]!.command, regions);
      expect(resolved.clarification).toBeUndefined();
      expect(resolved.command).toContain('region is "South America"');
    }
    expect(interpret('region is Coast', ['Coats', 'Toast']).clarification?.reason).toBe(
      'ambiguous',
    );
  });

  it('keeps free text, names, IDs, codes, dates and ambiguous numbers literal', () => {
    for (const command of [
      'product contains "Asian sales over 5k"',
      'product is Asia Pacific',
      'product contains Asian',
      'invoiceId is so-1005',
      'invoiceId is Asia',
      'contact is Taylr',
      'closedDate after 2026-08-31',
      'amountUsd over 5.1k',
      'amountUsd over 5kW',
      'amountUsd over 5,1k',
      'sku-5k',
      'order is SO-5k',
    ]) {
      expect(interpret(command).command).toBe(command);
    }
    expect(interpret('show Taylr').filters).toEqual([]);
    expect(interpret('invoiceId is so-1005').filters[0]?.value).toBe('so-1005');
  });

  it('respects matching controls, live values and excluded fields', () => {
    const command = 'Region is Asia';
    expect(interpretGridCommand(command, schema(), {}).command).toBe(command);
    expect(
      interpretGridCommand(command, schema(), { matching: { allowPartialMatches: false } })
        .clarification?.reason,
    ).toBe('unknown');
    expect(
      interpretGridCommand('region is asia Pacific', schema(), {
        matching: { caseSensitive: true },
      }).clarification?.reason,
    ).toBe('unknown');
    expect(
      interpretGridCommand('region is Aisa Pacific', schema(), { matching: { fuzzy: false } })
        .clarification?.reason,
    ).toBe('unknown');
    expect(interpretGridCommand('region is APAC', {}, vocabulary).filters).toEqual([]);
    expect(interpret('region is Hidden').clarification?.reason).toBe('unknown');
    expect(interpret('region is Australia').clarification?.reason).toBe('unknown');
    expect(
      interpret('region is APAC', ['Europe']).clarification?.choices.map((item) => item.label),
    ).toEqual(['region = Europe']);
  });
});

function client(filterModel: JsonObject) {
  const gridSchema = schema(['North America', 'South America', 'Asia Pacific']);
  const api = {
    getState: () => ({}),
    getDisplayedRowCount: () => 1,
    getStructuredSchema: () => ({
      type: 'object',
      additionalProperties: false,
      required: ['filter'],
      ...gridSchema,
    }),
    setState: vi.fn(),
  } as unknown as GridApi;
  const send = vi.fn(async (request: GridCommandRequest) => ({
    protocol: AI_PROTOCOL,
    requestId: request.requestId,
    revision: request.revision,
    status: 'ok',
    output: {
      gridState: { filter: { filterModel } },
      propertiesToIgnore: [],
      explanation: 'Test proposal',
    },
    provider: { service: 'mock', model: 'test', providerRequestId: null, latencyMs: 1 },
  }));
  return { api, send, assistant: createGridAssistant({ api, ...vocabulary, transport: { send } }) };
}

describe('provider boundaries', () => {
  it('does not send, apply or leak the alias dictionary when clarifying', async () => {
    const { api, send, assistant } = client({});
    await expect(assistant.execute('market is America')).rejects.toMatchObject({
      code: 'CLARIFICATION_REQUIRED',
      details: { reason: 'ambiguous' },
    });
    await expect(assistant.run('region is Australia')).rejects.toMatchObject({
      code: 'CLARIFICATION_REQUIRED',
      details: { reason: 'unknown' },
    });
    expect(send).not.toHaveBeenCalled();
    expect(api.setState).not.toHaveBeenCalled();
    const request = assistant.prepare('market is APAC');
    expect(request.command).toBe('region is "Asia Pacific"');
    expect(JSON.stringify(request)).not.toContain('APAC');
  });

  it('rejects schema-valid changes that silently broaden or substitute resolved operands', async () => {
    const gt = { filterType: 'number', type: 'greaterThan', filter: 5000 };
    const gte = { ...gt, type: 'greaterThanOrEqual' };
    for (const amountUsd of [
      gte,
      { filterType: 'number', operator: 'OR', conditions: [gt, gte] },
    ]) {
      const { api, assistant } = client({ amountUsd });
      await expect(assistant.execute('sales over 5k')).rejects.toThrow(/differs from the command/);
      expect(api.setState).not.toHaveBeenCalled();
    }
    await expect(
      client({ region: { filterType: 'set', values: ['North America'] } }).assistant.run(
        'Region is Asia',
      ),
    ).rejects.toThrow(/differs from the command/);
    await expect(
      client({ invoiceId: { filterType: 'set', values: ['SO-1005'] } }).assistant.run(
        'invoiceId is so-1005',
      ),
    ).rejects.toThrow(/differs from the command/);
    await expect(client({ amountUsd: gt }).assistant.run('sales over 5k')).resolves.toHaveProperty(
      'changes',
    );
  });
});
