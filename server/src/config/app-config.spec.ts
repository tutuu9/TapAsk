import { ConfigError } from './config-error.js';
import { loadAppConfig } from './app-config.js';

const TOKEN = 'test-device-token-0123456789-abcdefghijklmnop';

function env(
  overrides: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return {
    DEVICE_TOKEN: TOKEN,
    LLM_PROVIDER_ORDER: 'gemini',
    GEMINI_API_KEY: 'fake-gemini-key',
    GEMINI_MODEL: 'fake-model',
    ...overrides,
  };
}

function problemsOf(
  values: Record<string, string | undefined>,
): readonly string[] {
  try {
    loadAppConfig(values);
  } catch (error) {
    if (error instanceof ConfigError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

describe('loadAppConfig', () => {
  it('applies the documented defaults', () => {
    const config = loadAppConfig(env());
    expect(config.port).toBe(3000);
    expect(config.askRateLimitPerMinute).toBe(6);
    expect(config.llm.attemptTimeoutMs).toBe(4000);
    expect(config.llm.totalTimeoutMs).toBe(9000);
    expect(config.llm.maxTokens).toBe(512);
    expect(config.llm.providers).toEqual([
      {
        id: 'gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
        apiKey: 'fake-gemini-key',
        model: 'fake-model',
      },
    ]);
  });

  it('keeps the provider order', () => {
    const config = loadAppConfig(
      env({
        LLM_PROVIDER_ORDER: ' Groq , gemini ',
        GROQ_API_KEY: 'fake-groq-key',
        GROQ_MODEL: 'fake-groq-model',
      }),
    );
    expect(config.llm.providers.map((provider) => provider.id)).toEqual([
      'groq',
      'gemini',
    ]);
  });

  it.each([
    ['missing', undefined],
    ['the .env.example placeholder', '<device-token>'],
    ['too short', 'abc'],
    ['not URL-safe', `${TOKEN}+/`],
  ])('rejects a device token that is %s', (_case, value) => {
    expect(problemsOf(env({ DEVICE_TOKEN: value })).join('\n')).toMatch(
      /DEVICE_TOKEN/,
    );
  });

  it('rejects duplicates and unknown providers', () => {
    const problems = problemsOf(
      env({ LLM_PROVIDER_ORDER: 'gemini,gemini,mistral' }),
    );
    expect(problems).toContain(
      'LLM_PROVIDER_ORDER lists "gemini" more than once',
    );
    expect(problems.join('\n')).toMatch(/unknown provider "mistral"/);
  });

  it('rejects an empty provider order', () => {
    expect(problemsOf(env({ LLM_PROVIDER_ORDER: ' , ' }))).toContain(
      'LLM_PROVIDER_ORDER must list at least one provider',
    );
  });

  it('requires a key and a model for every enabled provider', () => {
    const problems = problemsOf(
      env({
        LLM_PROVIDER_ORDER: 'gemini,groq',
        GEMINI_MODEL: ' ',
        GROQ_API_KEY: '<key>',
      }),
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        'GEMINI_MODEL is required for an enabled provider',
        'GROQ_API_KEY still holds a placeholder value',
        'GROQ_MODEL is required for an enabled provider',
      ]),
    );
  });

  it('ignores keys of providers that are not enabled', () => {
    expect(problemsOf(env({ GROQ_API_KEY: '', DEEPSEEK_MODEL: '' }))).toEqual(
      [],
    );
  });

  it('validates numbers and the timeout relation', () => {
    const problems = problemsOf(
      env({
        PORT: '70000',
        ASK_RATE_LIMIT_PER_MINUTE: 'six',
        LLM_ATTEMPT_TIMEOUT_MS: '5000',
        LLM_TOTAL_TIMEOUT_MS: '4000',
      }),
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        'PORT must be between 1 and 65535',
        'ASK_RATE_LIMIT_PER_MINUTE must be a whole number',
        'LLM_ATTEMPT_TIMEOUT_MS must not exceed LLM_TOTAL_TIMEOUT_MS',
      ]),
    );
  });

  it('never puts secret values into error messages', () => {
    const secretKey = 'sk-very-secret-value';
    let message = '';
    try {
      loadAppConfig(
        env({
          DEVICE_TOKEN: 'short-secret',
          GEMINI_API_KEY: secretKey,
          GEMINI_MODEL: '',
        }),
      );
    } catch (error) {
      message = error instanceof Error ? error.message : '';
    }
    expect(message).not.toBe('');
    expect(message).not.toContain('short-secret');
    expect(message).not.toContain(secretKey);
  });
});
