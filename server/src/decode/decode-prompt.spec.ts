import { buildDecodeMessages, renderPattern } from './decode-prompt.js';

describe('decode prompt', () => {
  it('renders groups in brackets and certain letters bare', () => {
    expect(renderPattern(['ghi', 'o', 'abc', 'k'])).toBe('[ghi]o[abc]k');
  });

  it('lists dictionary words and spellings for each typed word', () => {
    const [system, user] = buildDecodeMessages(
      [
        ['tuv', 'mno'],
        ['jkl', 'abc', 'jkl', 'abc'],
      ],
      [
        { words: ['to', 'un'], spellings: [] },
        { words: [], spellings: ['laka', 'kala'] },
      ],
    );
    expect(system?.role).toBe('system');
    expect(system?.content).toMatch(/English or Polish/);
    expect(system?.content).toMatch(/up to 3 different phrases/);
    expect(user).toEqual({
      role: 'user',
      content: [
        '1. [tuv][mno]: to, un',
        '2. [jkl][abc][jkl][abc]: no dictionary words; possible spellings: laka, kala',
        'The phrase has 2 words.',
      ].join('\n'),
    });
  });
});
