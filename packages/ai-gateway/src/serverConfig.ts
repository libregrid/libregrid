import { createOpenAiChatCompletionsProvider } from './openAiChatCompletionsProvider';
import type { SystemOneOptions } from './systemOne/engine';

const DEFAULT_GATEWAY_TIMEOUT_MS = 30_000;

export function parseGatewayTimeoutMs(value: string | undefined): number {
  if (value === undefined) return DEFAULT_GATEWAY_TIMEOUT_MS;
  const timeoutMs = Number(value);
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error('GATEWAY_TIMEOUT_MS must be a positive integer');
  }
  return timeoutMs;
}

/** Only an explicit fallback model enables sending the full grid prompt to chat. */
export function jevFallbackOptions(
  apiKey: string,
  model: string | undefined,
  timeoutMs: number,
): Pick<SystemOneOptions, 'fallback' | 'decisionTimeoutMs'> {
  if (!model?.trim()) return {};
  return {
    decisionTimeoutMs: Math.min(8000, Math.max(1, Math.floor(timeoutMs / 3))),
    fallback: createOpenAiChatCompletionsProvider({
      apiKey,
      model: model.trim(),
      baseUrl: 'https://openrouter.ai/api/v1',
      requireParameters: true,
      ...(model.trim().startsWith('nvidia/nemotron') ? { temperature: 0, reasoningEnabled: false } : {}),
    }),
  };
}
