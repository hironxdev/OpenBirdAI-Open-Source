import { describe, expect, it } from 'vitest';
import {
  AIProviderError,
  ModelCapabilityRegistry,
  OpenAICompatibleProvider,
  OpenBirdApiError,
  OpenBirdGatewayClient,
  classifyProviderError,
  classifyTransportError,
  parseSSEStream,
  withRetry,
} from '../src/index.js';

describe('@openbird/ai-sdk', () => {
  it('registers and queries model capabilities', () => {
    const registry = new ModelCapabilityRegistry([
      {
        provider: 'custom',
        model: 'vision-pro',
        capabilities: new Set(['text', 'vision', 'toolCalling']),
        maxContextTokens: 128_000,
      },
    ]);
    expect(registry.supports('vision-pro', 'vision')).toBe(true);
    expect(registry.supports('vision-pro', 'audio')).toBe(false);
    expect(registry.supports('unknown-model', 'text')).toBe(true);
  });

  it('classifies HTTP provider errors accurately', () => {
    const rateLimited = classifyProviderError('openai', 429, '{"error":{"message":"Slow down","code":"rate_limit"}}');
    expect(rateLimited.category).toBe('RATE_LIMIT');
    expect(rateLimited.retryable).toBe(true);
    expect(rateLimited.details?.failureCategory).toBe('RATE_LIMITED');

    const authFailed = classifyProviderError('openai', 401, 'Unauthorized');
    expect(authFailed.category).toBe('AUTHENTICATION');
    expect(authFailed.retryable).toBe(false);
  });

  it('preserves caller abort vs timeout in transport classification', () => {
    const aborted = classifyTransportError({
      provider: 'openai',
      error: Object.assign(new Error('Aborted'), { name: 'AbortError' }),
      callerAborted: true,
    });
    expect(aborted.retryable).toBe(false);
    expect(aborted.details?.failureCategory).toBe('REQUEST_CANCELLED');

    const timedOut = classifyTransportError({
      provider: 'openai',
      error: Object.assign(new Error('Request timed out'), { name: 'TimeoutError' }),
    });
    expect(timedOut.category).toBe('TIMEOUT');
    expect(timedOut.retryable).toBe(true);
  });

  it('retries retryable errors and succeeds', async () => {
    let attempts = 0;
    const result = await withRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          throw new AIProviderError('test', 'RATE_LIMIT', 'Try again', { retryable: true });
        }
        return 'ok';
      },
      { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 5 },
    );
    expect(result).toBe('ok');
    expect(attempts).toBe(3);
  });

  it('parses SSE streams', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n'));
        controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":" world"}}]}\n\n'));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });
    const events = [];
    for await (const evt of parseSSEStream(stream)) {
      events.push(evt.data);
    }
    expect(events).toHaveLength(3);
    expect(events[2]).toBe('[DONE]');
  });

  it('generates and streams via OpenAICompatibleProvider using custom fetch', async () => {
    const mockFetch: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { stream?: boolean };
      if (body.stream) {
        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          start(c) {
            c.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n'));
            c.enqueue(encoder.encode('data: [DONE]\n\n'));
            c.close();
          },
        });
        return new Response(stream, { status: 200 });
      }
      return new Response(
        JSON.stringify({
          model: 'test-model',
          choices: [{ message: { content: 'Hello!' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
        }),
        { status: 200, headers: { 'x-request-id': 'req_123' } },
      );
    };

    const provider = new OpenAICompatibleProvider({
      name: 'mock',
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'test-key',
      defaultModel: 'test-model',
      fetchFn: mockFetch,
    });

    const res = await provider.generate([{ role: 'user', content: 'Hi' }]);
    expect(res.text).toBe('Hello!');
    expect(res.requestId).toBe('req_123');
    expect(res.usage?.totalTokens).toBe(7);

    const chunks = [];
    for await (const chunk of provider.stream([{ role: 'user', content: 'Hi' }])) {
      chunks.push(chunk.deltaText);
    }
    expect(chunks.join('')).toBe('Hi');
  });

  it('handles OpenBirdGatewayClient errors cleanly', async () => {
    const client = new OpenBirdGatewayClient({
      apiKey: 'ob_test_sk_12345678_abcdefghijklmnopqrstuvwxyz',
      baseUrl: 'https://gateway.example.com',
      retry: { maxAttempts: 1 },
      fetchFn: async () =>
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Bad key' } }), { status: 401 }),
    });
    await expect(client.getAccountMe()).rejects.toBeInstanceOf(OpenBirdApiError);
  });
});
