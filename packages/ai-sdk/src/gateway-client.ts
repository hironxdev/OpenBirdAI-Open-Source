import { withRetry, type RetryOptions } from './retry.js';

export interface GatewayClientOptions {
  apiKey: string;
  /** Gateway base URL (e.g. "https://developer.openbird.site" or a self-hosted gateway). */
  baseUrl: string;
  timeoutMs?: number;
  retry?: RetryOptions;
  fetchFn?: typeof fetch;
}

export class OpenBirdApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly retryable: boolean;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.name = 'OpenBirdApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.retryable = status === 429 || status === 408 || status >= 500;
  }
}

export interface GatewayMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GatewayInteractParams {
  modelAlias: string;
  messages: GatewayMessage[];
  idempotencyKey?: string;
}

export class OpenBirdGatewayClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly retryOptions?: RetryOptions;
  private readonly fetchFn: typeof fetch;

  constructor(options: GatewayClientOptions) {
    if (!options.apiKey?.trim()) {
      throw new Error('OpenBirdGatewayClient requires a non-empty apiKey.');
    }
    if (!options.baseUrl?.trim()) {
      throw new Error('OpenBirdGatewayClient requires a non-empty baseUrl.');
    }
    this.apiKey = options.apiKey.trim();
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.retryOptions = options.retry;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    return withRetry(
      async () => {
        const res = await this.fetchFn(`${this.baseUrl}${path}`, {
          ...init,
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
            ...(init.headers ?? {}),
          },
          signal: init.signal ?? AbortSignal.timeout(this.timeoutMs),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: { code?: string; message?: string; requestId?: string };
        };
        if (!res.ok) {
          throw new OpenBirdApiError(
            res.status,
            data?.error?.code ?? 'API_ERROR',
            data?.error?.message ?? `HTTP ${res.status}`,
            data?.error?.requestId ?? res.headers.get('x-request-id') ?? undefined,
          );
        }
        return data as T;
      },
      {
        maxAttempts: 2,
        ...this.retryOptions,
        shouldRetry: (err) => err instanceof OpenBirdApiError && err.retryable,
      },
    );
  }

  getAccountMe<T = unknown>(): Promise<T> {
    return this.request<T>('/api/gateway/v1/account/me');
  }

  listAiModels<T = unknown>(): Promise<T> {
    return this.request<T>('/api/gateway/v1/ai/models');
  }

  interactAi<T = unknown>(params: GatewayInteractParams): Promise<T> {
    return this.request<T>('/api/gateway/v1/ai/interact', {
      method: 'POST',
      headers: params.idempotencyKey ? { 'Idempotency-Key': params.idempotencyKey } : undefined,
      body: JSON.stringify({ modelAlias: params.modelAlias, messages: params.messages }),
    });
  }

  getSubscription<T = unknown>(): Promise<T> {
    return this.request<T>('/api/gateway/v1/subscription');
  }

  getUsage<T = unknown>(): Promise<T> {
    return this.request<T>('/api/gateway/v1/usage');
  }
}
