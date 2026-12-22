import type {
  GridCommandRequest,
  GridFeature,
  JsonObject,
  ProviderGridOutput,
} from '@libregrid/ai-protocol';
import {
  completeBeforeAbort,
  ModelProviderError,
  type GridModelProvider,
  type ProviderFailureCode,
} from '../provider';
import { record, refuse } from './helpers';
import { explain } from './explain';
import { calendar } from './literals';
import { buildPlan } from './plan';

export interface DecisionQuestion {
  instructions: string;
  criteria: Record<string, string>;
}

export interface DecisionEngine {
  service: string;
  model: string;
  decide(
    state: { command: string; columns: string; supported: string[] },
    questions: Record<string, DecisionQuestion>,
    signal: AbortSignal,
  ): Promise<{ answers: unknown; providerRequestId: string | null; costUsd?: number }>;
}

export interface DecisionMetrics {
  outcome: 'compiled' | 'refused' | 'error' | 'fallback';
  questions: number;
  fallbackReason?: ProviderFailureCode;
  minConfidence?: number;
  costUsd?: number;
}

export interface SystemOneOptions {
  /** Upper bound on overlapping commands per provider instance, including fallback. */
  maxConcurrent?: number;
  /** Server-side metrics. No prompts, column names, model answers or credentials. */
  onDecision?: (metrics: Readonly<DecisionMetrics>) => void;
  engine: DecisionEngine;
  /** Minimum probability for every answer, including the choice to leave state alone. */
  minConfidence?: number;
  /** Maximum primary wait when a fallback is available. Shares the gateway deadline. */
  decisionTimeoutMs?: number;
  /** One attempt on refusal or a transient upstream failure. */
  fallback?: GridModelProvider;
  /** Required to interpret today, yesterday or tomorrow. Use an IANA time zone. */
  timeZone?: string;
}

function invalid(): never {
  throw new ModelProviderError(
    'INVALID_PROVIDER_OUTPUT',
    'Missing or invalid decision answers',
    false,
  );
}

async function decide(
  request: GridCommandRequest,
  engine: DecisionEngine,
  threshold: number,
  signal: AbortSignal,
  metrics: DecisionMetrics,
  today?: string,
) {
  const { state, questions, actions, finish } = buildPlan(request, today);
  metrics.questions = Object.keys(questions).length;
  const response = await engine.decide(state, questions, signal);
  signal.throwIfAborted();
  if (response.costUsd !== undefined) metrics.costUsd = response.costUsd;
  const answers = record(response.answers);
  if (Object.keys(answers).length !== Object.keys(questions).length) invalid();
  const choices = new Map<string, string>();
  let minimum = 1;
  for (const [key, question] of Object.entries(questions)) {
    const { choice, confidence } = record(answers[key]);
    if (
      typeof choice !== 'string' ||
      !Object.hasOwn(question.criteria, choice) ||
      typeof confidence !== 'number' ||
      !Number.isFinite(confidence) ||
      confidence < 0 ||
      confidence > 1
    )
      invalid();
    choices.set(key, choice);
    minimum = Math.min(minimum, confidence);
  }
  metrics.minConfidence = minimum;
  if (minimum < threshold || choices.get('scope') !== 'supported') refuse();

  const features = Object.keys(record(request.gridSchema.properties)) as GridFeature[];
  const gridState: JsonObject = Object.fromEntries(features.map((key) => [key, null]));
  const descriptions: string[] = [];
  for (const [key, options] of actions) {
    const choice = choices.get(key);
    if (choice === 'unsupported') refuse();
    if (choice === 'skip') continue;
    const action = options.get(choice ?? '') ?? invalid();
    action.apply(gridState);
    descriptions.push(action.label);
  }
  if (!descriptions.length) refuse();
  finish(gridState);
  const output: ProviderGridOutput = {
    gridState,
    propertiesToIgnore: features.filter((key) => gridState[key] === null),
    explanation: explain(gridState, descriptions),
  };
  return { output, providerRequestId: response.providerRequestId };
}

export function createSystemOneProvider({
  engine,
  minConfidence = 0.8,
  fallback,
  decisionTimeoutMs = 8000,
  timeZone,
  maxConcurrent = 8,
  onDecision,
}: SystemOneOptions): GridModelProvider {
  if (!Number.isSafeInteger(maxConcurrent) || maxConcurrent < 1)
    throw new Error('ai-gateway: maxConcurrent must be a positive integer');
  if (
    !Number.isSafeInteger(decisionTimeoutMs) ||
    decisionTimeoutMs < 1 ||
    decisionTimeoutMs > 2147483647
  )
    throw new Error('ai-gateway: decisionTimeoutMs must be a positive timer interval');
  let inFlight = 0;
  const today = timeZone === undefined ? undefined : calendar(timeZone);
  if (!Number.isFinite(minConfidence) || minConfidence < 0 || minConfidence > 1) {
    throw new Error('ai-gateway: minConfidence must be between 0 and 1');
  }
  return {
    service: engine.service,
    model: engine.model,
    async complete(request) {
      if (!request.gridCommand)
        throw new ModelProviderError('PROVIDER_ERROR', 'Missing grid command', false);
      if (inFlight >= maxConcurrent)
        throw new ModelProviderError('RATE_LIMITED', 'Decision concurrency limit reached', true);
      if (request.signal.aborted)
        throw new ModelProviderError('TIMEOUT', 'Decision request cancelled', true);
      const metrics: DecisionMetrics = { outcome: 'error', questions: 0 };
      const signal = fallback
        ? AbortSignal.any([request.signal, AbortSignal.timeout(decisionTimeoutMs)])
        : request.signal;
      inFlight++;
      try {
        const operation = decide(
          request.gridCommand,
          engine,
          minConfidence,
          signal,
          metrics,
          today?.(),
        );
        const result = fallback ? await completeBeforeAbort(operation, signal) : await operation;
        metrics.outcome = 'compiled';
        return result;
      } catch (error) {
        if (error instanceof ModelProviderError && error.code === 'MODEL_REFUSAL')
          metrics.outcome = 'refused';
        if (
          !fallback ||
          request.signal.aborted ||
          !(error instanceof ModelProviderError) ||
          (error.code !== 'MODEL_REFUSAL' &&
            (!error.retryable || error.code === 'INVALID_PROVIDER_OUTPUT'))
        )
          throw error;
        metrics.outcome = 'fallback';
        metrics.fallbackReason = error.code;
        const result = await fallback.complete(request);
        return {
          ...result,
          provider: result.provider ?? { service: fallback.service, model: fallback.model },
        };
      } finally {
        inFlight--;
        try {
          onDecision?.(metrics);
        } catch {
          /* Metrics must never change command behavior. */
        }
      }
    },
  };
}
