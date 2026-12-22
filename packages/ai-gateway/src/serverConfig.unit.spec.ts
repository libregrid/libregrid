import { describe, expect, it } from 'vitest';
import { jevFallbackOptions, parseGatewayTimeoutMs } from './serverConfig';

describe('gateway server configuration', () => {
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
