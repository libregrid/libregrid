import { createOpenAiChatCompletionsProvider, type GridModelProvider } from '@libregrid/ai-gateway';

export const chatModel = 'nvidia/nemotron-3.5-super-vl:free';

export function demoChat(apiKey: string, transport: typeof fetch = fetch): GridModelProvider {
  const nemotron = createOpenAiChatCompletionsProvider({
    apiKey,
    model: chatModel,
    fetch: transport,
    requireParameters: true,
    reasoningEnabled: false,
    temperature: 0,
    baseUrl: 'https://openrouter.ai/api/v1',
  });

  // The advanced schema uses a recursive reference. Give the demo model a
  // concrete example of how a leaf fits inside the full response envelope.
  const advancedExample = `Advanced Filter is enabled. The filter feature supports gridState.filter.advancedFilterModel. Match the column IDs in context.facts.columns case-insensitively. Example for "Product is Atlas Router": {"gridState":{"aggregation":null,"filter":{"filterModel":null,"advancedFilterModel":{"filterType":"text","colId":"product","type":"equals","filter":"Atlas Router"}},"sort":null,"pivot":null,"columnVisibility":null,"columnSizing":null,"rowGroup":null},"propertiesToIgnore":["aggregation","sort","pivot","columnVisibility","columnSizing","rowGroup"],"explanation":"Show Atlas Router products."} Use dateString and YYYY-MM-DD for dates. Combine conditions using filterType join, type AND or OR, and an array of conditions.`;
  return {
    ...nemotron,
    complete(request) {
      const definitions = request.outputSchema.$defs;
      if (
        !definitions ||
        typeof definitions !== 'object' ||
        !('advancedFilterModel' in definitions)
      ) {
        const empty = Object.fromEntries(
          Object.keys(request.gridCommand?.context.facts?.columns ?? {}).map((id) => [id, null]),
        );
        const example = {
          gridState: {
            aggregation: null,
            filter: {
              filterModel: {
                ...empty,
                amountUsd: { filterType: 'number', type: 'lessThan', filter: 2300, filterTo: null },
                category: { filterType: 'set', values: ['Hardware'] },
              },
              advancedFilterModel: null,
            },
            sort: { sortModel: [{ colId: 'amountUsd', sort: 'asc', type: 'default' }] },
            pivot: null,
            columnVisibility: null,
            columnSizing: null,
            rowGroup: null,
          },
          propertiesToIgnore: [
            'aggregation',
            'pivot',
            'columnVisibility',
            'columnSizing',
            'rowGroup',
          ],
          explanation: 'Show hardware under $2,300, lowest sales first.',
        };
        const guidance = [
          'Use one simple filter per single comparison. Over and under are strict.',
          'Use null for each unchanged gridState feature. Every feature in propertiesToIgnore must be null.',
          'Example for "Hardware sales under 2300, lowest first" on a fresh grid:',
          JSON.stringify(example),
        ].join(' ');
        return nemotron.complete({
          ...request,
          prompt: { ...request.prompt, system: request.prompt.system + ' ' + guidance },
        });
      }
      const { prompt } = request;
      return nemotron.complete({
        ...request,
        prompt: { ...prompt, system: prompt.system + ' ' + advancedExample },
      });
    },
  };
}
