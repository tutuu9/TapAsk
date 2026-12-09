import type { ProviderSettings } from '../config/app-config.js';
import { chatCompletionsUrl, type ProviderId } from '../config/providers.js';
import type { ChatMessage } from './llm-client.js';
import { normalizeAnswer } from './normalize-answer.js';

export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export type FailureCategory =
  | 'timeout'
  | 'network'
  | 'rate_limited'
  | 'server_error'
  | 'client_error'
  | 'invalid_response'
  | 'empty_answer';

export type AttemptOutcome =
  | { readonly ok: true; readonly answer: string; readonly status: number }
  | {
      readonly ok: false;
      readonly category: FailureCategory;
      readonly status?: number;
    };

/** Failures after which the next provider may get the same question. */
export const RETRYABLE_FAILURES: ReadonlySet<FailureCategory> = new Set([
  'timeout',
  'network',
  'rate_limited',
  'server_error',
  'invalid_response',
  'empty_answer',
]);

export interface AttemptOptions {
  /** Leaves `tools` out of the provider-specific body fields. */
  readonly withoutTools?: boolean;
}

/** One provider that the fallback chain can try once. */
export interface ProviderAttempter {
  readonly id: ProviderId;
  attempt(
    messages: readonly ChatMessage[],
    timeoutMs: number,
    options?: AttemptOptions,
  ): Promise<AttemptOutcome>;
}

/**
 * Non-streaming OpenAI-compatible Chat Completions call. The call is aborted
 * when `timeoutMs` passes, including while the body is being read. Error
 * bodies are discarded unread.
 */
export class OpenAiCompatibleProvider implements ProviderAttempter {
  readonly id: ProviderId;
  private readonly url: string;

  constructor(
    private readonly settings: ProviderSettings,
    private readonly maxTokens: number,
    private readonly fetchFn: FetchFn = (url, init) => fetch(url, init),
  ) {
    this.id = settings.id;
    this.url = chatCompletionsUrl(settings.baseUrl);
  }

  async attempt(
    messages: readonly ChatMessage[],
    timeoutMs: number,
    options: AttemptOptions = {},
  ): Promise<AttemptOutcome> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await this.fetchFn(this.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.settings.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          ...this.extraBody(options),
          model: this.settings.model,
          messages,
          max_tokens: this.maxTokens,
          stream: false,
        }),
        redirect: 'error',
        signal: controller.signal,
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        return {
          ok: false,
          category: categoryForStatus(response.status),
          status: response.status,
        };
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return controller.signal.aborted
          ? { ok: false, category: 'timeout', status: response.status }
          : {
              ok: false,
              category: 'invalid_response',
              status: response.status,
            };
      }
      const content = extractContent(payload);
      if (content === undefined) {
        return {
          ok: false,
          category: 'invalid_response',
          status: response.status,
        };
      }
      const answer = normalizeAnswer(content);
      return answer === ''
        ? { ok: false, category: 'empty_answer', status: response.status }
        : { ok: true, answer, status: response.status };
    } catch {
      return {
        ok: false,
        category: controller.signal.aborted ? 'timeout' : 'network',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private extraBody(
    options: AttemptOptions,
  ): Readonly<Record<string, unknown>> | undefined {
    const extra = this.settings.extraBody;
    return extra !== undefined && options.withoutTools === true
      ? withoutKey(extra, 'tools')
      : extra;
  }
}

function withoutKey(
  body: Readonly<Record<string, unknown>>,
  key: string,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(body).filter(([name]) => name !== key),
  );
}

function categoryForStatus(status: number): FailureCategory {
  if (status === 429) {
    return 'rate_limited';
  }
  return status >= 500 ? 'server_error' : 'client_error';
}

/** `choices[0].message.content` as a string or as a list of text parts. */
function extractContent(payload: unknown): string | undefined {
  const choices = field(payload, 'choices');
  const first: unknown = Array.isArray(choices) ? choices[0] : undefined;
  const content = field(field(first, 'message'), 'content');
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    const texts = content
      .map((part) => field(part, 'text'))
      .filter((text): text is string => typeof text === 'string');
    return texts.length > 0 ? texts.join('') : undefined;
  }
  return undefined;
}

function field(value: unknown, key: string): unknown {
  if (
    typeof value !== 'object' ||
    value === null ||
    !Object.hasOwn(value, key)
  ) {
    return undefined;
  }
  return (value as Record<string, unknown>)[key];
}
