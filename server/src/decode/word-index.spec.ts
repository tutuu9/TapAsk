import { ConfigError } from '../config/config-error.js';
import { foldForKeypad } from './decode-match.js';
import {
  loadWordIndex,
  MAX_SPELLINGS,
  MAX_WORD_OPTIONS,
  splitWords,
  WordIndex,
} from './word-index.js';

const KEYPAD = ['abc', 'def', 'ghi', 'jkl', 'mno', 'pqrs', 'tuv', 'wxyz'];

/** Keypad groups of a word, as the watch sends them. */
function typed(text: string): string[] {
  return Array.from(foldForKeypad(text)).map((char) =>
    char === ' ' ? ' ' : (KEYPAD.find((group) => group.includes(char)) ?? ''),
  );
}

describe('WordIndex', () => {
  const index = new WordIndex([
    ['the', 'tie', 'vie', 'good', 'home', 'gone'],
    ['nie', 'gońę', 'łąka', 'tid', 'kot'],
  ]);

  it('finds words that fit, most frequent first across languages', () => {
    // "tid" is third in its list, after "vie" in the other one.
    expect(index.lookup(typed('the'))).toEqual(['the', 'tie', 'vie', 'tid']);
    expect(index.lookup(typed('nie'))).toEqual(['nie']);
    // "gońę" folds to "gone", which fits the keys of "good".
    expect(index.lookup(typed('good'))).toEqual([
      'gońę',
      'good',
      'home',
      'gone',
    ]);
  });

  it('matches Polish words by their base letters', () => {
    expect(index.lookup(typed('laka'))).toEqual(['łąka']);
  });

  it('respects certain letters and the limit', () => {
    expect(index.lookup(['t', 'ghi', 'def'])).toEqual(['the', 'tie', 'tid']);
    expect(index.lookup(typed('the'), 2)).toEqual(['the', 'tie']);
  });

  it('adds spellings only when the dictionary offers few words', () => {
    expect(index.options(typed('the'))).toEqual({
      words: ['the', 'tie', 'vie', 'tid'],
      spellings: [],
    });
    const unknown = index.options(typed('kat'));
    expect(unknown.words).toEqual([]);
    expect(unknown.spellings.length).toBeGreaterThan(0);
    expect(unknown.spellings.length).toBeLessThanOrEqual(MAX_SPELLINGS);
  });

  it('never repeats a dictionary word among the spellings', () => {
    const found = index.options(typed('kot'));
    expect(found.words).toEqual(['kot']);
    expect(found.spellings).not.toContain('kot');
  });
});

describe('splitWords', () => {
  it('splits at spaces', () => {
    expect(splitWords(['abc', ' ', 'def', 'ghi'])).toEqual([
      ['abc'],
      ['def', 'ghi'],
    ]);
  });
});

describe('loadWordIndex', () => {
  const index = loadWordIndex();

  it('loads the bundled English and Polish lists', () => {
    expect(index.lookup(typed('why'))).toContain('why');
    expect(index.lookup(typed('jest'))).toContain('jest');
    expect(index.lookup(typed('wygrał'))).toContain('wygrał');
    expect(index.lookup(typed('the')).length).toBeLessThanOrEqual(
      MAX_WORD_OPTIONS,
    );
  });

  it('spells a name that is not in the lists', () => {
    expect(index.lookup(typed('kopernik'))).toEqual([]);
    expect(index.options(typed('kopernik')).spellings).toContain('kopernik');
  });

  it('reports a missing directory without its path contents', () => {
    expect(() => loadWordIndex('/nonexistent-dir')).toThrow(ConfigError);
  });
});
