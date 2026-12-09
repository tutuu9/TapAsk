import type { ProviderSettings } from '../config/app-config.js';
import {
  type FetchFn,
  OpenAiCompatibleProvider,
} from './openai-compatible.provider.js';

const SETTINGS: ProviderSettings = {
  id: 'groq',
  baseUrl: 'https://llm.invalid/openai/v1/',
  apiKey: 'fake-key',
  model: 'fake-model',
};
const MESSAGES = [
  { role: 'system', content: 'Система' },
  { role: 'user', content: 'Вопрос' },
] as const;

function completion(content: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

/** Never answers; rejects like fetch does when its signal aborts. */
const hangingFetch: FetchFn = (_url, init) =>
  new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () =>
      reject(new DOMException('aborted', 'AbortError')),
    );
  });

function provider(fetchFn: FetchFn): OpenAiCompatibleProvider {
  return new OpenAiCompatibleProvider(SETTINGS, 300, fetchFn);
}

describe('OpenAiCompatibleProvider', () => {
  it('posts a non-streaming chat completion with the server key', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const outcome = await provider((url, init) => {
      calls.push({ url, init });
      return Promise.resolve(completion('Ответ.'));
    }).attempt(MESSAGES, 1000);

    expect(outcome).toEqual({ ok: true, answer: 'Ответ.', status: 200 });
    const [call] = calls;
    expect(call?.url).toBe('https://llm.invalid/openai/v1/chat/completions');
    expect(call?.init.method).toBe('POST');
    expect(call?.init.redirect).toBe('error');
    expect(call?.init.headers).toMatchObject({
      Authorization: 'Bearer fake-key',
      'Content-Type': 'application/json',
    });
    const body = call?.init.body;
    expect(typeof body).toBe('string');
    expect(JSON.parse(typeof body === 'string' ? body : '')).toEqual({
      model: 'fake-model',
      messages: MESSAGES,
      max_tokens: 300,
      stream: false,
    });
  });

  it('adds provider fields without letting them replace the standard ones', async () => {
    const bodies: unknown[] = [];
    const outcome = await new OpenAiCompatibleProvider(
      {
        ...SETTINGS,
        id: 'deepseek',
        extraBody: {
          thinking: { type: 'disabled' },
          tools: [{ type: 'deepseek_web_search' }],
          model: 'override-attempt',
          stream: true,
        },
      },
      300,
      (_url, init) => {
        bodies.push(JSON.parse(typeof init.body === 'string' ? init.body : ''));
        return Promise.resolve(completion('Ответ с поиском.'));
      },
    ).attempt(MESSAGES, 1000);

    expect(outcome).toMatchObject({ ok: true, answer: 'Ответ с поиском.' });
    expect(bodies[0]).toEqual({
      thinking: { type: 'disabled' },
      tools: [{ type: 'deepseek_web_search' }],
      model: 'fake-model',
      messages: MESSAGES,
      max_tokens: 300,
      stream: false,
    });
  });

  it('leaves tools out but keeps other fields when asked', async () => {
    const bodies: unknown[] = [];
    await new OpenAiCompatibleProvider(
      {
        ...SETTINGS,
        id: 'deepseek',
        extraBody: {
          thinking: { type: 'disabled' },
          tools: [{ type: 'deepseek_web_search' }],
        },
      },
      300,
      (_url, init) => {
        bodies.push(JSON.parse(typeof init.body === 'string' ? init.body : ''));
        return Promise.resolve(completion('Ответ.'));
      },
    ).attempt(MESSAGES, 1000, { withoutTools: true });

    expect(bodies[0]).toEqual({
      thinking: { type: 'disabled' },
      model: 'fake-model',
      messages: MESSAGES,
      max_tokens: 300,
      stream: false,
    });
  });

  it('ignores citations and search steps next to the content', async () => {
    const response = new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              role: 'assistant',
              content: 'Курс сегодня 4,1.',
              annotations: [
                {
                  type: 'url_citation',
                  url: 'https://example.com',
                  title: 'x',
                },
              ],
              server_tool_calls: [{ type: 'deepseek_web_search' }],
            },
          },
        ],
      }),
      { status: 200 },
    );
    const outcome = await provider(() => Promise.resolve(response)).attempt(
      MESSAGES,
      1000,
    );
    expect(outcome).toEqual({
      ok: true,
      answer: 'Курс сегодня 4,1.',
      status: 200,
    });
  });

  it('normalizes the answer and joins text parts', async () => {
    const outcome = await provider(() =>
      Promise.resolve(
        completion([
          { type: 'text', text: '**Да.**' },
          { type: 'text', text: ' Точно.' },
        ]),
      ),
    ).attempt(MESSAGES, 1000);
    expect(outcome).toEqual({ ok: true, answer: 'Да. Точно.', status: 200 });
  });

  it.each([
    [429, 'rate_limited'],
    [500, 'server_error'],
    [503, 'server_error'],
    [400, 'client_error'],
    [401, 'client_error'],
    [404, 'client_error'],
  ])('maps HTTP %i to %s', async (status, category) => {
    const outcome = await provider(() =>
      Promise.resolve(
        new Response('{"error":{"message":"secret detail"}}', { status }),
      ),
    ).attempt(MESSAGES, 1000);
    expect(outcome).toEqual({ ok: false, category, status });
  });

  it.each([
    ['invalid JSON', new Response('not json', { status: 200 })],
    ['no choices', new Response('{"choices":[]}', { status: 200 })],
    ['a null content', completion(null)],
    // DeepSeek reports failures after generation started with status 200.
    [
      'an error body with status 200',
      new Response('{"error":{"message":"x"},"usage":{}}', { status: 200 }),
    ],
  ])('treats %s as invalid_response', async (_case, response) => {
    const outcome = await provider(() => Promise.resolve(response)).attempt(
      MESSAGES,
      1000,
    );
    expect(outcome).toMatchObject({ ok: false, category: 'invalid_response' });
  });

  it.each([
    ['empty', ''],
    ['only Markdown', '```\n```'],
  ])('treats an %s answer as empty_answer', async (_case, content) => {
    const outcome = await provider(() =>
      Promise.resolve(completion(content)),
    ).attempt(MESSAGES, 1000);
    expect(outcome).toMatchObject({ ok: false, category: 'empty_answer' });
  });

  it('reports network errors', async () => {
    const outcome = await provider(() =>
      Promise.reject(new TypeError('fetch failed')),
    ).attempt(MESSAGES, 1000);
    expect(outcome).toEqual({ ok: false, category: 'network' });
  });

  it('aborts the call when the timeout passes', async () => {
    let signal: AbortSignal | undefined;
    const started = Date.now();
    const outcome = await provider((url, init) => {
      signal = init.signal ?? undefined;
      return hangingFetch(url, init);
    }).attempt(MESSAGES, 50);
    expect(outcome).toEqual({ ok: false, category: 'timeout' });
    expect(signal?.aborted).toBe(true);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('times out while the body is still being read', async () => {
    const outcome = await provider((_url, init) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"choices":'));
          init.signal?.addEventListener('abort', () =>
            controller.error(new DOMException('aborted', 'AbortError')),
          );
        },
      });
      return Promise.resolve(new Response(body, { status: 200 }));
    }).attempt(MESSAGES, 50);
    expect(outcome).toEqual({ ok: false, category: 'timeout', status: 200 });
  });
});
