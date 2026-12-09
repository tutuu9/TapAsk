import { Inject, Injectable } from '@nestjs/common';
import { AskRateLimiter } from '../ask/ask-rate-limiter.js';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import {
  LLM_CLIENT,
  type LlmClient,
  LlmUnavailableError,
} from '../llm/llm-client.js';
import {
  foldForKeypad,
  MAX_CANDIDATES,
  pickCandidates,
} from './decode-match.js';
import { buildDecodeMessages } from './decode-prompt.js';
import type { DecodeRequest } from './decode-request.js';
import { splitWords, WORD_INDEX, type WordIndex } from './word-index.js';

/** Separate bucket: decoding a question should not use up POST /ask. */
const DECODE_RATE_KEY = 'device-decode';

/**
 * The dictionary finds the words that fit each typed word; the model picks a
 * phrase from them. Model lines are checked against the typed letters. The
 * most frequent dictionary word or the likeliest spelling of each word forms
 * a fallback that is added last and used alone when the model fails.
 */
@Injectable()
export class DecodeService {
  private readonly limit: number;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    @Inject(LLM_CLIENT) private readonly llm: LlmClient,
    @Inject(WORD_INDEX) private readonly words: WordIndex,
    @Inject(AskRateLimiter) private readonly rateLimiter: AskRateLimiter,
  ) {
    this.limit = config.decodeRateLimitPerMinute;
  }

  async decode(request: DecodeRequest, requestId: string): Promise<string[]> {
    this.rateLimiter.consume(DECODE_RATE_KEY, this.limit);

    const words = splitWords(request.slots);
    const options = words.map((word) => this.words.options(word));
    const fallback = words
      .map(
        (word, index) =>
          options[index]?.words[0] ??
          options[index]?.spellings[0] ??
          word.map((slot) => slot.charAt(0)).join(''),
      )
      .join(' ');

    let candidates: string[] = [];
    try {
      const raw = await this.llm.complete({
        messages: buildDecodeMessages(words, options),
        requestId,
        withoutTools: true,
      });
      candidates = pickCandidates(raw, request.slots);
    } catch (error) {
      if (!(error instanceof LlmUnavailableError)) {
        throw error;
      }
      // The dictionary fallback below still gives the person something to send.
    }

    const folded = foldForKeypad(fallback);
    if (
      candidates.length < MAX_CANDIDATES &&
      !candidates.some((text) => foldForKeypad(text) === folded)
    ) {
      candidates.push(fallback);
    }
    return candidates;
  }
}
