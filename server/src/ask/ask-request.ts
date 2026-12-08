import { codePointLength } from '../common/text.js';
import { ApiError } from '../http/api-error.js';

export const MAX_PROMPT_CODE_POINTS = 400;

export interface AskRequest {
  /** Prompt with edge whitespace removed. */
  readonly prompt: string;
  readonly presetId?: string;
}

const ALLOWED_FIELDS = new Set(['prompt', 'presetId']);

/** Validates the POST /ask body against the contract. */
export function parseAskRequest(body: unknown): AskRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw ApiError.invalidRequest();
  }
  const fields: Record<string, unknown> = { ...body };
  if (Object.keys(fields).some((key) => !ALLOWED_FIELDS.has(key))) {
    throw ApiError.invalidRequest();
  }

  const { prompt, presetId } = fields;
  if (typeof prompt !== 'string') {
    throw ApiError.invalidRequest();
  }
  const trimmed = prompt.trim();
  const length = codePointLength(trimmed);
  if (length < 1 || length > MAX_PROMPT_CODE_POINTS) {
    throw ApiError.invalidRequest();
  }

  if (!Object.hasOwn(fields, 'presetId')) {
    return { prompt: trimmed };
  }
  if (typeof presetId !== 'string') {
    throw ApiError.invalidRequest();
  }
  return { prompt: trimmed, presetId };
}
