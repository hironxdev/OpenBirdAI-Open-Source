import { ModelCapabilityRegistry, OpenAICompatibleProvider } from '@openbird/ai-sdk';

async function main(): Promise<void> {
  const registry = new ModelCapabilityRegistry([
    {
      provider: 'demo',
      model: 'demo-chat-v1',
      capabilities: new Set(['text', 'toolCalling']),
      maxContextTokens: 32_768,
    },
  ]);

  const mockFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        model: 'demo-chat-v1',
        choices: [{ message: { content: 'Hello from an independent OpenAI-compatible provider!' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 12, completion_tokens: 9, total_tokens: 21 },
      }),
      { status: 200 },
    );

  const provider = new OpenAICompatibleProvider({
    name: 'demo',
    baseUrl: process.env.AI_BASE_URL ?? 'https://api.example.com/v1',
    apiKey: process.env.AI_API_KEY,
    defaultModel: 'demo-chat-v1',
    fetchFn: process.env.AI_API_KEY ? fetch : mockFetch,
  });

  console.log('Supports toolCalling:', registry.supports('demo-chat-v1', 'toolCalling'));
  const result = await provider.generate([{ role: 'user', content: 'Say hello.' }]);
  console.log('Response:', result.text);
}

void main();
