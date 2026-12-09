import {
  foldForKeypad,
  matchesSlots,
  MAX_CANDIDATES,
  pickCandidates,
} from './decode-match.js';

// "why is the sky blue" on the classic phone keypad.
const SKY = [
  'wxyz',
  'ghi',
  'wxyz',
  ' ',
  'ghi',
  'pqrs',
  ' ',
  'tuv',
  'ghi',
  'def',
  ' ',
  'pqrs',
  'jkl',
  'wxyz',
  ' ',
  'abc',
  'jkl',
  'tuv',
  'def',
];

describe('foldForKeypad', () => {
  it('folds Polish letters, case and punctuation', () => {
    expect(foldForKeypad('Dlaczego  niebo jest „błękitne”?')).toBe(
      'dlaczego niebo jest blekitne',
    );
    expect(foldForKeypad('Żółć, źródło, ŁÓDŹ!')).toBe('zolc zrodlo lodz');
  });

  it('removes apostrophes inside words', () => {
    expect(foldForKeypad("Don't")).toBe('dont');
  });
});

describe('matchesSlots', () => {
  it('accepts text whose letters fit every position', () => {
    expect(matchesSlots('Why is the sky blue?', SKY)).toBe(true);
  });

  it.each([
    ['a letter outside its group', 'Why is the sky glue?'],
    ['a missing word', 'Why is the sky'],
    ['an extra word', 'Why is the sky blue today?'],
    ['a moved space', 'Whyis the sky blue?'],
    ['a digit', 'Why is the sky 8lue?'],
  ])('rejects %s', (_case, text) => {
    expect(matchesSlots(text, SKY)).toBe(false);
  });

  it('matches Polish diacritics against base letters', () => {
    // "łąka": l from jkl, a from abc, k from jkl, a from abc.
    expect(matchesSlots('Łąka', ['jkl', 'abc', 'jkl', 'abc'])).toBe(true);
  });

  it('respects certain letters', () => {
    expect(matchesSlots('ok', ['o', 'k'])).toBe(true);
    expect(matchesSlots('ol', ['o', 'k'])).toBe(false);
  });
});

describe('pickCandidates', () => {
  it('keeps fitting lines in order and drops the rest', () => {
    const answer = [
      '1. Why is the sky blue?',
      'Here are some options:',
      '- Why is the sky glue?',
      '"Why is the sky blue"',
    ].join('\n');
    expect(pickCandidates(answer, SKY)).toEqual(['Why is the sky blue?']);
  });

  it(`returns at most ${MAX_CANDIDATES} distinct candidates`, () => {
    const slots = ['ghi', 'mno'];
    const answer = ['go', 'in', 'Go!', 'im', 'hm', 'io'].join('\n');
    expect(pickCandidates(answer, slots)).toEqual(['go', 'in', 'im']);
  });

  it('returns nothing when no line fits', () => {
    expect(pickCandidates('I could not decode this.', SKY)).toEqual([]);
  });
});
