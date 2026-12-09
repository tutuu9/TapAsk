// Stand-in for the proxy in simulator checks. Speaks the HTTP contract from
// docs/API.md with canned data; no LLM and no real keys. Node.js 24, no deps.
//
//   node tools/mock-server.mjs [scenario]
//
// Scenarios: ok, long, empty, bad-json, slow, unauthorized, rate-limited,
// unavailable, timeout, stale-preset. The simulator build (sim.jungle) uses
// http://127.0.0.1:8787 and the token below.
import http from 'node:http';

const PORT = 8787;
const TOKEN = 'sim-mock-token-not-a-secret-0000000000000000';
const scenario = process.argv[2] ?? 'ok';

const PRESETS = [
  { id: 'explain-briefly', kind: 'mode', label: 'Wyjaśnij krótko' },
  { id: 'coffee', kind: 'question', label: 'Про кофе', prompt: 'Почему кофе горчит?' },
  { id: 'explain', kind: 'mode', label: 'Объясни проще' },
  { id: 'translate-en', kind: 'mode', label: 'Перевод на английский' },
];
const CHANGED_PRESETS = [
  { id: 'coffee-v2', kind: 'question', label: 'Кофе (новый)', prompt: 'Сколько кофе можно в день?' },
];
// Words the mock /decode recognises; anything else falls back to first letters.
const MOCK_WORDS = ['why', 'is', 'the', 'sky', 'blue', 'co', 'to', 'jest', 'how', 'are', 'you', 'hello'];

const LONG_ANSWER = [
  'Небо голубое из-за рэлеевского рассеяния: короткие синие волны рассеиваются в атмосфере сильнее длинных красных.',
  'Поэтому синий свет приходит к нам со всех сторон неба, а не только от Солнца.',
  '',
  'На закате свет проходит через более толстый слой воздуха, синий рассеивается по пути, и остаются оранжевые и красные оттенки.',
  'Фиолетового неба мы не видим, потому что глаз к нему менее чувствителен.',
].join('\n');

let presetsChanged = false;

function send(res, status, body, raw = false) {
  const text = raw ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;
  const body = req.method === 'POST' ? await readBody(req) : '';
  let status = 200;
  const done = (code, payload, raw) => {
    status = code;
    send(res, code, payload, raw);
    // Logs the route, status and the test body; never the Authorization header.
    console.log(`${req.method} ${path} ${status} ${body}`);
  };

  if (req.method === 'GET' && path === '/health') {
    return done(200, { status: 'ok' });
  }
  if (req.headers.authorization !== `Bearer ${TOKEN}` || scenario === 'unauthorized') {
    return done(401, { error: 'UNAUTHORIZED' });
  }
  if (req.method === 'GET' && path === '/presets') {
    if (scenario === 'empty') return done(200, { presets: [] });
    if (scenario === 'bad-json') return done(200, '{"presets":[', true);
    return done(200, { presets: presetsChanged ? CHANGED_PRESETS : PRESETS });
  }
  if (req.method === 'POST' && path === '/ask') {
    let request;
    try {
      request = JSON.parse(body);
    } catch {
      return done(400, { error: 'INVALID_REQUEST' });
    }
    if (typeof request?.prompt !== 'string' || request.prompt.trim() === '') {
      return done(400, { error: 'INVALID_REQUEST' });
    }
    switch (scenario) {
      case 'slow':
        return setTimeout(() => done(200, { answer: 'Поздний ответ.' }), 20_000);
      case 'rate-limited':
        res.setHeader('Retry-After', '30');
        return done(429, { error: 'RATE_LIMITED' });
      case 'unavailable':
        return done(503, { error: 'UPSTREAM_UNAVAILABLE' });
      case 'timeout':
        return done(504, { error: 'UPSTREAM_TIMEOUT' });
      case 'bad-json':
        return done(200, '{"answer":', true);
      case 'stale-preset':
        if (request.presetId !== undefined && !presetsChanged) {
          presetsChanged = true;
          return done(400, { error: 'INVALID_PRESET' });
        }
        break;
      case 'long':
        return setTimeout(() => done(200, { answer: LONG_ANSWER }), 1500);
    }
    if (request.presetId === 'explain-briefly') {
      return setTimeout(() => done(200, {
        answer: '- To pierwszy krótki punkt.\n- To drugi punkt wyjaśnienia.\n- Każdy punkt zajmuje osobny wiersz.',
      }), 800);
    }
    const mode = request.presetId === undefined ? 'свободный вопрос' : `пресет ${request.presetId}`;
    return setTimeout(() => done(200, { answer: `Тестовый ответ (${mode}): ${request.prompt}` }), 800);
  }
  if (req.method === 'POST' && path === '/decode') {
    let request;
    try {
      request = JSON.parse(body);
    } catch {
      return done(400, { error: 'INVALID_REQUEST' });
    }
    const slots = request?.slots;
    if (!Array.isArray(slots) || slots.length === 0 || !slots.every((s) => s === ' ' || /^[a-z]{1,4}$/.test(s))) {
      return done(400, { error: 'INVALID_REQUEST' });
    }
    if (scenario === 'rate-limited') {
      res.setHeader('Retry-After', '30');
      return done(429, { error: 'RATE_LIMITED' });
    }
    // Picks known words that fit each typed word, else the first letters.
    const groups = [];
    let current = [];
    for (const slot of slots) {
      if (slot === ' ') {
        if (current.length > 0) groups.push(current);
        current = [];
      } else {
        current.push(slot);
      }
    }
    if (current.length > 0) groups.push(current);
    const fits = (word, group) => word.length === group.length && [...word].every((c, i) => group[i].includes(c));
    const pick = (group) => MOCK_WORDS.find((word) => fits(word, group)) ?? group.map((s) => s[0]).join('');
    const best = groups.map(pick).join(' ');
    const first = groups.map((group) => group.map((s) => s[0]).join('')).join(' ');
    const candidates = [`${best.charAt(0).toUpperCase()}${best.slice(1)}?`];
    if (first !== best) candidates.push(first);
    return setTimeout(() => done(200, { candidates }), 600);
  }
  return done(404, { error: 'NOT_FOUND' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`mock server on http://127.0.0.1:${PORT}, scenario "${scenario}"`);
});
