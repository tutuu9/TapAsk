import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../common/clock.js';
import { PRESETS, type Preset } from '../config/presets.js';
import { ApiError } from '../http/api-error.js';
import {
  LLM_CLIENT,
  type LlmClient,
  LlmUnavailableError,
} from '../llm/llm-client.js';
import { normalizeAnswer } from '../llm/normalize-answer.js';
import { buildMessages } from '../llm/prompt.js';
import { AskRateLimiter } from './ask-rate-limiter.js';
import type { AskRequest } from './ask-request.js';

/** The MVP has one device token, so all accepted requests share one bucket. */
const DEVICE_RATE_KEY = 'device';

@Injectable()
export class AskService {
  private readonly presetsById: ReadonlyMap<string, Preset>;

  constructor(
    @Inject(PRESETS) presets: readonly Preset[],
    @Inject(LLM_CLIENT) private readonly llm: LlmClient,
    @Inject(AskRateLimiter) private readonly rateLimiter: AskRateLimiter,
    @Inject(CLOCK) private readonly now: Clock,
  ) {
    this.presetsById = new Map(presets.map((preset) => [preset.id, preset]));
  }

  async ask(request: AskRequest, requestId: string): Promise<string> {
    const messages = this.messagesFor(request);
    this.rateLimiter.consume(DEVICE_RATE_KEY);

    let raw: string;
    try {
      raw = await this.llm.complete({ messages, requestId });
    } catch (error) {
      if (error instanceof LlmUnavailableError) {
        throw error.reason === 'timeout'
          ? ApiError.upstreamTimeout()
          : ApiError.upstreamUnavailable();
      }
      throw error;
    }
    // Limits apply to the final text whatever the client returned.
    const answer = normalizeAnswer(raw);
    if (answer === '') {
      throw ApiError.upstreamUnavailable();
    }
    return answer;
  }

  private messagesFor(request: AskRequest): ReturnType<typeof buildMessages> {
    if (request.presetId === undefined) {
      return this.build(request.prompt);
    }
    const preset = this.presetsById.get(request.presetId);
    if (preset === undefined) {
      throw ApiError.invalidPreset();
    }
    if (preset.kind === 'mode') {
      return this.build(request.prompt, preset.instruction);
    }
    // A ready question must match the current text, otherwise the list is stale.
    if (request.prompt !== preset.prompt.trim()) {
      throw ApiError.invalidPreset();
    }
    return this.build(preset.prompt);
  }

  private build(
    userText: string,
    modeInstruction?: string,
  ): ReturnType<typeof buildMessages> {
    return buildMessages({ userText, modeInstruction, now: this.now() });
  }
}
