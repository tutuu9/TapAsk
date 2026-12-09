export const LLM_CLIENT = Symbol('LLM_CLIENT');

export interface ChatMessage {
  readonly role: 'system' | 'user';
  readonly content: string;
}

export interface CompletionRequest {
  readonly messages: readonly ChatMessage[];
  /** Correlates provider log lines with the access log. */
  readonly requestId: string;
  /** Drops provider tools such as web search, for quick text-only tasks. */
  readonly withoutTools?: boolean;
}

/** Returns a normalized answer or throws {@link LlmUnavailableError}. */
export interface LlmClient {
  complete(request: CompletionRequest): Promise<string>;
}

export type LlmFailure = 'timeout' | 'unavailable';

/** No provider gave a usable answer; `reason` selects 504 or 503. */
export class LlmUnavailableError extends Error {
  constructor(readonly reason: LlmFailure) {
    super(`LLM ${reason}`);
    this.name = 'LlmUnavailableError';
  }
}
