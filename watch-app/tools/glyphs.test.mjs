// Checks for the handwriting recognizer: node --test tools/glyphs.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GLYPH_BYTES, builtTemplates, encode, evaluate, rank, resample, resourceData, slot } from './glyphs.mjs';

test('recognizes distorted templates', () => {
  const result = evaluate(20, 1);
  assert.ok(result.top1 >= 0.97, `top1 ${result.top1}`);
  assert.ok(result.inSlot >= 0.99, `in slot ${result.inSlot}`);
  assert.ok(result.letters <= 1.4, `letters ${result.letters}`);
});

test('the watch resource matches the templates', () => {
  resourceData().forEach((chunk, i) => {
    const file = JSON.parse(readFileSync(new URL(`../resources/jsonData/glyphs-${i + 1}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(file, chunk, 'run: node tools/glyphs.mjs build');
  });
  for (const [, bytes] of builtTemplates()) assert.equal(bytes.length, GLYPH_BYTES);
});

test('stretches letters but keeps thin shapes', () => {
  const wide = resample([[[0, 0], [100, 0], [0, 40], [100, 40]]]);
  assert.ok(Math.max(...wide.map((p) => p[1])) > 0.99);
  const thin = resample([[[50, 0], [52, 100]]]);
  const xs = thin.map((p) => p[0]);
  assert.ok(Math.max(...xs) - Math.min(...xs) < 0.05);
  assert.equal(resample([[[3, 3], [3, 3]]]), null);
});

test('reads stretched letters drawn in screen pixels', () => {
  const templates = builtTemplates();
  const shapes = [
    ['v', [[[100, 90], [145, 230], [190, 90]]]],
    ['o', [[[150, 90], [120, 110], [105, 160], [120, 210], [150, 230], [180, 210], [195, 160], [180, 110], [150, 90]]]],
    ['l', [[[120, 80], [120, 240], [170, 240]]]],
    ['t', [[[90, 100], [250, 100]], [[170, 100], [170, 200]]]],
  ];
  for (const [letter, strokes] of shapes) {
    const ranking = rank(encode(strokes), templates);
    assert.equal(ranking[0][0], letter, `${letter}: ${ranking.slice(0, 3).join(' ')}`);
    assert.ok(slot(ranking).startsWith(letter));
  }
});
