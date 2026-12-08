import type { AppConfig } from '../config/app-config.js';
import { type LlmClient, LlmUnavailableError } from './llm-client.js';

/** Placeholder until the provider chain lands: every call reports 503. */
export function createLlmClient(_config: AppConfig): LlmClient {
  return {
    complete: () => Promise.reject(new LlmUnavailableError('unavailable')),
  };
}
