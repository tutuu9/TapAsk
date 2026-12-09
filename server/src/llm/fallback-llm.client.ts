import { Logger } from '@nestjs/common';
import { type Clock, systemClock } from '../common/clock.js';
import {
  type CompletionRequest,
  type LlmClient,
  type LlmFailure,
  LlmUnavailableError,
} from './llm-client.js';
import {
  type ProviderAttempter,
  RETRYABLE_FAILURES,
} from './openai-compatible.provider.js';

export interface ChainTimeouts {
  readonly attemptTimeoutMs: number;
  readonly totalTimeoutMs: number;
}

/**
 * Tries providers in the configured order, each at most once, within one
 * total deadline. A retryable failure moves on to the next provider, any
 * other 4xx ends the chain, a usable answer stops it.
 */
export class FallbackLlmClient implements LlmClient {
  private readonly logger = new Logger('Llm');

  constructor(
    private readonly providers: readonly ProviderAttempter[],
    private readonly timeouts: ChainTimeouts,
    private readonly now: Clock = systemClock,
  ) {}

  async complete({
    messages,
    requestId,
    withoutTools,
  }: CompletionRequest): Promise<string> {
    const deadline = this.now() + this.timeouts.totalTimeoutMs;
    let failure: LlmFailure = 'unavailable';

    for (const provider of this.providers) {
      const remaining = deadline - this.now();
      if (remaining <= 0) {
        failure = 'timeout';
        break;
      }
      const started = this.now();
      const outcome = await provider.attempt(
        messages,
        Math.min(this.timeouts.attemptTimeoutMs, remaining),
        { withoutTools },
      );
      const line =
        `provider=${provider.id} outcome=${outcome.ok ? 'ok' : outcome.category} ` +
        `status=${outcome.status ?? '-'} ${this.now() - started}ms id=${requestId}`;
      if (outcome.ok) {
        this.logger.log(line);
        return outcome.answer;
      }
      this.logger.warn(line);
      if (!RETRYABLE_FAILURES.has(outcome.category)) {
        failure = 'unavailable';
        break;
      }
      failure = outcome.category === 'timeout' ? 'timeout' : 'unavailable';
    }
    if (failure !== 'timeout' && deadline - this.now() <= 0) {
      failure = 'timeout';
    }
    throw new LlmUnavailableError(failure);
  }
}
