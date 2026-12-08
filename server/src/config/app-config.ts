import { ConfigError } from './config-error.js';
import { isProviderId, KNOWN_PROVIDERS, type ProviderId } from './providers.js';

export const APP_CONFIG = Symbol('APP_CONFIG');

export interface ProviderSettings {
  readonly id: ProviderId;
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly model: string;
}

export interface LlmSettings {
  readonly providers: readonly ProviderSettings[];
  readonly attemptTimeoutMs: number;
  readonly totalTimeoutMs: number;
  readonly maxTokens: number;
}

export interface AppConfig {
  readonly port: number;
  readonly deviceToken: string;
  readonly askRateLimitPerMinute: number;
  readonly llm: LlmSettings;
}

type Env = Readonly<Record<string, string | undefined>>;

/** At least 32 random bytes in Base64 URL-safe form without padding. */
const DEVICE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43,512}$/;
const PLACEHOLDER_PATTERN = /[<>]/;

export function loadAppConfig(env: Env): AppConfig {
  const problems: string[] = [];

  const port = readInt(
    env,
    'PORT',
    { fallback: 3000, min: 1, max: 65535 },
    problems,
  );
  const askRateLimitPerMinute = readInt(
    env,
    'ASK_RATE_LIMIT_PER_MINUTE',
    { fallback: 6, min: 1, max: 1000 },
    problems,
  );
  const attemptTimeoutMs = readInt(
    env,
    'LLM_ATTEMPT_TIMEOUT_MS',
    { fallback: 4000, min: 100, max: 60000 },
    problems,
  );
  const totalTimeoutMs = readInt(
    env,
    'LLM_TOTAL_TIMEOUT_MS',
    { fallback: 9000, min: 100, max: 60000 },
    problems,
  );
  const maxTokens = readInt(
    env,
    'LLM_MAX_TOKENS',
    { fallback: 512, min: 16, max: 8192 },
    problems,
  );
  if (attemptTimeoutMs > totalTimeoutMs) {
    problems.push(
      'LLM_ATTEMPT_TIMEOUT_MS must not exceed LLM_TOTAL_TIMEOUT_MS',
    );
  }

  const deviceToken = (env.DEVICE_TOKEN ?? '').trim();
  if (deviceToken === '') {
    problems.push('DEVICE_TOKEN is required');
  } else if (PLACEHOLDER_PATTERN.test(deviceToken)) {
    problems.push('DEVICE_TOKEN still holds the placeholder value');
  } else if (!DEVICE_TOKEN_PATTERN.test(deviceToken)) {
    problems.push(
      'DEVICE_TOKEN must be Base64 URL-safe text of at least 43 characters (32 random bytes)',
    );
  }

  const providers = readProviders(env, problems);

  if (problems.length > 0) {
    throw new ConfigError(problems);
  }
  return {
    port,
    deviceToken,
    askRateLimitPerMinute,
    llm: { providers, attemptTimeoutMs, totalTimeoutMs, maxTokens },
  };
}

function readProviders(env: Env, problems: string[]): ProviderSettings[] {
  const order = (env.LLM_PROVIDER_ORDER ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item !== '');
  if (order.length === 0) {
    problems.push('LLM_PROVIDER_ORDER must list at least one provider');
    return [];
  }

  const seen = new Set<string>();
  const providers: ProviderSettings[] = [];
  for (const id of order) {
    if (seen.has(id)) {
      problems.push(`LLM_PROVIDER_ORDER lists "${id}" more than once`);
      continue;
    }
    seen.add(id);
    if (!isProviderId(id)) {
      problems.push(
        `LLM_PROVIDER_ORDER has unknown provider "${id}"; known: ${Object.keys(KNOWN_PROVIDERS).join(', ')}`,
      );
      continue;
    }
    const { envPrefix, baseUrl } = KNOWN_PROVIDERS[id];
    const apiKey = readSecret(env, `${envPrefix}_API_KEY`, problems);
    const model = readSecret(env, `${envPrefix}_MODEL`, problems);
    providers.push({ id, baseUrl, apiKey, model });
  }
  return providers;
}

function readSecret(env: Env, name: string, problems: string[]): string {
  const value = (env[name] ?? '').trim();
  if (value === '') {
    problems.push(`${name} is required for an enabled provider`);
  } else if (PLACEHOLDER_PATTERN.test(value)) {
    problems.push(`${name} still holds a placeholder value`);
  }
  return value;
}

function readInt(
  env: Env,
  name: string,
  limits: { fallback: number; min: number; max: number },
  problems: string[],
): number {
  const raw = env[name]?.trim();
  if (raw === undefined || raw === '') {
    return limits.fallback;
  }
  if (!/^\d+$/.test(raw)) {
    problems.push(`${name} must be a whole number`);
    return limits.fallback;
  }
  const value = Number(raw);
  if (value < limits.min || value > limits.max) {
    problems.push(`${name} must be between ${limits.min} and ${limits.max}`);
    return limits.fallback;
  }
  return value;
}
