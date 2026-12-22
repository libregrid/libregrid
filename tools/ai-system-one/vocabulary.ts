import type { GridVocabulary } from '@libregrid/ai-client';

export const vocabulary: GridVocabulary = {
  matching: {
    caseSensitive: false,
    fuzzy: true,
    allowPartialMatches: true,
    clarifyAmbiguousMatches: true,
  },
  columns: {
    amountUsd: { aliases: ['sales', 'revenue', 'order total', 'sales amount'] },
    region: {
      aliases: ['territory', 'market', 'sales region'],
      valueAliases: {
        'Asia Pacific': ['APAC', 'Asian'],
        'North America': ['NA', 'N America'],
        Europe: ['European'],
      },
    },
    category: {
      aliases: ['product category'],
      valueAliases: { Hardware: [], 'Software License': ['software licenses'] },
    },
    order: { aliases: ['order id', 'sales order'], exact: true },
    salesRep: { exact: true },
  },
};
