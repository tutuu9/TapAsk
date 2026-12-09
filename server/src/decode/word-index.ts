import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError } from '../config/config-error.js';
import { foldForKeypad } from './decode-match.js';
import type { Slot } from './decode-request.js';
import { SpellingModel } from './spelling-model.js';

export const WORD_INDEX = Symbol('WORD_INDEX');

export const DEFAULT_WORDS_DIR = fileURLToPath(
  new URL('../../config/words/', import.meta.url),
);
/** One word per line, most frequent first. See config/words/README.md. */
export const WORD_LIST_FILES = ['en.txt', 'pl.txt'] as const;

/** Dictionary words offered to the model for one typed word. */
export const MAX_WORD_OPTIONS = 8;
/** Below this many dictionary words, spellings of unknown words are added. */
export const FEW_WORD_OPTIONS = 3;
/** Spellings offered for a word that may not be in the dictionary. */
export const MAX_SPELLINGS = 6;

const KEYPAD_LETTERS = /^[a-z]+$/;

interface Entry {
  readonly word: string;
  readonly folded: string;
  /** Position in its frequency list; lists of both languages interleave. */
  readonly rank: number;
}

/** What the dictionary offers for one typed word. */
export interface WordOptions {
  /** Dictionary words, most frequent first. */
  readonly words: readonly string[];
  /** Likely spellings of a word missing from the dictionary. */
  readonly spellings: readonly string[];
}

/** Looks up dictionary words by the letters allowed at each position. */
export class WordIndex {
  private readonly byLength = new Map<number, Entry[]>();
  private readonly spelling: SpellingModel;

  /** Each list is in frequency order, most frequent first. */
  constructor(lists: readonly (readonly string[])[]) {
    const best = new Map<string, Entry>();
    for (const list of lists) {
      list.forEach((line, rank) => {
        const word = line.trim().toLowerCase();
        const folded = foldForKeypad(word);
        if (word === '' || !KEYPAD_LETTERS.test(folded)) {
          return;
        }
        const known = best.get(word);
        if (known === undefined || rank < known.rank) {
          best.set(word, { word, folded, rank });
        }
      });
    }
    for (const entry of best.values()) {
      const group = this.byLength.get(entry.folded.length) ?? [];
      group.push(entry);
      this.byLength.set(entry.folded.length, group);
    }
    for (const group of this.byLength.values()) {
      group.sort((a, b) => a.rank - b.rank);
    }
    this.spelling = new SpellingModel(
      new Set([...best.values()].map((entry) => entry.folded)),
    );
  }

  /**
   * Dictionary words for one typed word and, when there are few of them,
   * likely spellings of a name or rare word that the dictionary lacks.
   */
  options(word: readonly Slot[]): WordOptions {
    const words = this.lookup(word);
    if (words.length >= FEW_WORD_OPTIONS) {
      return { words, spellings: [] };
    }
    const known = new Set(words.map((found) => foldForKeypad(found)));
    const spellings = this.spelling
      .spell(word, MAX_SPELLINGS + known.size)
      .filter((text) => !known.has(text))
      .slice(0, MAX_SPELLINGS);
    return { words, spellings };
  }

  /** Most frequent words whose letters fit the positions of one word. */
  lookup(word: readonly Slot[], limit = MAX_WORD_OPTIONS): string[] {
    const found: string[] = [];
    for (const entry of this.byLength.get(word.length) ?? []) {
      if (fits(entry.folded, word)) {
        found.push(entry.word);
        if (found.length === limit) {
          break;
        }
      }
    }
    return found;
  }
}

function fits(folded: string, word: readonly Slot[]): boolean {
  for (let i = 0; i < word.length; i += 1) {
    if (!(word[i] ?? '').includes(folded.charAt(i))) {
      return false;
    }
  }
  return true;
}

/** Splits normalized slots into words at the space positions. */
export function splitWords(slots: readonly Slot[]): Slot[][] {
  const words: Slot[][] = [[]];
  for (const slot of slots) {
    if (slot === ' ') {
      words.push([]);
    } else {
      words.at(-1)?.push(slot);
    }
  }
  return words;
}

export function loadWordIndex(dir: string = DEFAULT_WORDS_DIR): WordIndex {
  const lists = WORD_LIST_FILES.map((file) => {
    try {
      return readFileSync(join(dir, file), 'utf8').split('\n');
    } catch {
      throw new ConfigError([`word list ${file} could not be read`]);
    }
  });
  return new WordIndex(lists);
}
