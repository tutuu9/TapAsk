import { codePointLength, jsonByteLength } from '../common/text.js';
import { normalizeAnswer } from './normalize-answer.js';

describe('normalizeAnswer', () => {
  it('keeps plain text and meaningful line breaks', () => {
    const text = 'Короткие волны рассеиваются сильнее.\nПоэтому небо синее.';
    expect(normalizeAnswer(text)).toBe(text);
  });

  it('converts CRLF and CR to LF and collapses blank lines', () => {
    expect(normalizeAnswer('a\r\nb\rc\n\n\n\nd')).toBe('a\nb\nc\n\nd');
  });

  it('removes control and bidi characters but keeps emoji joiners', () => {
    expect(normalizeAnswer('a\u0000b\u0007c‮d﻿e\u0085')).toBe('abcde');
    expect(normalizeAnswer('\u{1F468}‍\u{1F469}')).toBe('\u{1F468}‍\u{1F469}');
  });

  it('strips Markdown and keeps its text', () => {
    const markdown = [
      '## Ответ',
      '**Жирный** и *курсив*, `код` и [ссылка](https://example.com).',
      '> цитата',
      '* пункт',
      '---',
      '```js',
      'x = 1',
      '```',
    ].join('\n');
    expect(normalizeAnswer(markdown)).toBe(
      'Ответ\nЖирный и курсив, код и ссылка.\nцитата\n- пункт\n\nx = 1',
    );
  });

  it('removes unpaired bold markers', () => {
    expect(normalizeAnswer('**Ответ обрезан на полусло')).toBe(
      'Ответ обрезан на полусло',
    );
    expect(normalizeAnswer('**слово слово **')).toBe('слово слово');
  });

  it('removes spaces left before punctuation', () => {
    expect(normalizeAnswer('Прошёл в 2022 году . Финал , да !')).toBe(
      'Прошёл в 2022 году. Финал, да!',
    );
    expect(normalizeAnswer('Версия .NET и время 10 :30')).toBe(
      'Версия .NET и время 10 :30',
    );
  });

  it('leaves snake_case and arithmetic alone', () => {
    expect(normalizeAnswer('snake_case_name и 2 * 3 * 4')).toBe(
      'snake_case_name и 2 * 3 * 4',
    );
  });

  it('returns an empty string when nothing is left', () => {
    expect(normalizeAnswer(' \n```\n```\n\u0000 ')).toBe('');
  });

  it('truncates to 400 code points including the ellipsis', () => {
    const answer = normalizeAnswer('я'.repeat(450));
    expect(codePointLength(answer)).toBe(400);
    expect(answer.endsWith('…')).toBe(true);
  });

  it('does not split surrogate pairs or grapheme clusters', () => {
    const answer = normalizeAnswer('👍🏽'.repeat(300));
    expect(codePointLength(answer)).toBeLessThanOrEqual(400);
    expect(answer.endsWith('👍🏽…')).toBe(true);
    expect(answer.isWellFormed()).toBe(true);
  });

  it('keeps the JSON response within 2048 bytes', () => {
    const answer = normalizeAnswer('"\\'.repeat(300));
    expect(jsonByteLength({ answer })).toBeLessThanOrEqual(2048);
    expect(codePointLength(answer)).toBeLessThanOrEqual(400);
  });

  it('is idempotent', () => {
    const once = normalizeAnswer(`**${'слово '.repeat(100)}**`);
    expect(normalizeAnswer(once)).toBe(once);
  });
});
