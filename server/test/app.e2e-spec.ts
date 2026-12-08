import request from 'supertest';
import { codePointLength } from '../src/common/text.js';
import {
  DEFAULT_PRESETS_PATH,
  loadPresetsFile,
} from '../src/config/presets.js';
import { LlmUnavailableError } from '../src/llm/llm-client.js';
import {
  AUTH,
  createTestApp,
  FakeLlm,
  type TestApp,
  TEST_TOKEN,
} from './support/test-app.js';

const JSON_TYPE = { 'Content-Type': 'application/json' };

it('advertises Wyjaśnij krótko and returns its Polish points on separate lines', async () => {
  const llm = new FakeLlm();
  llm.respond = () =>
    Promise.resolve('* Ziemia obraca się.\n* Słońce oświetla jedną stronę.');
  const t = await createTestApp({
    llm,
    presets: loadPresetsFile(DEFAULT_PRESETS_PATH),
  });
  try {
    const list = await request(t.http).get('/presets').set(AUTH).expect(200);
    expect(list.body.presets[0]).toEqual({
      id: 'explain-briefly',
      kind: 'mode',
      label: 'Wyjaśnij krótko',
    });
    const res = await request(t.http)
      .post('/ask')
      .set(AUTH)
      .send({
        presetId: 'explain-briefly',
        prompt: 'Why is there a day and night?',
      })
      .expect(200);
    expect(llm.requests[0]?.messages[0]?.content).toContain(
      'po polsku w 2–3 krótkich punktach',
    );
    expect(llm.requests[0]?.messages[1]?.content).toBe(
      'Why is there a day and night?',
    );
    expect(res.body).toEqual({
      answer: '- Ziemia obraca się.\n- Słońce oświetla jedną stronę.',
    });
  } finally {
    await t.app.close();
  }
});

describe('HTTP contract', () => {
  let llm: FakeLlm;
  let t: TestApp;

  beforeEach(async () => {
    llm = new FakeLlm();
    t = await createTestApp({ llm });
  });

  afterEach(async () => {
    await t.app.close();
  });

  function ask(
    body: unknown,
    headers: Record<string, string> = { ...AUTH, ...JSON_TYPE },
  ) {
    return request(t.http)
      .post('/ask')
      .set(headers)
      .send(typeof body === 'string' ? body : JSON.stringify(body));
  }

  describe('GET /health', () => {
    it('answers without a token and without calling the LLM', async () => {
      const res = await request(t.http).get('/health').expect(200);
      expect(res.text).toBe('{"status":"ok"}');
      expect(res.headers['content-type']).toBe(
        'application/json; charset=utf-8',
      );
      expect(llm.requests).toHaveLength(0);
    });
  });

  describe('authorization', () => {
    it.each([
      ['no header', {}],
      ['a wrong token', { Authorization: 'Bearer wrong-token' }],
      [
        'a token prefix',
        { Authorization: `Bearer ${TEST_TOKEN.slice(0, -1)}` },
      ],
      ['another scheme', { Authorization: `Basic ${TEST_TOKEN}` }],
      ['no scheme', { Authorization: TEST_TOKEN }],
    ])('rejects %s on both protected routes', async (_case, headers) => {
      for (const res of [
        await request(t.http).get('/presets').set(headers),
        await ask({ prompt: 'Вопрос' }, { ...headers, ...JSON_TYPE }),
      ]) {
        expect(res.status).toBe(401);
        expect(res.text).toBe('{"error":"UNAUTHORIZED"}');
        expect(res.headers['www-authenticate']).toBe('Bearer');
        expect(res.headers['cache-control']).toBe('no-store');
      }
      expect(llm.requests).toHaveLength(0);
    });

    it('accepts the scheme in any case', async () => {
      await request(t.http)
        .get('/presets')
        .set('Authorization', `bearer ${TEST_TOKEN}`)
        .expect(200);
    });

    it('checks the token before reading the body', async () => {
      const res = await ask('{"prompt":', {
        Authorization: 'Bearer wrong',
        ...JSON_TYPE,
      });
      expect(res.status).toBe(401);
      const big = await ask(JSON.stringify({ prompt: 'я'.repeat(5000) }), {
        ...JSON_TYPE,
      });
      expect(big.status).toBe(401);
    });
  });

  describe('GET /presets', () => {
    it('returns the public list as compact JSON without mode instructions', async () => {
      const res = await request(t.http).get('/presets').set(AUTH).expect(200);
      expect(res.text).toBe(
        '{"presets":[{"id":"coffee","kind":"question","label":"Про кофе","prompt":"Почему кофе горчит?"},' +
          '{"id":"explain","kind":"mode","label":"Объясни проще"}]}',
      );
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['content-type']).toBe(
        'application/json; charset=utf-8',
      );
    });
  });

  describe('POST /ask', () => {
    it('sends a ready question with the configured text', async () => {
      const res = await ask({
        prompt: '  Почему кофе горчит? ',
        presetId: 'coffee',
      }).expect(200);
      expect(res.text).toBe('{"answer":"Тестовый ответ."}');
      expect(res.headers['cache-control']).toBe('no-store');
      const [sent] = llm.requests;
      expect(sent?.messages.at(-1)).toEqual({
        role: 'user',
        content: 'Почему кофе горчит?',
      });
      expect(sent?.messages[0]?.content).not.toContain('TEST-MODE-INSTRUCTION');
      // The model gets today's date from the server clock.
      expect(sent?.messages[0]?.content).toContain('Сегодня 2027-01-15 (UTC).');
    });

    it('rejects a stale ready question', async () => {
      const res = await ask({
        prompt: 'Почему чай горчит?',
        presetId: 'coffee',
      });
      expect(res.status).toBe(400);
      expect(res.text).toBe('{"error":"INVALID_PRESET"}');
      expect(llm.requests).toHaveLength(0);
    });

    it.each(['unknown', 'COFFEE', ''])(
      'rejects preset id "%s"',
      async (presetId) => {
        const res = await ask({ prompt: 'Вопрос', presetId });
        expect(res.status).toBe(400);
        expect(res.text).toBe('{"error":"INVALID_PRESET"}');
      },
    );

    it('applies a mode instruction to the user text', async () => {
      await ask({ prompt: 'Что такое инфляция?', presetId: 'explain' }).expect(
        200,
      );
      const [sent] = llm.requests;
      expect(sent?.messages[0]?.content).toContain('TEST-MODE-INSTRUCTION');
      expect(sent?.messages.at(-1)).toEqual({
        role: 'user',
        content: 'Что такое инфляция?',
      });
    });

    it('sends a free question without a mode', async () => {
      await ask({ prompt: '\n Почему небо голубое?\t' }).expect(200);
      const [sent] = llm.requests;
      expect(sent?.messages.at(-1)).toEqual({
        role: 'user',
        content: 'Почему небо голубое?',
      });
      expect(sent?.requestId).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('accepts charset=utf-8 and 400 code points', async () => {
      await ask(
        { prompt: '😀'.repeat(400) },
        { ...AUTH, 'Content-Type': 'application/json; charset=utf-8' },
      ).expect(200);
    });

    it.each([
      ['invalid JSON', '{"prompt":'],
      ['a JSON array', '[{"prompt":"x"}]'],
      ['a JSON string', '"x"'],
      ['an empty body', ''],
      ['a null prompt', { prompt: null }],
      ['a null preset id', { prompt: 'x', presetId: null }],
      ['an unknown field', { prompt: 'x', extra: 1 }],
      ['an empty prompt', { prompt: '   ' }],
      ['401 code points', { prompt: '😀'.repeat(401) }],
    ])('rejects %s with INVALID_REQUEST', async (_case, body) => {
      const res = await ask(body);
      expect(res.status).toBe(400);
      expect(res.text).toBe('{"error":"INVALID_REQUEST"}');
      expect(llm.requests).toHaveLength(0);
    });

    it.each([
      ['no content type', { ...AUTH }],
      ['text/plain', { ...AUTH, 'Content-Type': 'text/plain' }],
      [
        'a form',
        { ...AUTH, 'Content-Type': 'application/x-www-form-urlencoded' },
      ],
      [
        'another charset',
        { ...AUTH, 'Content-Type': 'application/json; charset=latin1' },
      ],
    ])('rejects %s with UNSUPPORTED_MEDIA_TYPE', async (_case, headers) => {
      const res = await request(t.http)
        .post('/ask')
        .set(headers)
        .send(Buffer.from('{"prompt":"x"}'));
      expect(res.status).toBe(415);
      expect(res.text).toBe('{"error":"UNSUPPORTED_MEDIA_TYPE"}');
    });

    it('accepts exactly 4096 bytes and rejects 4097', async () => {
      const exact = JSON.stringify({ prompt: 'x' }).length;
      const padding = ' '.repeat(4096 - exact);
      await ask(`${JSON.stringify({ prompt: 'x' })}${padding}`).expect(200);
      const res = await ask(`${JSON.stringify({ prompt: 'x' })}${padding} `);
      expect(res.status).toBe(413);
      expect(res.text).toBe('{"error":"REQUEST_TOO_LARGE"}');
    });

    it('maps LLM failures to 503, 504 and 500', async () => {
      llm.respond = () =>
        Promise.reject(new LlmUnavailableError('unavailable'));
      expect((await ask({ prompt: 'a' })).text).toBe(
        '{"error":"UPSTREAM_UNAVAILABLE"}',
      );
      llm.respond = () => Promise.reject(new LlmUnavailableError('timeout'));
      const timeout = await ask({ prompt: 'b' });
      expect(timeout.status).toBe(504);
      expect(timeout.text).toBe('{"error":"UPSTREAM_TIMEOUT"}');
      llm.respond = () =>
        Promise.reject(new Error('boom with PRIVATE-PROMPT-TEXT'));
      const internal = await ask({ prompt: 'c' });
      expect(internal.status).toBe(500);
      expect(internal.text).toBe('{"error":"INTERNAL_ERROR"}');
      // Unhandled errors are logged by name and stack, without the message.
      expect(t.logger.text()).toMatch(/Unhandled Error/);
      expect(t.logger.text()).not.toContain('PRIVATE-PROMPT-TEXT');
    });

    it('treats an answer that normalizes to nothing as unavailable', async () => {
      llm.respond = () => Promise.resolve('```\n```');
      const res = await ask({ prompt: 'a' });
      expect(res.status).toBe(503);
    });

    it('applies answer limits to whatever the client returned', async () => {
      llm.respond = () => Promise.resolve(`**${'я'.repeat(1000)}**`);
      const res = await ask({ prompt: 'a' }).expect(200);
      const { answer } = res.body as { answer: string };
      expect(codePointLength(answer)).toBe(400);
      expect(answer.startsWith('*')).toBe(false);
      expect(Buffer.byteLength(res.text)).toBeLessThanOrEqual(2048);
    });
  });

  describe('rate limit', () => {
    it('allows 6 accepted requests per 60 seconds and reports Retry-After', async () => {
      for (let i = 0; i < 6; i += 1) {
        await ask({ prompt: `Вопрос ${i}` }).expect(200);
        t.clock.now += 5000;
      }
      const limited = await ask({ prompt: 'Седьмой' });
      expect(limited.status).toBe(429);
      expect(limited.text).toBe('{"error":"RATE_LIMITED"}');
      expect(limited.headers['retry-after']).toBe('30');
      expect(llm.requests).toHaveLength(6);

      t.clock.now += 30_000;
      await ask({ prompt: 'Снова можно' }).expect(200);
    });

    it('counts attempts whatever the LLM result', async () => {
      llm.respond = () =>
        Promise.reject(new LlmUnavailableError('unavailable'));
      for (let i = 0; i < 6; i += 1) {
        expect((await ask({ prompt: 'x' })).status).toBe(503);
      }
      expect((await ask({ prompt: 'x' })).status).toBe(429);
    });

    it('ignores unauthorized and invalid requests', async () => {
      for (let i = 0; i < 10; i += 1) {
        await ask(
          { prompt: 'x' },
          { Authorization: 'Bearer nope', ...JSON_TYPE },
        ).expect(401);
        await ask({ prompt: '' }).expect(400);
        await ask({ prompt: 'x', presetId: 'missing' }).expect(400);
      }
      await ask({ prompt: 'x' }).expect(200);
    });
  });

  describe('other routes', () => {
    it.each([
      ['GET', '/'],
      ['GET', '/ask'],
      ['POST', '/presets'],
      ['GET', '/unknown?token=secret'],
    ])('%s %s returns NOT_FOUND', async (method, path) => {
      const res = await request(t.http)
        [method === 'GET' ? 'get' : 'post'](path)
        .set(AUTH);
      expect(res.status).toBe(404);
      expect(res.text).toBe('{"error":"NOT_FOUND"}');
    });
  });
});
