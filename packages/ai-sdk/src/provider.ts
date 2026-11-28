import { AIProviderError, classifyProviderError, classifyTransportError, parseRetryAfterHeader } from './errors.js';
import { withRetry, type RetryOptions } from './retry.js';
import { parseSSEStream } from './sse.js';

export type ChatRole = 'system' | 'user' | 'assistant' | 'tool';

export interface ChatMessage {
  role: ChatRole;
  content: string;
  name?: string;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface GenerateOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface TokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface GenerateResponse {
  text: string;
  toolCalls?: ToolCall[];
  provider: string;
  model: string;
  usage?: TokenUsage;
  finishReason?: string;
  requestId?: string;
}

export interface StreamChunk {
  deltaText: string;
  finishReason?: string;
  model?: string;
}

export interface AIProvider {
  readonly name: string;
  isConfigured(): boolean;
  generate(messages: ChatMessage[], options?: GenerateOptions): Promise<GenerateResponse>;
  stream?(messages: ChatMessage[], options?: GenerateOptions): AsyncIterable<StreamChunk>;
}

export interface OpenAICompatibleProviderConfig {
  /** Provider identifier used in logs and error metadata (e.g. "openai", "openrouter", "ollama"). */
  name?: string;
  /** Base URL of an OpenAI-compatible API (e.g. "https://api.openai.com/v1"). */
  baseUrl: string;
  /** Optional API key. May be omitted for local unauthenticated endpoints such as Ollama. */
  apiKey?: string;
  /** Default model identifier when not specified per request. */
  defaultModel: string;
  /** Optional default request headers. */
  defaultHeaders?: Record<string, string>;
  /** Default request timeout in milliseconds. Defaults to 30_000. */
  defaultTimeoutMs?: number;
  /** Optional retry configuration. */
  retry?: RetryOptions;
  /** Custom fetch implementation for testing or edge runtimes. */
  fetchFn?: typeof fetch;
}

export class OpenAICompatibleProvider implements AIProvider {
  readonly name: string;
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly defaultModel: string;
  private readonly defaultHeaders: Record<string, string>;
  private readonly defaultTimeoutMs: number;
  private readonly retryOptions?: RetryOptions;
  private readonly fetchFn: typeof fetch;

  constructor(config: OpenAICompatibleProviderConfig) {
    if (!config.baseUrl?.trim()) {
      throw new AIProviderError(config.name ?? 'openai-compatible', 'INVALID_REQUEST', 'baseUrl is required');
    }
    if (!config.defaultModel?.trim()) {
      throw new AIProviderError(config.name ?? 'openai-compatible', 'INVALID_REQUEST', 'defaultModel is required');
    }
    this.name = config.name ?? 'openai-compatible';
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.apiKey = config.apiKey?.trim() || undefined;
    this.defaultModel = config.defaultModel.trim();
    this.defaultHeaders = config.defaultHeaders ?? {};
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 30_000;
    this.retryOptions = config.retry;
    this.fetchFn = config.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return Boolean(this.baseUrl && this.defaultModel);
  }

  async generate(messages: ChatMessage[], options: GenerateOptions = {}): Promise<GenerateResponse> {
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new AIProviderError(this.name, 'INVALID_REQUEST', 'messages must be a non-empty array');
    }

    const model = options.model ?? this.defaultModel;
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;

    return withRetry(
      async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs);
        const onCallerAbort = () => controller.abort(options.signal?.reason);
        options.signal?.addEventListener('abort', onCallerAbort, { once: true });

        try {
          const response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
              ...this.defaultHeaders,
              ...options.headers,
            },
            body: JSON.stringify({
              model,
              messages,
              ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
              ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
            }),
            signal: controller.signal,
          });

          if (!response.ok) {
            const errText = await response.text().catch(() => '');
            const retryAfterMs = parseRetryAfterHeader(response.headers.get('retry-after'));
            throw classifyProviderError(this.name, response.status, errText, {
              model,
              requestId: response.headers.get('x-request-id') ?? undefined,
              retryAfterMs,
            });
          }

          const data = (await response.json()) as {
            model?: string;
            choices?: Array<{
              message?: { content?: string | null; tool_calls?: ToolCall[] };
              finish_reason?: string;
            }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
          };

          const choice = data.choices?.[0];
          const text = typeof choice?.message?.content === 'string' ? choice.message.content : '';
          const toolCalls =
            Array.isArray(choice?.message?.tool_calls) && choice.message.tool_calls.length > 0
              ? choice.message.tool_calls
              : undefined;

          if (!text && !toolCalls) {
            throw new AIProviderError(this.name, 'PROVIDER_ERROR', `${this.name} returned an empty response`, {
              retryable: false,
              details: {
                provider: this.name,
                model: data.model ?? model,
                retryable: false,
                failureCategory: 'EMPTY_MODEL_OUTPUT',
                phase: 'PARSE',
              },
            });
          }

          return {
            text,
            toolCalls,
            provider: this.name,
            model: data.model ?? model,
            finishReason: choice?.finish_reason,
            requestId: response.headers.get('x-request-id') ?? undefined,
            usage: data.usage
              ? {
                  promptTokens: data.usage.prompt_tokens,
                  completionTokens: data.usage.completion_tokens,
                  totalTokens: data.usage.total_tokens,
                }
              : undefined,
          };
        } catch (err) {
          throw classifyTransportError({
            provider: this.name,
            model,
            error: err,
            callerAborted: options.signal?.aborted,
          });
        } finally {
          clearTimeout(timer);
          options.signal?.removeEventListener('abort', onCallerAbort);
        }
      },
      { ...this.retryOptions, signal: options.signal },
    );
  }

  async *stream(messages: ChatMessage[], options: GenerateOptions = {}): AsyncIterable<StreamChunk> {
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new AIProviderError(this.name, 'INVALID_REQUEST', 'messages must be a non-empty array');
    }

    const model = options.model ?? this.defaultModel;
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException('Stream timed out', 'TimeoutError')), timeoutMs);
    const onCallerAbort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener('abort', onCallerAbort, { once: true });

    try {
      const response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
          ...this.defaultHeaders,
          ...options.headers,
        },
        body: JSON.stringify({
          model,
          messages,
          stream: true,
          ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
          ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw classifyProviderError(this.name, response.status, errText, {
          model,
          requestId: response.headers.get('x-request-id') ?? undefined,
          phase: 'STREAM',
        });
      }

      if (!response.body) {
        throw new AIProviderError(this.name, 'STREAM_ERROR', 'Response body is empty for streaming request');
      }

      for await (const event of parseSSEStream(response.body)) {
        if (event.data === '[DONE]') return;
        try {
          const parsed = JSON.parse(event.data) as {
            model?: string;
            choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>;
          };
          const delta = parsed.choices?.[0]?.delta?.content ?? '';
          const finishReason = parsed.choices?.[0]?.finish_reason ?? undefined;
          if (delta || finishReason) {
            yield {
              deltaText: delta,
              finishReason,
              model: parsed.model ?? model,
            };
          }
        } catch {
          // Ignore non-JSON keepalive comments/events
        }
      }
    } catch (err) {
      throw classifyTransportError({
        provider: this.name,
        model,
        error: err,
        callerAborted: options.signal?.aborted,
      });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onCallerAbort);
    }
  }
}
