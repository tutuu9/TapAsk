import { codePointLength, jsonByteLength } from '../common/text.js';

export const MAX_ANSWER_CODE_POINTS = 400;
export const MAX_ANSWER_RESPONSE_BYTES = 2048;
const ELLIPSIS = '…';

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * Turns model output into plain text for the watch: LF line breaks, no
 * Markdown or control characters, at most 400 code points including the
 * ellipsis, and a compact `{"answer": ...}` of at most 2048 UTF-8 bytes.
 * Returns an empty string when nothing usable is left.
 */
export function normalizeAnswer(raw: string): string {
  const text = collapseWhitespace(stripMarkdown(stripControlCharacters(raw)));
  return fitLimits(text);
}

function stripControlCharacters(text: string): string {
  return (
    text
      .replace(/\r\n?/g, '\n')
      .replace(/\t/g, ' ')
      // Other C0/C1 controls, bidi overrides and isolates, BOM. Matching
      // control characters is the point here.
      // oxlint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F‪-‮⁦-⁩﻿]/g, '')
  );
}

function stripMarkdown(text: string): string {
  return (
    text
      // Code fences keep their content.
      .replace(/^ *```[^\n]*$/gm, '')
      // Images and links keep their text.
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      // Headings, block quotes, horizontal rules.
      .replace(/^ {0,3}#{1,6} +/gm, '')
      .replace(/^ {0,3}> ?/gm, '')
      .replace(/^ {0,3}([-*_])( *\1){2,} *$/gm, '')
      // List markers become a plain dash.
      .replace(/^( *)[*+] +/gm, '$1- ')
      // Emphasis and inline code.
      .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
      .replace(
        /(^|[^\p{L}\p{N}*])\*(?=\S)([^*\n]*?\S)\*(?![\p{L}\p{N}])/gu,
        '$1$2',
      )
      .replace(
        /(^|[^\p{L}\p{N}_])_(?=\S)([^_\n]*?\S)_(?![\p{L}\p{N}])/gu,
        '$1$2',
      )
      .replace(/~~(?=\S)([^~\n]*?\S)~~/g, '$1')
      .replace(/`([^`\n]+)`/g, '$1')
      // Unpaired bold markers, e.g. an answer cut off by max_tokens.
      .replace(/\*\*+/g, '')
  );
}

function collapseWhitespace(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/ {2,}/g, ' ')
        // Left behind by removed citation markers: "2022 года ."
        .replace(/ +([.,!?;:])(?=\s|$)/g, '$1')
        .trimEnd(),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function fitLimits(text: string): string {
  if (fits(text)) {
    return text;
  }
  const graphemes = Array.from(segmenter.segment(text), (part) => part.segment);
  let kept = graphemes.length;
  let candidate = text;
  // Drop whole graphemes until the text plus ellipsis fits both limits.
  while (kept > 0) {
    kept -= 1;
    const body = graphemes.slice(0, kept).join('').trimEnd();
    candidate = body === '' ? '' : `${body}${ELLIPSIS}`;
    if (candidate === '' || fits(candidate)) {
      break;
    }
  }
  return candidate;
}

function fits(text: string): boolean {
  return (
    codePointLength(text) <= MAX_ANSWER_CODE_POINTS &&
    jsonByteLength({ answer: text }) <= MAX_ANSWER_RESPONSE_BYTES
  );
}
