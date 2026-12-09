import { Logger } from '@nestjs/common';
import type { ProviderId } from '../config/providers.js';
import { FallbackLlmClient } from './fallback-llm.client.js';
import { LlmUnavailableError } from './llm-client.js';
import type {
  AttemptOptions,
  AttemptOutcome,
  FailureCategory,
  ProviderAttempter,
} from './openai-compatible.provider.js';

const MESSAGES = [{ role: 'user', content: 'Секретный вопрос' }] as const;
const REQUEST = { messages: MESSAGES, requestId: 'req-1' };

/** Test time that moves only when a hanging provider uses up its timeout. */
class FakeClock {
  now = 1_000;
  readonly read = (): number => this.now;
}

/** A provider whose single attempt returns a scripted outcome. */
class ScriptedProvider implements ProviderAttempter {
  readonly timeouts: number[] = [];
  readonly options: (AttemptOptions | undefined)[] = [];

  constructor(
    readonly id: ProviderId,
    private readonly outcome: AttemptOutcome | { hang: FakeClock },
  ) {}

  attempt(
    _messages: unknown,
    timeoutMs: number,
    options?: AttemptOptions,
  ): Promise<AttemptOutcome> {
    this.timeouts.push(timeoutMs);
    this.options.push(options);
    if ('hang' in this.outcome) {
      // Behaves like a call that is aborted when its timeout passes.
      this.outcome.hang.now += timeoutMs;
      return Promise.resolve({ ok: false, category: 'timeout' });
    }
    return Promise.resolve(this.outcome);
  }
}

const ok = (answer: string): AttemptOutcome => ({
  ok: true,
  answer,
  status: 200,
});
const fail = (category: FailureCategory, status?: number): AttemptOutcome =>
  status === undefined
    ? { ok: false, category }
    : { ok: false, category, status };

function chain(
  providers: ScriptedProvider[],
  timeouts = { attemptTimeoutMs: 4000, totalTimeoutMs: 9000 },
  clock?: FakeClock,
): FallbackLlmClient {
  return new FallbackLlmClient(providers, timeouts, clock?.read);
}

async function failureOf(promise: Promise<string>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof LlmUnavailableError) {
      return error.reason;
    }
    throw error;
  }
  return 'resolved';
}

describe('FallbackLlmClient', () => {
  it('stops at the first usable answer', async () => {
    const first = new ScriptedProvider('gemini', ok('Ответ'));
    const second = new ScriptedProvider('groq', ok('Другой'));
    await expect(chain([first, second]).complete(REQUEST)).resolves.toBe(
      'Ответ',
    );
    expect(second.timeouts).toEqual([]);
  });

  it('passes the request to drop provider tools to every attempt', async () => {
    const first = new ScriptedProvider('gemini', fail('server_error', 500));
    const second = new ScriptedProvider('groq', ok('Ответ'));
    await chain([first, second]).complete({ ...REQUEST, withoutTools: true });
    expect(first.options).toEqual([{ withoutTools: true }]);
    expect(second.options).toEqual([{ withoutTools: true }]);
  });

  it.each<[string, AttemptOutcome]>([
    ['upstream 429', fail('rate_limited', 429)],
    ['upstream 5xx', fail('server_error', 502)],
    ['a network error', fail('network')],
    ['a timeout', fail('timeout')],
    ['an invalid response', fail('invalid_response', 200)],
    ['an empty answer', fail('empty_answer', 200)],
  ])('moves to the next provider after %s', async (_case, outcome) => {
    const first = new ScriptedProvider('gemini', outcome);
    const second = new ScriptedProvider('groq', ok('Запасной ответ'));
    await expect(chain([first, second]).complete(REQUEST)).resolves.toBe(
      'Запасной ответ',
    );
    expect(first.timeouts).toHaveLength(1);
  });

  it('keeps the configured order and tries each provider once', async () => {
    const calls: string[] = [];
    const providers = (['openrouter', 'gemini', 'groq'] as const).map((id) => {
      const provider = new ScriptedProvider(id, fail('server_error', 500));
      const attempt = provider.attempt.bind(provider);
      provider.attempt = (messages, timeoutMs) => {
        calls.push(id);
        return attempt(messages, timeoutMs);
      };
      return provider;
    });
    expect(await failureOf(chain(providers).complete(REQUEST))).toBe(
      'unavailable',
    );
    expect(calls).toEqual(['openrouter', 'gemini', 'groq']);
  });

  it('ends the chain on another 4xx', async () => {
    const first = new ScriptedProvider('gemini', fail('client_error', 401));
    const second = new ScriptedProvider('groq', ok('Не должен вызываться'));
    expect(await failureOf(chain([first, second]).complete(REQUEST))).toBe(
      'unavailable',
    );
    expect(second.timeouts).toEqual([]);
  });

  it('reports a timeout when the last attempt timed out', async () => {
    const providers = [
      new ScriptedProvider('gemini', fail('server_error', 500)),
      new ScriptedProvider('groq', fail('timeout')),
    ];
    expect(await failureOf(chain(providers).complete(REQUEST))).toBe('timeout');
  });

  it('reports unavailable when the last failure was not a timeout', async () => {
    const providers = [
      new ScriptedProvider('gemini', fail('timeout')),
      new ScriptedProvider('groq', fail('rate_limited', 429)),
    ];
    expect(await failureOf(chain(providers).complete(REQUEST))).toBe(
      'unavailable',
    );
  });

  it('caps attempts by the remaining total budget and stops at the deadline', async () => {
    const clock = new FakeClock();
    const first = new ScriptedProvider('gemini', { hang: clock });
    const second = new ScriptedProvider('groq', { hang: clock });
    const third = new ScriptedProvider('openrouter', ok('Слишком поздно'));
    const reason = await failureOf(
      chain(
        [first, second, third],
        { attemptTimeoutMs: 60, totalTimeoutMs: 100 },
        clock,
      ).complete(REQUEST),
    );

    expect(reason).toBe('timeout');
    expect(first.timeouts).toEqual([60]);
    expect(second.timeouts).toEqual([40]);
    expect(third.timeouts).toEqual([]);
    expect(clock.now).toBe(1_100);
  });

  it('logs provider, outcome and status without keys or texts', async () => {
    const lines: string[] = [];
    const spyWarn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation((message: unknown) => {
        lines.push(String(message));
      });
    const spyLog = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((message: unknown) => {
        lines.push(String(message));
      });
    try {
      await chain([
        new ScriptedProvider('gemini', fail('rate_limited', 429)),
        new ScriptedProvider('groq', ok('Секретный ответ')),
      ]).complete(REQUEST);
    } finally {
      spyWarn.mockRestore();
      spyLog.mockRestore();
    }
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(
      /^provider=gemini outcome=rate_limited status=429 \d+ms id=req-1$/,
    );
    expect(lines[1]).toMatch(
      /^provider=groq outcome=ok status=200 \d+ms id=req-1$/,
    );
    expect(lines.join('\n')).not.toMatch(/Секрет/);
  });
});
