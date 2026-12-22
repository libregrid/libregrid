import { ModelProviderError } from '../provider';
import type { DecisionEngine } from './engine';
import { record } from './helpers';

export interface OpenRouterJevOptions {
  apiKey: string | (() => string | Promise<string>);
  model?: string;
  fetch?: typeof globalThis.fetch;
}

const maxResponseBytes = 256 * 1024;

function invalid(): never {
  throw new ModelProviderError(
    'INVALID_PROVIDER_OUTPUT',
    'Invalid OpenRouter Decisions response',
    false,
  );
}

async function readResponse(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) invalid();
  let size = 0;
  const decoder = new TextDecoder();
  let json = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > maxResponseBytes) {
      await reader.cancel();
      invalid();
    }
    json += decoder.decode(chunk.value, { stream: true });
  }
  return record(JSON.parse(json + decoder.decode()));
}

function providerFailure(status: number): never {
  const kind =
    status === 429
      ? 'RATE_LIMITED'
      : status === 408 || status === 504
        ? 'TIMEOUT'
        : 'PROVIDER_ERROR';
  throw new ModelProviderError(
    kind,
    'OpenRouter Decisions request failed',
    kind !== 'PROVIDER_ERROR' || status >= 500,
    status,
  );
}

/** OpenRouter Decisions uses typed questions and a shared state, without chat messages. */
export function createOpenRouterJevEngine(options: OpenRouterJevOptions): DecisionEngine {
  const model = options.model ?? 'typesafe/jev-1.16';
  if (!model.trim()) throw new Error('ai-gateway: a Jev model is required');
  return {
    service: 'openrouter-decisions',
    model,
    async decide(state, questions, signal) {
      const apiKey = typeof options.apiKey === 'function' ? await options.apiKey() : options.apiKey;
      if (!apiKey?.trim())
        throw new ModelProviderError('PROVIDER_ERROR', 'OpenRouter key is not configured', false);
      const choices = Object.fromEntries(
        Object.entries(questions).map(([key, value]) => [key, { ...value, type: 'choice' }]),
      );
      try {
        signal.throwIfAborted();
        const response = await (options.fetch ?? globalThis.fetch)(
          'https://openrouter.ai/api/v1/decisions',
          {
            method: 'POST',
            headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
            body: JSON.stringify({ model, state, questions: choices }),
            redirect: 'error',
            signal,
          },
        );
        if (!response.ok) {
          await response.body?.cancel();
          providerFailure(response.status);
        }
        const body = await readResponse(response);
        if (body.error) {
          const code = record(body.error).code;
          providerFailure(typeof code === 'number' ? code : 502);
        }
        const answers = record(body.answers);
        for (const key of Object.keys(questions)) {
          if (record(answers[key]).type !== 'choice') invalid();
        }
        const usage = record(body.usage);
        const cost = usage.cost;
        return {
          answers,
          providerRequestId: typeof body.id === 'string' ? body.id : null,
          ...(typeof cost === 'number' && Number.isFinite(cost) && cost >= 0
            ? { costUsd: cost }
            : {}),
        };
      } catch (error) {
        if (error instanceof ModelProviderError) throw error;
        if (signal.aborted)
          throw new ModelProviderError('TIMEOUT', 'OpenRouter Decisions timed out', true);
        if (error instanceof SyntaxError) invalid();
        // No automatic retry after an uncertain network failure. The first decision may have been billed.
        throw new ModelProviderError('PROVIDER_ERROR', 'OpenRouter Decisions is unavailable', true);
      }
    },
  };
}
