import { ApiError } from '../http/api-error.js';
import { parseAskRequest } from './ask-request.js';

function codeOf(body: unknown): string | undefined {
  try {
    parseAskRequest(body);
  } catch (error) {
    if (error instanceof ApiError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

describe('parseAskRequest', () => {
  it('trims the prompt and keeps the preset id', () => {
    expect(
      parseAskRequest({ prompt: '  Почему небо голубое?\n', presetId: 'x' }),
    ).toEqual({
      prompt: 'Почему небо голубое?',
      presetId: 'x',
    });
    expect(parseAskRequest({ prompt: 'Вопрос' })).toEqual({ prompt: 'Вопрос' });
  });

  it('accepts exactly 400 code points', () => {
    expect(parseAskRequest({ prompt: '😀'.repeat(400) }).prompt).toHaveLength(
      800,
    );
  });

  it.each([
    ['null', null],
    ['an array', [{ prompt: 'x' }]],
    ['a string', 'x'],
    ['no prompt', {}],
    ['a null prompt', { prompt: null }],
    ['a numeric prompt', { prompt: 1 }],
    ['an empty prompt', { prompt: '' }],
    ['a whitespace prompt', { prompt: ' \n\t ' }],
    ['401 code points', { prompt: '😀'.repeat(401) }],
    ['a null preset id', { prompt: 'x', presetId: null }],
    ['a numeric preset id', { prompt: 'x', presetId: 1 }],
    ['an unknown field', { prompt: 'x', mode: 'y' }],
    ['a __proto__ field', JSON.parse('{"prompt":"x","__proto__":{}}')],
  ])('rejects %s as INVALID_REQUEST', (_case, body) => {
    expect(codeOf(body)).toBe('INVALID_REQUEST');
  });
});
