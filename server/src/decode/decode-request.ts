import { ApiError } from '../http/api-error.js';

/** Positions per request: a long question typed letter by letter. */
export const MAX_SLOTS = 120;
/** The widest keypad group, PQRS and WXYZ. */
export const MAX_SLOT_LETTERS = 4;

const LETTER_SLOT = /^[a-z]{1,4}$/;

/**
 * One position of typed text: the letters it may stand for, or a word break.
 * Letters are lowercase Latin; Polish diacritics fold onto their base letter.
 */
export type Slot = string;

export interface DecodeRequest {
  /** Normalized: no space at the edges, no two spaces in a row. */
  readonly slots: readonly Slot[];
}

/** Validates the POST /decode body against the contract. */
export function parseDecodeRequest(body: unknown): DecodeRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw ApiError.invalidRequest();
  }
  const fields: Record<string, unknown> = { ...body };
  const keys = Object.keys(fields);
  if (keys.length !== 1 || keys[0] !== 'slots') {
    throw ApiError.invalidRequest();
  }
  const { slots } = fields;
  if (!Array.isArray(slots) || slots.length < 1 || slots.length > MAX_SLOTS) {
    throw ApiError.invalidRequest();
  }

  const normalized: Slot[] = [];
  for (const slot of slots as unknown[]) {
    if (slot === ' ') {
      if (normalized.length > 0 && normalized.at(-1) !== ' ') {
        normalized.push(' ');
      }
      continue;
    }
    if (typeof slot !== 'string' || !LETTER_SLOT.test(slot)) {
      throw ApiError.invalidRequest();
    }
    if (new Set(slot).size !== slot.length) {
      throw ApiError.invalidRequest();
    }
    normalized.push(slot);
  }
  if (normalized.at(-1) === ' ') {
    normalized.pop();
  }
  if (normalized.length === 0) {
    throw ApiError.invalidRequest();
  }
  return { slots: normalized };
}
