import type { Slot } from './decode-request.js';

/** Candidates returned to the watch. */
export const MAX_CANDIDATES = 3;

const LIST_MARKER = /^(?:[-*•]|\d+[.)])\s+/u;
const PUNCTUATION = /[\p{P}\p{S}]/gu;
const COMBINING_MARKS = /\p{M}/gu;

/**
 * Lowercase text reduced to what the keypad can express: diacritics fold onto
 * the base letter (ą → a, ł → l), punctuation is dropped, spaces collapse.
 */
export function foldForKeypad(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replaceAll('ł', 'l')
    .replace(PUNCTUATION, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

/** True when every letter of the text is allowed at its position. */
export function matchesSlots(text: string, slots: readonly Slot[]): boolean {
  const chars = Array.from(foldForKeypad(text));
  if (chars.length !== slots.length) {
    return false;
  }
  return chars.every((char, index) => {
    const slot = slots[index] ?? '';
    return slot === ' ' ? char === ' ' : char !== ' ' && slot.includes(char);
  });
}

/**
 * Picks model lines that fit the typed slots, in the model's order, without
 * duplicates. Lines that do not fit are dropped: the model may not invent text.
 */
export function pickCandidates(
  answer: string,
  slots: readonly Slot[],
): string[] {
  const picked: string[] = [];
  const seen = new Set<string>();
  for (const rawLine of answer.split('\n')) {
    const line = rawLine
      .trim()
      .replace(LIST_MARKER, '')
      .replace(/^["'«„“]+|["'»”]+$/gu, '')
      .trim();
    const key = foldForKeypad(line);
    if (line === '' || seen.has(key) || !matchesSlots(line, slots)) {
      continue;
    }
    seen.add(key);
    picked.push(line);
    if (picked.length === MAX_CANDIDATES) {
      break;
    }
  }
  return picked;
}
