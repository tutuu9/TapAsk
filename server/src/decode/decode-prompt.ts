import type { ChatMessage } from '../llm/llm-client.js';
import { MAX_CANDIDATES } from './decode-match.js';
import type { Slot } from './decode-request.js';
import type { WordOptions } from './word-index.js';

export const DECODE_INSTRUCTION = [
  'You turn text typed on a smartwatch keypad into the phrase the person meant.',
  'The language is English or Polish.',
  'For every word position you get its letter pattern and dictionary words that fit it, most frequent first.',
  'Pick one word per position so that the whole phrase makes sense. It is usually a short question or request to an AI assistant.',
  'Prefer the listed words. Only if none of them makes sense, use another word that fits the pattern:',
  'square brackets list the letters allowed at one position, a bare letter is certain,',
  'and Polish letters count as their base letter (ą=a, ć=c, ę=e, ł=l, ń=n, ó=o, ś=s, ź=z, ż=z).',
  'A word with few or no dictionary words may be a name or a rare word: then also consider the listed possible spellings, and never drop the word.',
  'Keep the number of words and the length of each word.',
  `Return up to ${MAX_CANDIDATES} different phrases, most likely first, one per line, without numbering, quotes or comments.`,
  'Use normal capitalization and Polish diacritics. You may end a phrase with a question mark.',
].join(' ');

/** `[ghi][mno]k`: one bracket group per position, bare certain letters. */
export function renderPattern(word: readonly Slot[]): string {
  return word.map((slot) => (slot.length === 1 ? slot : `[${slot}]`)).join('');
}

/** One numbered line per typed word with its pattern and dictionary words. */
export function buildDecodeMessages(
  words: readonly (readonly Slot[])[],
  options: readonly WordOptions[],
): ChatMessage[] {
  const lines = words.map((word, index) => {
    const found = options[index] ?? { words: [], spellings: [] };
    const parts = [
      found.words.length > 0 ? found.words.join(', ') : 'no dictionary words',
    ];
    if (found.spellings.length > 0) {
      parts.push(`possible spellings: ${found.spellings.join(', ')}`);
    }
    return `${index + 1}. ${renderPattern(word)}: ${parts.join('; ')}`;
  });
  return [
    { role: 'system', content: DECODE_INSTRUCTION },
    {
      role: 'user',
      content: `${lines.join('\n')}\nThe phrase has ${words.length} words.`,
    },
  ];
}
