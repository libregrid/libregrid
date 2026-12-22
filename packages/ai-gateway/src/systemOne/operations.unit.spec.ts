import { describe, expect, it, vi } from 'vitest';
import { createMockProvider } from '../mockProvider';
import { ModelProviderError } from '../provider';
import { conformanceRequest } from '../conformance';
import { createGridCommandHandler } from '../gateway';
import { createSystemOneProvider, type DecisionEngine } from './engine';
import { createOpenRouterJevEngine } from './openRouter';

function post(signal?: AbortSignal) {
  return new Request('http://local/v1/grid-command', {
    method: 'POST',
    body: JSON.stringify(conformanceRequest()),
    ...(signal ? { signal } : {}),
  });
}

const choice = { type: 'choice', choice: 'supported', confidence: 1 };
const answers = { scope: choice, visibility: { ...choice, choice: 'c2', confidence: 0.9 } };
const decisions: DecisionEngine = {
  service: 'test',
  model: 'test',
  async decide() {
    return { answers, providerRequestId: null, costUsd: 0.001 };
  },
};

describe('Decision limits and observability', () => {
  it('limits concurrent work and frees the slot on completion', async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const decide = vi.fn<DecisionEngine['decide']>(async (...args) => {
      await pending;
      return decisions.decide(...args);
    });
    const handler = createGridCommandHandler({
      provider: createSystemOneProvider({ engine: { ...decisions, decide }, maxConcurrent: 1 }),
    });
    const first = handler(post());
    await vi.waitFor(() => expect(decide).toHaveBeenCalledOnce());
    const busy = await handler(post());
    expect(busy.status).toBe(429);
    expect(await busy.json()).toMatchObject({ error: { code: 'RATE_LIMITED', retryable: true } });
    release();
    expect((await first).ok).toBe(true);
    expect((await handler(post())).ok).toBe(true);
    expect(decide).toHaveBeenCalledTimes(2);
  });

  it('emits only numeric metrics and outcomes even on low confidence', async () => {
    const events: unknown[] = [];
    for (const threshold of [0.9, 0.95]) {
      const provider = createSystemOneProvider({
        engine: decisions,
        minConfidence: threshold,
        onDecision: (metrics) => {
          events.push(metrics);
          throw new Error('telemetry unavailable');
        },
      });
      const response = await createGridCommandHandler({ provider })(post());
      expect(response.status).toBe(threshold === 0.9 ? 200 : 422);
    }
    expect(events).toEqual(
      ['compiled', 'refused'].map((outcome) => ({
        outcome,
        questions: 2,
        minConfidence: 0.9,
        costUsd: 0.001,
      })),
    );
  });

  it('rejects invalid concurrency settings and malformed, surplus and absent choices', async () => {
    expect(() => createSystemOneProvider({ engine: decisions, maxConcurrent: 0 })).toThrow();
    for (const invalid of [
      null,
      {},
      { ...answers, extra: choice },
      { ...answers, visibility: { choice: 'c2' } },
    ]) {
      const engine = {
        ...decisions,
        decide: async () => ({ answers: invalid, providerRequestId: null }),
      };
      const handler = createGridCommandHandler({ provider: createSystemOneProvider({ engine }) });
      expect((await (await handler(post())).json()).error.code).toBe('INVALID_PROVIDER_OUTPUT');
    }
  });

  it('cancels upstream calls, prevents fallback and handles a subsequent request', async () => {
    const abort = new AbortController();
    const decide = vi.fn<DecisionEngine['decide']>(decisions.decide);
    decide.mockImplementationOnce(
      (_state, _questions, signal) =>
        new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
    );
    const fallback = { service: 'test', model: 'chat', complete: vi.fn() };
    const provider = createSystemOneProvider({
      engine: { ...decisions, decide },
      maxConcurrent: 1,
      fallback,
    });
    const handler = createGridCommandHandler({ provider });
    const pending = handler(post(abort.signal));
    await vi.waitFor(() => expect(decide).toHaveBeenCalledOnce());
    abort.abort();
    expect((await pending).status).toBe(504);
    expect(fallback.complete).not.toHaveBeenCalled();
    expect((await handler(post())).status).toBe(200);
  });

  it('bounds upstream bytes, handles in-body errors and never echoes provider details', async () => {
    for (const [body, code] of [
      [{ answers: { ...answers, scope: { ...choice, type: 'score' } } }, 'INVALID_PROVIDER_OUTPUT'],
      [{ error: { code: 429, message: 'private' } }, 'RATE_LIMITED'],
      [{ answers, extra: 'x'.repeat(262144) }, 'INVALID_PROVIDER_OUTPUT'],
    ] as const) {
      const engine = createOpenRouterJevEngine({
        apiKey: 'private',
        fetch: async () => Response.json(body),
      });
      const response = await createGridCommandHandler({
        provider: createSystemOneProvider({ engine }),
      })(post());
      const payload = await response.json();
      expect(payload.error.code).toBe(code);
      expect(JSON.stringify(payload)).not.toContain('private');
    }
  });
});

describe('Jev followed by a configured LLM', () => {
  function setup(decide: DecisionEngine['decide'], timeout = 8000) {
    const mock = createMockProvider({ model: 'chat' });
    const complete = vi.fn(mock.complete);
    const onDecision = vi.fn();
    const handler = createGridCommandHandler({
      provider: createSystemOneProvider({
        engine: { ...decisions, decide },
        fallback: { ...mock, complete },
        onDecision,
        decisionTimeoutMs: timeout,
      }),
    });
    return { handler, complete, onDecision };
  }

  it('never contacts chat for confident decisions or permanent failures', async () => {
    const success = setup(decisions.decide);
    expect((await success.handler(post())).ok).toBe(true);
    expect(success.complete).not.toHaveBeenCalled();
    for (const error of [
      new ModelProviderError('PROVIDER_ERROR', 'Unauthorized', false, 401),
      new ModelProviderError('INVALID_PROVIDER_OUTPUT', 'Malformed', true),
    ]) {
      const { handler, complete } = setup(async () => {
        throw error;
      });
      expect((await handler(post())).status).toBe(502);
      expect(complete).not.toHaveBeenCalled();
    }
    expect(() => setup(decisions.decide, 0)).toThrow(/decisionTimeoutMs/);
  });

  it.each(['MODEL_REFUSAL', 'RATE_LIMITED', 'TIMEOUT', 'PROVIDER_ERROR'] as const)(
    'delegates %s once with the original context and records the responding model',
    async (code) => {
      const { handler, complete, onDecision } = setup(async () => {
        if (code === 'MODEL_REFUSAL')
          return {
            answers: { ...answers, scope: { ...choice, confidence: 0.79 } },
            providerRequestId: null,
          };
        throw new ModelProviderError(code, 'transient', true);
      });
      const result = await (await handler(post())).json();
      expect(result.provider).toMatchObject({ model: 'chat', service: 'libregrid-mock' });
      expect(complete).toHaveBeenCalledOnce();
      expect(complete.mock.calls[0]![0].gridCommand).toEqual(conformanceRequest());
      expect(onDecision).toHaveBeenCalledWith(
        expect.objectContaining({ outcome: 'fallback', fallbackReason: code }),
      );
    },
  );

  it('bounds a stalled Jev attempt independently of the fallback signal', async () => {
    let primary: AbortSignal | undefined;
    const { handler, complete } = setup(async (_state, _questions, signal) => {
      primary = signal;
      return new Promise(() => {});
    }, 10);
    const result = await (await handler(post())).json();
    expect(result.provider.model).toBe('chat');
    expect(primary?.aborted).toBe(true);
    expect(complete.mock.calls[0]![0].signal.aborted).toBe(false);
  });

  it('validates fallback output and never retries a failed fallback', async () => {
    const { handler, complete } = setup(async () => {
      throw new ModelProviderError('MODEL_REFUSAL', 'Not supported', false);
    });
    complete
      .mockResolvedValueOnce({ providerRequestId: null, output: {} })
      .mockRejectedValueOnce(new ModelProviderError('TIMEOUT', 'Timed out', true));
    expect((await (await handler(post())).json()).error.code).toBe('INVALID_PROVIDER_OUTPUT');
    expect((await (await handler(post())).json()).error.code).toBe('TIMEOUT');
    expect(complete).toHaveBeenCalledTimes(2);
  });
});
