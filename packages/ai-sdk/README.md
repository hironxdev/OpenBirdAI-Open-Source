# `@openbird/ai-sdk`

Provider-independent TypeScript AI SDK with typed error classification, capability registry, exponential-backoff retries, SSE streaming, and OpenAI-compatible & gateway clients.

## Features

- **`OpenAICompatibleProvider`**: Works with any OpenAI-compatible `/chat/completions` endpoint (OpenAI, OpenRouter, Ollama, vLLM, LiteLLM, or custom gateways).
- **`OpenBirdGatewayClient`**: Typed client for OpenBird-compatible gateway endpoints with idempotency keys and retry support.
- **`ModelCapabilityRegistry`**: Register and query model capabilities (`text`, `vision`, `toolCalling`, `structuredOutput`, `reasoning`, `longContext`, etc.).
- **Error Classification**: `classifyProviderError` and `classifyTransportError` map HTTP/network/timeout failures into typed `AIProviderError` instances without leaking credentials.
- **Retries & SSE**: `withRetry` with `Retry-After` support and `parseSSEStream` for `ReadableStream<Uint8Array>`.

## Quick Example

```ts
import { OpenAICompatibleProvider, ModelCapabilityRegistry } from '@openbird/ai-sdk';

const provider = new OpenAICompatibleProvider({
  name: 'custom-gateway',
  baseUrl: process.env.AI_BASE_URL ?? 'https://api.example.com/v1',
  apiKey: process.env.AI_API_KEY,
  defaultModel: process.env.AI_MODEL ?? 'gpt-4o-mini',
});

const response = await provider.generate([
  { role: 'user', content: 'Hello from OpenBird OSS!' },
]);
console.log(response.text);
```
