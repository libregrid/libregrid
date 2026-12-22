import type { GridCommandRequest, JsonSchema, ProviderGridOutput, ProviderPrompt } from '@libregrid/ai-protocol';

export type ProviderFailureCode =
  | 'MODEL_REFUSAL'
  | 'PROVIDER_ERROR'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'INVALID_PROVIDER_OUTPUT';

export interface ModelProviderRequest {
  /** Validated source for decision providers that build their own questions. */
  gridCommand?: GridCommandRequest;
  prompt: ProviderPrompt;
  outputSchema: JsonSchema;
  signal: AbortSignal;
}

export interface ModelProviderResult {
  /** Actual provider used when a composite provider delegates. */
  provider?: Pick<GridModelProvider, 'service' | 'model'>;
  output: ProviderGridOutput | unknown;
  providerRequestId: string | null;
}

/** The only provider-specific seam in the gateway. */
export interface GridModelProvider {
  readonly service: string;
  readonly model: string;
  complete(request: ModelProviderRequest): Promise<ModelProviderResult>;
}

export class ModelProviderError extends Error {
  constructor(
    readonly code: ProviderFailureCode,
    message: string,
    readonly retryable: boolean,
    readonly status?: number,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'ModelProviderError';
  }
}

export function completeBeforeAbort<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new ModelProviderError('TIMEOUT', 'Provider timed out', true));
  return new Promise<T>((resolve, reject) => {
    const aborted = (): void => reject(new ModelProviderError('TIMEOUT', 'Provider timed out', true));
    signal.addEventListener('abort', aborted, { once: true });
    operation.then(
      (value) => {
        signal.removeEventListener('abort', aborted);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', aborted);
        reject(error);
      },
    );
  });
}
