import { SpellingModel } from './spelling-model.js';

describe('SpellingModel', () => {
  const model = new SpellingModel([
    'kot',
    'koty',
    'kotek',
    'kraków',
    'krakowa',
    'krowa',
    'woda',
    'wody',
  ]);

  it('ranks letter runs seen in the words first', () => {
    // k from jkl, o from mno, t from tuv, a from abc: "kota" is unseen.
    expect(model.spell(['jkl', 'mno', 'tuv', 'abc'], 1)).toEqual(['kota']);
  });

  it('returns only strings that fit the positions', () => {
    const slots = ['jkl', 'pqrs', 'abc'];
    const spelled = model.spell(slots, 10);
    expect(spelled.length).toBeGreaterThan(0);
    for (const text of spelled) {
      expect(text).toHaveLength(3);
      Array.from(text).forEach((char, i) => {
        expect(slots[i]).toContain(char);
      });
    }
  });

  it('keeps the limit and does not repeat strings', () => {
    const spelled = model.spell(['abc', 'abc'], 5);
    expect(spelled).toHaveLength(5);
    expect(new Set(spelled).size).toBe(5);
  });
});
