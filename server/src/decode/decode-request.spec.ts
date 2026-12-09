import { ApiError } from '../http/api-error.js';
import { MAX_SLOTS, parseDecodeRequest } from './decode-request.js';

function codeOf(body: unknown): string | undefined {
  try {
    parseDecodeRequest(body);
  } catch (error) {
    if (error instanceof ApiError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

describe('parseDecodeRequest', () => {
  it('accepts keypad groups, certain letters and spaces', () => {
    expect(
      parseDecodeRequest({ slots: ['wxyz', 'ghi', 'wxyz', ' ', 'i', 'pqrs'] }),
    ).toEqual({ slots: ['wxyz', 'ghi', 'wxyz', ' ', 'i', 'pqrs'] });
  });

  it('drops spaces at the edges and merges repeated spaces', () => {
    expect(
      parseDecodeRequest({ slots: [' ', 'abc', ' ', ' ', 'def', ' '] }),
    ).toEqual({ slots: ['abc', ' ', 'def'] });
  });

  it(`accepts ${MAX_SLOTS} positions and rejects one more`, () => {
    const slots = Array.from({ length: MAX_SLOTS }, () => 'abc');
    expect(codeOf({ slots })).toBeUndefined();
    expect(codeOf({ slots: [...slots, 'abc'] })).toBe('INVALID_REQUEST');
  });

  it.each([
    ['a non-object body', 'abc'],
    ['an array body', [['abc']]],
    ['null', null],
    ['no slots', {}],
    ['an extra field', { slots: ['abc'], prompt: 'x' }],
    ['slots that are not an array', { slots: 'abc' }],
    ['an empty list', { slots: [] }],
    ['only spaces', { slots: [' ', ' '] }],
    ['a number', { slots: [1] }],
    ['an empty slot', { slots: [''] }],
    ['five letters', { slots: ['abcde'] }],
    ['uppercase', { slots: ['ABC'] }],
    ['a Polish letter', { slots: ['ą'] }],
    ['a digit', { slots: ['1'] }],
    ['a repeated letter', { slots: ['aab'] }],
    ['two spaces in one slot', { slots: ['  '] }],
  ])('rejects %s', (_case, body) => {
    expect(codeOf(body)).toBe('INVALID_REQUEST');
  });
});
