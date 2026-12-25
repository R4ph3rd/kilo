// Image provider adapter (K-PLT-140). An adapter only turns a prompt into image bytes: retries,
// limits, storage and events are the service's job. An adapter never logs and never puts the key,
// the prompt or a response body into an error.

export interface GenerateImageInput {
  prompt: string;
  model: string;
  apiKey: string;
  signal?: AbortSignal;
}

export interface GeneratedBytes {
  bytes: Uint8Array;
  mimeType: string;
}

export interface ImageProvider {
  readonly id: string;
  generate(input: GenerateImageInput): Promise<GeneratedBytes>;
  /** Checks the key and the model without generating (and paying for) an image. */
  testKey(input: Omit<GenerateImageInput, 'prompt'>): Promise<void>;
}

export type ProviderErrorCode =
  'auth' | 'model' | 'rate_limited' | 'provider_error' | 'rejected' | 'invalid_image';

export class ProviderError extends Error {
  /** True for 429, 5xx and network failures. Other 4xx are never retried. */
  readonly retryable: boolean;
  readonly retryAfterMs: number | undefined;

  constructor(
    readonly code: ProviderErrorCode,
    readonly status?: number,
    retryAfterMs?: number,
  ) {
    super(`image provider: ${code}${status === undefined ? '' : ` (HTTP ${status})`}`);
    this.name = 'ProviderError';
    this.retryable = code === 'rate_limited' || code === 'provider_error';
    this.retryAfterMs = retryAfterMs;
  }
}
