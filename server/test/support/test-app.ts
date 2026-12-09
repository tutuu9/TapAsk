import type { LoggerService } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { CLOCK } from '../../src/common/clock.js';
import { APP_CONFIG, type AppConfig } from '../../src/config/app-config.js';
import { parsePresets, PRESETS } from '../../src/config/presets.js';
import { configureApp } from '../../src/configure-app.js';
import { WORD_INDEX, WordIndex } from '../../src/decode/word-index.js';
import {
  type CompletionRequest,
  LLM_CLIENT,
  type LlmClient,
} from '../../src/llm/llm-client.js';

/** Fictitious values only. */
export const TEST_TOKEN = 'test-device-token-0123456789-abcdefghijklmnop';
export const TEST_API_KEY = 'fake-provider-key-should-never-be-logged';
export const AUTH = { Authorization: `Bearer ${TEST_TOKEN}` };

export const TEST_PRESETS = parsePresets({
  presets: [
    {
      id: 'coffee',
      kind: 'question',
      label: 'Про кофе',
      prompt: 'Почему кофе горчит?',
    },
    {
      id: 'explain',
      kind: 'mode',
      label: 'Объясни проще',
      instruction: 'TEST-MODE-INSTRUCTION: объясни просто.',
    },
  ],
});

/** Small dictionary for POST /decode tests, most frequent first. */
export const TEST_WORDS = new WordIndex([
  ['co', 'to', 'jest', 'am', 'tu', 'kot'],
  ['ap', 'un', 'jęst'],
]);

export const TEST_CONFIG: AppConfig = {
  port: 0,
  deviceToken: TEST_TOKEN,
  askRateLimitPerMinute: 6,
  decodeRateLimitPerMinute: 20,
  llm: {
    providers: [
      {
        id: 'gemini',
        baseUrl: 'https://llm.invalid/v1',
        apiKey: TEST_API_KEY,
        model: 'fake-model',
      },
    ],
    attemptTimeoutMs: 4000,
    totalTimeoutMs: 9000,
    maxTokens: 512,
  },
};

/** Records requests and answers with whatever `respond` returns. */
export class FakeLlm implements LlmClient {
  readonly requests: CompletionRequest[] = [];
  respond: (request: CompletionRequest) => Promise<string> = () =>
    Promise.resolve('Тестовый ответ.');

  complete(request: CompletionRequest): Promise<string> {
    this.requests.push(request);
    return this.respond(request);
  }
}

export class FakeClock {
  now = 1_800_000_000_000;
  readonly read = (): number => this.now;
}

/** Keeps every line Nest would print, to check logs for secrets and texts. */
export class CaptureLogger implements LoggerService {
  readonly lines: string[] = [];

  log(message: unknown, ...rest: unknown[]): void {
    this.record('log', message, rest);
  }
  error(message: unknown, ...rest: unknown[]): void {
    this.record('error', message, rest);
  }
  warn(message: unknown, ...rest: unknown[]): void {
    this.record('warn', message, rest);
  }
  debug(message: unknown, ...rest: unknown[]): void {
    this.record('debug', message, rest);
  }
  verbose(message: unknown, ...rest: unknown[]): void {
    this.record('verbose', message, rest);
  }

  text(): string {
    return this.lines.join('\n');
  }

  private record(level: string, message: unknown, rest: unknown[]): void {
    this.lines.push(
      [level, message, ...rest].map((part) => stringify(part)).join(' '),
    );
  }
}

function stringify(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value instanceof Error) {
    return `${value.name}: ${value.message}\n${value.stack ?? ''}`;
  }
  return JSON.stringify(value) ?? String(value);
}

export interface TestApp {
  readonly app: NestExpressApplication;
  readonly http: App;
  readonly logger: CaptureLogger;
  readonly clock: FakeClock;
}

export interface TestAppOptions {
  readonly llm?: LlmClient;
  readonly config?: AppConfig;
  readonly presets?: ReturnType<typeof parsePresets>;
  readonly words?: WordIndex;
}

export async function createTestApp(
  options: TestAppOptions = {},
): Promise<TestApp> {
  const logger = new CaptureLogger();
  const clock = new FakeClock();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG)
    .useValue(options.config ?? TEST_CONFIG)
    .overrideProvider(PRESETS)
    .useValue(options.presets ?? TEST_PRESETS)
    .overrideProvider(WORD_INDEX)
    .useValue(options.words ?? TEST_WORDS)
    .overrideProvider(CLOCK)
    .useValue(clock.read)
    .overrideProvider(LLM_CLIENT)
    .useValue(options.llm ?? new FakeLlm())
    .setLogger(logger)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    logger,
  });
  configureApp(app);
  await app.init();
  return { app, http: app.getHttpServer(), logger, clock };
}
