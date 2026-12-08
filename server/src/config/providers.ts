/** LLM providers the proxy knows. Base URLs are fixed here, not configurable. */
export const KNOWN_PROVIDERS = {
  gemini: {
    envPrefix: 'GEMINI',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  },
  groq: { envPrefix: 'GROQ', baseUrl: 'https://api.groq.com/openai/v1' },
  openrouter: {
    envPrefix: 'OPENROUTER',
    baseUrl: 'https://openrouter.ai/api/v1',
  },
  deepseek: { envPrefix: 'DEEPSEEK', baseUrl: 'https://api.deepseek.com' },
} as const;

export type ProviderId = keyof typeof KNOWN_PROVIDERS;

export function isProviderId(value: string): value is ProviderId {
  return Object.hasOwn(KNOWN_PROVIDERS, value);
}

export function chatCompletionsUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
}
