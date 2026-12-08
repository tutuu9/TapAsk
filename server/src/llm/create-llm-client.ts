import type { AppConfig } from '../config/app-config.js';
import { FallbackLlmClient } from './fallback-llm.client.js';
import type { LlmClient } from './llm-client.js';
import {
  type FetchFn,
  OpenAiCompatibleProvider,
} from './openai-compatible.provider.js';

/** Provider chain in the order of LLM_PROVIDER_ORDER. */
export function createLlmClient(
  config: AppConfig,
  fetchFn?: FetchFn,
): LlmClient {
  const { providers, maxTokens, attemptTimeoutMs, totalTimeoutMs } = config.llm;
  return new FallbackLlmClient(
    providers.map(
      (settings) => new OpenAiCompatibleProvider(settings, maxTokens, fetchFn),
    ),
    { attemptTimeoutMs, totalTimeoutMs },
  );
}
