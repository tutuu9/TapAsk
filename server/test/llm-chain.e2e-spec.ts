import request from 'supertest';
import { type AppConfig, loadAppConfig } from '../src/config/app-config.js';
import { createLlmClient } from '../src/llm/create-llm-client.js';
import type { FetchFn } from '../src/llm/openai-compatible.provider.js';
import {
  AUTH,
  createTestApp,
  type TestApp,
  TEST_API_KEY,
  TEST_CONFIG,
  TEST_TOKEN,
} from './support/test-app.js';

const SECOND_KEY = 'fake-second-provider-key-never-logged';
const PROMPT = 'ПРИВАТНЫЙ-ВОПРОС-123 почему небо голубое?';
const ANSWER = 'ПРИВАТНЫЙ-ОТВЕТ-456 потому что рассеяние.';
const PROVIDER_ERROR_BODY = '{"error":{"message":"PROVIDER-ERROR-DETAIL"}}';

const CONFIG: AppConfig = {
  ...TEST_CONFIG,
  llm: {
    ...TEST_CONFIG.llm,
    providers: [
      {
        id: 'gemini',
        baseUrl: 'https://first.invalid/v1',
        apiKey: TEST_API_KEY,
        model: 'first-model',
      },
      {
        id: 'groq',
        baseUrl: 'https://second.invalid/v1',
        apiKey: SECOND_KEY,
        model: 'second-model',
      },
    ],
    attemptTimeoutMs: 80,
    totalTimeoutMs: 150,
  },
};

type Reply = Response | 'hang' | 'network';

function completion(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Serves scripted replies per host and records what the proxy sent. */
class FakeUpstream {
  readonly calls: { host: string; headers: Headers; body: unknown }[] = [];
  readonly replies = new Map<string, Reply>();

  readonly fetch: FetchFn = (url, init) => {
    const host = new URL(url).host;
    this.calls.push({
      host,
      headers: new Headers(init.headers),
      body: JSON.parse(typeof init.body === 'string' ? init.body : 'null'),
    });
    const reply = this.replies.get(host) ?? completion(ANSWER);
    if (reply === 'network') {
      return Promise.reject(new TypeError('fetch failed'));
    }
    if (reply === 'hang') {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      });
    }
    return Promise.resolve(reply);
  };

  hosts(): string[] {
    return this.calls.map((call) => call.host);
  }
}

describe('POST /ask through the provider chain', () => {
  let upstream: FakeUpstream;
  let t: TestApp;

  beforeEach(async () => {
    upstream = new FakeUpstream();
    t = await createTestApp({
      config: CONFIG,
      llm: createLlmClient(CONFIG, upstream.fetch),
    });
  });

  afterEach(async () => {
    await t.app.close();
  });

  function ask(prompt = PROMPT, presetId?: string) {
    return request(t.http)
      .post('/ask')
      .set({ ...AUTH, 'Content-Type': 'application/json' })
      .send(
        JSON.stringify(
          presetId === undefined ? { prompt } : { prompt, presetId },
        ),
      );
  }

  it('answers from the first provider with the server key', async () => {
    const res = await ask().expect(200);
    expect(res.text).toBe(JSON.stringify({ answer: ANSWER }));
    expect(upstream.hosts()).toEqual(['first.invalid']);
    const [call] = upstream.calls;
    expect(call?.headers.get('authorization')).toBe(`Bearer ${TEST_API_KEY}`);
    expect(JSON.stringify(call?.body)).not.toContain(TEST_TOKEN);
    expect(call?.body).toMatchObject({ model: 'first-model', stream: false });
  });

  it.each<[string, Reply]>([
    ['429', new Response(PROVIDER_ERROR_BODY, { status: 429 })],
    ['503', new Response(PROVIDER_ERROR_BODY, { status: 503 })],
    ['a network error', 'network'],
    ['an empty answer', completion('   ')],
    ['a timeout', 'hang'],
  ])('falls back to the second provider after %s', async (_case, reply) => {
    upstream.replies.set('first.invalid', reply);
    const res = await ask().expect(200);
    expect(res.text).toBe(JSON.stringify({ answer: ANSWER }));
    expect(upstream.hosts()).toEqual(['first.invalid', 'second.invalid']);
    expect(upstream.calls[1]?.headers.get('authorization')).toBe(
      `Bearer ${SECOND_KEY}`,
    );
  });

  it('stops the chain on 401 from a provider and reports 503', async () => {
    upstream.replies.set(
      'first.invalid',
      new Response(PROVIDER_ERROR_BODY, { status: 401 }),
    );
    const res = await ask();
    expect(res.status).toBe(503);
    expect(res.text).toBe('{"error":"UPSTREAM_UNAVAILABLE"}');
    expect(upstream.hosts()).toEqual(['first.invalid']);
  });

  it('reports 503 when every provider fails without a timeout', async () => {
    upstream.replies.set('first.invalid', new Response('', { status: 500 }));
    upstream.replies.set('second.invalid', new Response('', { status: 429 }));
    expect((await ask()).text).toBe('{"error":"UPSTREAM_UNAVAILABLE"}');
  });

  it('reports 504 when the total deadline runs out', async () => {
    upstream.replies.set('first.invalid', 'hang');
    upstream.replies.set('second.invalid', 'hang');
    const started = Date.now();
    const res = await ask();
    expect(res.status).toBe(504);
    expect(res.text).toBe('{"error":"UPSTREAM_TIMEOUT"}');
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('returns compact, valid UTF-8 JSON within the limits', async () => {
    upstream.replies.set(
      'first.invalid',
      completion(`# Заголовок\r\n\r\n**${'Ёж 🦔 '.repeat(200)}**`),
    );
    const res = await ask().expect(200);
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(Buffer.byteLength(res.text, 'utf8')).toBeLessThanOrEqual(2048);
    const parsed = JSON.parse(res.text) as { answer: string };
    expect(Object.keys(parsed)).toEqual(['answer']);
    expect(res.text).toBe(JSON.stringify(parsed));
    expect(parsed.answer.startsWith('Заголовок\n')).toBe(true);
    expect(parsed.answer).not.toMatch(/[\r*#]/);
    expect(parsed.answer.endsWith('…')).toBe(true);
  });

  it('keeps tokens, keys, texts and provider bodies out of the logs', async () => {
    upstream.replies.set(
      'first.invalid',
      new Response(PROVIDER_ERROR_BODY, { status: 503 }),
    );
    await ask().expect(200);
    await ask('Что такое инфляция?', 'explain').expect(200);
    await request(t.http)
      .post('/ask')
      .set({
        Authorization: `Bearer ${TEST_TOKEN}x`,
        'Content-Type': 'application/json',
      })
      .send(JSON.stringify({ prompt: PROMPT }))
      .expect(401);
    await request(t.http)
      .post('/ask')
      .set({ ...AUTH, 'Content-Type': 'application/json' })
      .send(`{"prompt":"${PROMPT}`)
      .expect(400);

    const logs = t.logger.text();
    expect(logs).toMatch(/POST \/ask 200 \d+ms id=/);
    expect(logs).toMatch(/provider=gemini outcome=server_error status=503/);
    expect(logs).toMatch(/provider=groq outcome=ok status=200/);
    for (const secret of [
      TEST_TOKEN,
      TEST_API_KEY,
      SECOND_KEY,
      'ПРИВАТНЫЙ',
      'инфляция',
      'TEST-MODE-INSTRUCTION',
      'PROVIDER-ERROR-DETAIL',
      'Authorization',
      'Bearer',
    ]) {
      expect(logs).not.toContain(secret);
    }
  });

  it('sends DeepSeek requests without thinking and with web search', async () => {
    await t.app.close();
    const config = loadAppConfig({
      DEVICE_TOKEN: TEST_TOKEN,
      LLM_PROVIDER_ORDER: 'deepseek',
      DEEPSEEK_API_KEY: TEST_API_KEY,
      DEEPSEEK_MODEL: 'deepseek-flash',
      DEEPSEEK_WEB_SEARCH: 'true',
    });
    t = await createTestApp({
      config,
      llm: createLlmClient(config, upstream.fetch),
    });
    await ask().expect(200);
    const [call] = upstream.calls;
    expect(call?.host).toBe('api.deepseek.com');
    expect(call?.body).toMatchObject({
      model: 'deepseek-flash',
      stream: false,
      thinking: { type: 'disabled' },
      tools: [{ type: 'deepseek_web_search' }],
    });
  });
});
