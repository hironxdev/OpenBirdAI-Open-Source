import { AIProviderError } from './errors.js';

export interface RetryOptions {
  /** Maximum number of attempts including the initial call. Defaults to 3. */
  maxAttempts?: number;
  /** Base delay in milliseconds for exponential backoff. Defaults to 300. */
  baseDelayMs?: number;
  /** Maximum backoff cap in milliseconds. Defaults to 10_000. */
  maxDelayMs?: number;
  /** Optional predicate to override retryability. */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  /** Optional abort signal to cancel pending backoff sleeps. */
  signal?: AbortSignal;
}

export function computeRetryDelayMs(attempt: number, baseDelayMs: number, maxDelayMs: number, retryAfterMs?: number): number {
  if (typeof retryAfterMs === 'number' && retryAfterMs > 0) {
    return Math.min(retryAfterMs, maxDelayMs);
  }
  const exponential = baseDelayMs * Math.pow(2, Math.max(0, attempt - 1));
  const jitter = Math.random() * Math.min(250, exponential * 0.25);
  return Math.min(maxDelayMs, Math.round(exponential + jitter));
}

function defaultShouldRetry(error: unknown): boolean {
  if (error instanceof AIProviderError) {
    return error.retryable;
  }
  return false;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error('Aborted'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error('Aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function withRetry<T>(fn: (attempt: number) => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 300);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 10_000);
  const shouldRetry = options.shouldRetry ?? defaultShouldRetry;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (options.signal?.aborted) {
      throw options.signal.reason ?? new Error('Aborted');
    }
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || !shouldRetry(error, attempt)) {
        throw error;
      }
      const retryAfterMs = error instanceof AIProviderError ? error.details?.retryAfterMs : undefined;
      const delayMs = computeRetryDelayMs(attempt, baseDelayMs, maxDelayMs, retryAfterMs);
      await sleep(delayMs, options.signal);
    }
  }
  throw lastError;
}
