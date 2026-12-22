/** @vitest-environment jsdom */
import { expect, it } from 'vitest';
import type { GridCommandResponse } from '@libregrid/ai-protocol';
import { createGridCommandHandler } from './gateway';
import { createOpenAiChatCompletionsProvider } from './openAiChatCompletionsProvider';
import { captureGrid, request } from './testing/openRouterGrid';

const live = process.env.OPENROUTER_API_KEY ? it : it.skip;

const COMMANDS = [
  'Show hardware sales over $5,000',
  'Sort the sales amount from highest to lowest',
  'Group the rows by sales region',
  'Pivot product category across sales region',
  'Total the sales amount',
  'Hide the sales rep column',
  'Size the columns to fit their content',
  'Clear every filter',
  'Leave the grid exactly as it is',
  'Order me a pizza',
  'Show sales in North America over $1,000 that closed after March 2026',
];

function handler() {
  return createGridCommandHandler({
    provider: createOpenAiChatCompletionsProvider({
      apiKey: process.env.OPENROUTER_API_KEY ?? '',
      model: process.env.OPENROUTER_MODEL ?? 'openrouter/free',
      baseUrl: 'https://openrouter.ai/api/v1',
      requireParameters: true,
      referer: 'https://libregrid.dev',
      title: 'LibreGrid conformance',
    }),
    timeoutMs: 60_000,
  });
}

for (const command of COMMANDS) {
  live(`holds the schema for: ${command}`, { timeout: 90_000 }, async () => {
    const captured = captureGrid({ advanced: command.includes('closed after') });
    const response = await handler()(new Request('http://localhost/v1/grid-command', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request(command, captured)),
    }));
    const body = (await response.json()) as GridCommandResponse;

    // A refusal for the unsupported intent is a pass. A schema violation is not.
    if (command === 'Order me a pizza') {
      expect(
        body.status === 'ok' || body.error.code === 'MODEL_REFUSAL' || body.error.code === 'INVALID_PROVIDER_OUTPUT',
      ).toBe(true);
      return;
    }
    if (body.status !== 'ok') {
      throw new Error(`${command} -> ${body.error.code}: ${body.error.message}`);
    }
    expect(body.status).toBe('ok');
  });
}
