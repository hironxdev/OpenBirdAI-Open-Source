/**
 * Typed AI provider and transport error classification.
 * Adapted from OpenbirdAI provider error taxonomy without internal telemetry coupling.
 */

export type AIErrorCategory =
  | 'AUTHENTICATION'
  | 'AUTHORIZATION'
  | 'RATE_LIMIT'
  | 'QUOTA'
  | 'INVALID_REQUEST'
  | 'INVALID_MODEL'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'PROVIDER_ERROR'
  | 'STREAM_ERROR'
  | 'UNKNOWN';

export type ProviderFailureCategory =
  | 'DNS_FAILURE'
  | 'TLS_FAILURE'
  | 'NETWORK_FAILURE'
  | 'CONNECT_TIMEOUT'
  | 'RESPONSE_HEADER_TIMEOUT'
  | 'FIRST_TOKEN_TIMEOUT'
  | 'BODY_IDLE_TIMEOUT'
  | 'ATTEMPT_TIMEOUT'
  | 'RESPONSE_TIMEOUT'
  | 'REQUEST_CANCELLED'
  | 'AUTHENTICATION_FAILED'
  | 'PERMISSION_DENIED'
  | 'INSUFFICIENT_BALANCE'
  | 'RATE_LIMITED'
  | 'PROVIDER_OVERLOADED'
  | 'PROVIDER_UNAVAILABLE'
  | 'INVALID_REQUEST'
  | 'INVALID_PROVIDER_RESPONSE'
  | 'EMPTY_MODEL_OUTPUT'
  | 'STREAM_INTERRUPTED'
  | 'UNKNOWN';

export type TransportStage =
  | 'DNS'
  | 'TCP_TLS_CONNECT'
  | 'RESPONSE_HEADERS'
  | 'FIRST_TOKEN'
  | 'BODY_STREAM'
  | 'HTTP'
  | 'UNKNOWN';

export interface ProviderErrorDetails {
  provider: string;
  model: string;
  httpStatus?: number;
  providerCode?: string;
  providerType?: string;
  providerMessage?: string;
  requestId?: string;
  retryable: boolean;
  failureCategory?: ProviderFailureCategory;
  networkCode?: string;
  transportStage?: TransportStage;
  retryAfterMs?: number;
  phase: 'CONFIG' | 'REQUEST' | 'CONNECT' | 'AUTH' | 'HTTP' | 'STREAM' | 'PARSE' | 'TIMEOUT' | 'UNKNOWN';
}

export class AIProviderError extends Error {
  readonly provider: string;
  readonly category: AIErrorCategory;
  readonly status?: number;
  readonly retryable: boolean;
  readonly details?: ProviderErrorDetails;

  constructor(
    provider: string,
    category: AIErrorCategory,
    message: string,
    options: { status?: number; retryable?: boolean; details?: ProviderErrorDetails; cause?: unknown } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = 'AIProviderError';
    this.provider = provider;
    this.category = category;
    this.status = options.status ?? options.details?.httpStatus;
    this.retryable = options.retryable ?? options.details?.retryable ?? false;
    this.details = options.details;
  }
}

export function parseRetryAfterHeader(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return undefined;
}

export function classifyProviderError(
  provider: string,
  status: number,
  rawMessage: string,
  meta: {
    model?: string;
    requestId?: string;
    phase?: ProviderErrorDetails['phase'];
    retryAfterMs?: number;
  } = {},
): AIProviderError {
  const normalized = rawMessage.toLowerCase();
  let parsedCode: string | undefined;
  let parsedType: string | undefined;
  let parsedMsg: string | undefined;

  try {
    const json = JSON.parse(rawMessage) as { error?: Record<string, unknown> };
    if (json?.error && typeof json.error === 'object') {
      parsedCode = json.error.code ? String(json.error.code) : undefined;
      parsedType = json.error.type ? String(json.error.type) : undefined;
      parsedMsg = json.error.message ? String(json.error.message) : undefined;
    }
  } catch {
    // Plain-text error payload
  }

  const category: AIErrorCategory =
    status === 401
      ? 'AUTHENTICATION'
      : status === 402 || normalized.includes('insufficient balance') || normalized.includes('billing')
        ? 'QUOTA'
        : status === 403
          ? 'AUTHORIZATION'
          : status === 408 || status === 504
            ? 'TIMEOUT'
            : status === 429
              ? normalized.includes('quota') || normalized.includes('balance')
                ? 'QUOTA'
                : 'RATE_LIMIT'
              : status === 400 || status === 413 || status === 422
                ? 'INVALID_REQUEST'
                : status === 404
                  ? 'INVALID_MODEL'
                  : 'PROVIDER_ERROR';

  const phase: ProviderErrorDetails['phase'] =
    meta.phase ?? (status === 401 || status === 403 ? 'AUTH' : status === 408 || status === 504 ? 'TIMEOUT' : 'HTTP');

  const retryable = category === 'RATE_LIMIT' || category === 'TIMEOUT' || status >= 500;

  const failureCategory: ProviderFailureCategory =
    status === 401
      ? 'AUTHENTICATION_FAILED'
      : category === 'QUOTA'
        ? 'INSUFFICIENT_BALANCE'
        : status === 403
          ? 'PERMISSION_DENIED'
          : status === 408 || status === 504
            ? 'RESPONSE_TIMEOUT'
            : status === 429
              ? 'RATE_LIMITED'
              : status === 400 || status === 404 || status === 413 || status === 422
                ? 'INVALID_REQUEST'
                : status === 500 || status === 502 || status === 503
                  ? 'PROVIDER_UNAVAILABLE'
                  : status >= 500
                    ? 'PROVIDER_OVERLOADED'
                    : 'UNKNOWN';

  const providerMessage = parsedMsg || rawMessage || `${provider} returned HTTP ${status}`;

  return new AIProviderError(provider, category, `${provider} HTTP ${status}: ${providerMessage}`, {
    status,
    retryable,
    details: {
      provider,
      model: meta.model ?? 'unknown',
      httpStatus: status,
      providerCode: parsedCode,
      providerType: parsedType,
      providerMessage,
      requestId: meta.requestId,
      retryable,
      failureCategory,
      retryAfterMs: meta.retryAfterMs,
      transportStage: 'HTTP',
      phase,
    },
  });
}

export function classifyTransportError(args: {
  provider: string;
  model?: string;
  error: unknown;
  callerAborted?: boolean;
}): AIProviderError {
  if (args.error instanceof AIProviderError) return args.error;

  const errObj = args.error as { name?: string; code?: string; message?: string; cause?: { code?: string } } | null;
  const code = errObj?.code ?? errObj?.cause?.code;
  const message = errObj?.message ?? String(args.error ?? 'Unknown transport error');

  if (args.callerAborted || errObj?.name === 'AbortError') {
    const isTimeout = /timeout|timed out/i.test(message);
    if (!isTimeout) {
      return new AIProviderError(args.provider, 'NETWORK', `${args.provider} request cancelled by caller`, {
        retryable: false,
        cause: args.error,
        details: {
          provider: args.provider,
          model: args.model ?? 'unknown',
          retryable: false,
          failureCategory: 'REQUEST_CANCELLED',
          networkCode: code,
          phase: 'REQUEST',
        },
      });
    }
  }

  if (errObj?.name === 'TimeoutError' || /timeout|timed out|ETIMEDOUT|UND_ERR_HEADERS_TIMEOUT/i.test(`${code ?? ''} ${message}`)) {
    return new AIProviderError(args.provider, 'TIMEOUT', `${args.provider} request timed out: ${message}`, {
      retryable: true,
      cause: args.error,
      details: {
        provider: args.provider,
        model: args.model ?? 'unknown',
        retryable: true,
        failureCategory: 'ATTEMPT_TIMEOUT',
        networkCode: code,
        phase: 'TIMEOUT',
      },
    });
  }

  const isDns = code === 'ENOTFOUND' || code === 'EAI_AGAIN';
  const isTls = /CERT_|TLS|SSL/i.test(`${code ?? ''} ${message}`);

  return new AIProviderError(args.provider, 'NETWORK', `${args.provider} network error: ${message}`, {
    retryable: !isTls,
    cause: args.error,
    details: {
      provider: args.provider,
      model: args.model ?? 'unknown',
      retryable: !isTls,
      failureCategory: isDns ? 'DNS_FAILURE' : isTls ? 'TLS_FAILURE' : 'NETWORK_FAILURE',
      networkCode: code,
      transportStage: isDns ? 'DNS' : isTls ? 'TCP_TLS_CONNECT' : 'UNKNOWN',
      phase: 'CONNECT',
    },
  });
}
