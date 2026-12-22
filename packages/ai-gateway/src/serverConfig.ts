import type { GridModelProvider } from './provider';
import { createOpenAiChatCompletionsProvider, type OpenAiChatCompletionsProviderOptions } from './openAiChatCompletionsProvider';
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

// Keep the hosted chat path and the optional Jev fallback consistent. Other
// OpenAI-compatible servers may reject OpenRouter's reasoning parameter.
export function serverChatProvider(options: OpenAiChatCompletionsProviderOptions): GridModelProvider {
  const freeNemotron = options.baseUrl?.replace(/\/+$/, '') === 'https://openrouter.ai/api/v1'
    && options.model === 'nvidia/nemotron-3.5-super-vl:free';
  if (!freeNemotron) return createOpenAiChatCompletionsProvider(options);

  const chat = createOpenAiChatCompletionsProvider({ ...options, temperature: 0, reasoningEnabled: false });
  // In non-reasoning mode, a single "over" comparison can otherwise acquire
  // a second, negative bound. Give the model the shape of a simple filter.
  const guidance = [
    'For a single numeric comparison use exactly one simple number filter, never an OR or an extra negative bound.',
    'Example: "over 100" means {"filterType":"number","type":"greaterThan","filter":100,"filterTo":null}.',
    'For a set filter choose the matching set column by its allowed values.',
    'Do not put a set value into an unrelated text field. Use null for every unchanged column and feature.',
  ].join(' ');
  return {
    ...chat,
    complete(request) {
      const prompt = { ...request.prompt, system: request.prompt.system + ' ' + guidance };
      return chat.complete({ ...request, prompt });
    },
  };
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
    fallback: serverChatProvider({
      apiKey,
      model: model.trim(),
      baseUrl: 'https://openrouter.ai/api/v1',
      requireParameters: true,
      ...(model.trim().startsWith('nvidia/nemotron') ? { temperature: 0, reasoningEnabled: false } : {}),
    }),
  };
}
