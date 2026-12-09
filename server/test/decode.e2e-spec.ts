import request from 'supertest';
import { LlmUnavailableError } from '../src/llm/llm-client.js';
import {
  AUTH,
  createTestApp,
  FakeLlm,
  type TestApp,
  TEST_TOKEN,
} from './support/test-app.js';

const JSON_TYPE = { 'Content-Type': 'application/json' };
// "co to jest" typed on the keypad groups.
const CO_TO_JEST = [
  'abc',
  'mno',
  ' ',
  'tuv',
  'mno',
  ' ',
  'jkl',
  'def',
  'pqrs',
  'tuv',
];

describe('POST /decode', () => {
  let llm: FakeLlm;
  let t: TestApp;

  beforeEach(async () => {
    llm = new FakeLlm();
    llm.respond = () =>
      Promise.resolve('Co to jest?\nCo to jeśt\nCo tu jest\nAm to jest');
    t = await createTestApp({ llm });
  });

  afterEach(async () => {
    await t.app.close();
  });

  function decode(
    body: unknown,
    headers: Record<string, string> = { ...AUTH, ...JSON_TYPE },
  ) {
    return request(t.http)
      .post('/decode')
      .set(headers)
      .send(typeof body === 'string' ? body : JSON.stringify(body));
  }

  it('returns the candidates that fit the typed letters', async () => {
    const res = await decode({ slots: CO_TO_JEST }).expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    // "Co to jeśt" folds onto the first line; "tu" does not fit: u is not in mno.
    expect(res.body).toEqual({ candidates: ['Co to jest?', 'Am to jest'] });
  });

  it('asks the model without tools, with dictionary words per typed word', async () => {
    await decode({ slots: CO_TO_JEST }).expect(200);
    const [call] = llm.requests;
    expect(call?.withoutTools).toBe(true);
    // The small test dictionary offers few words, so spellings follow them.
    const lines = (call?.messages[1]?.content ?? '').split('\n');
    expect(lines.map((line) => line.split(';')[0])).toEqual([
      '1. [abc][mno]: co, am',
      '2. [tuv][mno]: to, un',
      '3. [jkl][def][pqrs][tuv]: jest, jęst',
      'The phrase has 3 words.',
    ]);
  });

  it('adds the most frequent words when the model lines do not fit', async () => {
    llm.respond = () => Promise.resolve('Sorry, I cannot decode this.');
    const res = await decode({ slots: CO_TO_JEST }).expect(200);
    expect(res.body).toEqual({ candidates: ['co to jest'] });
  });

  it.each(['unavailable', 'timeout'] as const)(
    'answers from the dictionary when the LLM is %s',
    async (reason) => {
      llm.respond = () => Promise.reject(new LlmUnavailableError(reason));
      const res = await decode({ slots: CO_TO_JEST }).expect(200);
      expect(res.body).toEqual({ candidates: ['co to jest'] });
    },
  );

  it('offers a spelling for a word missing from the dictionary', async () => {
    llm.respond = () => Promise.resolve('');
    // No word of the test dictionary fits these keys.
    const res = await decode({ slots: ['jkl', 'abc', 'tuv'] }).expect(200);
    expect(res.body.candidates).toHaveLength(1);
    expect(llm.requests[0]?.messages[1]?.content).toMatch(
      /^1\. \[jkl\]\[abc\]\[tuv\]: no dictionary words; possible spellings: /,
    );
  });

  it('checks the token before reading the body', async () => {
    const res = await decode('{not json', {
      Authorization: 'Bearer wrong',
      ...JSON_TYPE,
    });
    expect(res.status).toBe(401);
    expect(res.text).toBe('{"error":"UNAUTHORIZED"}');
    expect(llm.requests).toHaveLength(0);
  });

  it.each([
    ['invalid JSON', '{"slots":', 400, 'INVALID_REQUEST'],
    ['a bad slot', { slots: ['ABC'] }, 400, 'INVALID_REQUEST'],
    ['an extra field', { slots: ['abc'], prompt: 'x' }, 400, 'INVALID_REQUEST'],
  ])('rejects %s', async (_case, body, status, code) => {
    const res = await decode(body);
    expect(res.status).toBe(status);
    expect(res.body).toEqual({ error: code });
    expect(llm.requests).toHaveLength(0);
  });

  it('requires a JSON body', async () => {
    const res = await request(t.http)
      .post('/decode')
      .set({ ...AUTH, 'Content-Type': 'text/plain' })
      .send('abc');
    expect(res.status).toBe(415);
  });

  it('has its own limit that does not use up POST /ask', async () => {
    for (let i = 0; i < 20; i += 1) {
      await decode({ slots: CO_TO_JEST }).expect(200);
    }
    const limited = await decode({ slots: CO_TO_JEST });
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();

    await request(t.http)
      .post('/ask')
      .set({ ...AUTH, ...JSON_TYPE })
      .send(JSON.stringify({ prompt: 'Co to jest?' }))
      .expect(200);
  });

  it('keeps typed text and the token out of the logs', async () => {
    await decode({ slots: CO_TO_JEST }).expect(200);
    const logs = t.logger.text();
    expect(logs).not.toContain(TEST_TOKEN);
    expect(logs).not.toContain('[abc]');
    expect(logs).not.toContain('Co to jest');
  });
});
