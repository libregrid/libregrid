import { describe, expect, it } from 'vitest';
import { jevFallbackOptions, parseGatewayTimeoutMs, serverChatProvider } from './serverConfig';

describe('gateway server configuration', () => {
  it.each([
    ['https://openrouter.ai/api/v1/', 'nvidia/nemotron-3.5-super-vl:free', true],
    ['https://openrouter.ai/api/v1', 'another-model', false],
    ['https://example.com', 'nvidia/nemotron-3.5-super-vl:free', false],
  ] as const)('scopes free Nemotron behavior to %s and %s', async (baseUrl, model, tuned) => {
    let body;
    const provider = serverChatProvider({
      apiKey: 'test', model, baseUrl, requireParameters: true,
      fetch: async (_url, init) => {
        body = JSON.parse(String(init?.body));
        return Response.json({ choices: [{ message: { content: '{}' } }] });
      },
    });
    const prompt = { system: 'System', user: 'User' };
    await provider.complete({ prompt, outputSchema: {}, signal: new AbortController().signal });
    expect(body).toMatchObject({ model, provider: { require_parameters: true } });
    if (tuned) {
      expect(body).toMatchObject({ reasoning: { enabled: false }, temperature: 0,
        messages: [{ role: 'system', content: expect.stringContaining('one simple number filter') },
          { role: 'user', content: 'User' }] });
    } else {
      expect(body).not.toHaveProperty('reasoning');
      expect(body).not.toHaveProperty('temperature');
      expect(body).toMatchObject({ messages: [{ content: 'System' }, { content: 'User' }] });
    }
    expect(prompt.system).toBe('System');
  });

  it('enables OpenRouter fallback only with a specified chat model and reserves time for it', () => {
    expect(jevFallbackOptions('test', undefined, 30000)).toEqual({});
    expect(jevFallbackOptions('test', ' ', 30000)).toEqual({});
    expect(jevFallbackOptions('test', 'chat-model', 30000)).toMatchObject({
      fallback: { model: 'chat-model', service: 'openai-chat-completions' }, decisionTimeoutMs: 8000,
    });
    expect(jevFallbackOptions('test', 'chat-model', 3000).decisionTimeoutMs).toBe(1000);
  });

  it('keeps the existing 30-second default and accepts an explicit integer', () => {
    expect(parseGatewayTimeoutMs(undefined)).toBe(30_000);
    expect(parseGatewayTimeoutMs('50000')).toBe(50_000);
  });

  it.each(['', '0', '-1', '1.5', 'not-a-number'])(
    'rejects invalid GATEWAY_TIMEOUT_MS value %j',
    (value) => {
      expect(() => parseGatewayTimeoutMs(value)).toThrow(
        'GATEWAY_TIMEOUT_MS must be a positive integer',
      );
    },
  );
});
