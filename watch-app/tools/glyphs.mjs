// Letter templates and the recognizer used by the handwriting input on the
// watch. source/Glyphs.mc implements the same steps in Monkey C; keep the
// constants in sync.
//
//   node tools/glyphs.mjs build   writes resources/jsonData/glyphs-N.json
//   node tools/glyphs.mjs eval    prints accuracy on distorted templates
//
// A drawn letter is resampled to POINTS points along its strokes and scaled
// into the unit square by its larger side. Each point gets the orientation of
// the stroke there in whole degrees 0..179, so the drawing direction does not
// matter. A glyph is 2 * POINTS + BINS * GRID * GRID bytes:
//   - per point: grid cell, then per point: orientation in degrees;
//   - per orientation bin (0, 45, 90, 135 degrees) and cell: distance from
//     the cell centre to the nearest point plus WEIGHT per 45 degrees of
//     orientation difference, times SCALE.
// A point is looked up in the maps of the two bins around its orientation,
// weighted by how close it is to each. Score = sum over input points in the
// template maps plus sum over template points in the input maps (an
// orientation-aware chamfer distance). Lower is better. Stroke order does
// not matter.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const POINTS = 24;
export const GRID = 8;
export const BINS = 4;
export const WEIGHT = 0.2;
export const SCALE = 100;
// Shapes thinner than this share of their larger side are not stretched.
export const THIN = 0.3;
const CELLS = GRID * GRID;
const STEP = 180 / BINS;
const MAPS = 2 * POINTS;
export const GLYPH_BYTES = MAPS + BINS * CELLS;

// Letters within this ratio of the best score go into one keypad slot, at
// most MAX_LETTERS (docs/API.md allows four letters per slot).
export const RATIO = 1.2;
export const MAX_LETTERS = 3;

// Strokes on a 0..10 box; y grows downwards like the screen. Uppercase block
// letters plus lowercase forms that differ in shape.
export const TEMPLATES = [
  ['a', [[[0, 10], [5, 0], [10, 10]], [[2, 6], [8, 6]]]],
  ['a', [[[8, 4], [6, 2], [3, 2], [1, 5], [2, 9], [5, 10], [8, 8]], [[8, 2], [8, 10]]]],
  ['b', [[[0, 0], [0, 10]], [[0, 0], [6, 0], [8, 1], [8, 4], [6, 5], [0, 5]], [[0, 5], [7, 5], [9, 6], [9, 9], [7, 10], [0, 10]]]],
  ['b', [[[0, 0], [0, 10]], [[0, 6], [3, 4], [6, 4], [8, 6], [8, 8], [6, 10], [3, 10], [0, 9]]]],
  ['c', [[[9, 1], [7, 0], [3, 0], [1, 2], [0, 5], [1, 8], [3, 10], [7, 10], [9, 9]]]],
  ['d', [[[0, 0], [0, 10]], [[0, 0], [5, 0], [8, 2], [9, 5], [8, 8], [5, 10], [0, 10]]]],
  ['d', [[[8, 6], [5, 4], [2, 4], [0, 6], [0, 8], [2, 10], [5, 10], [8, 8]], [[8, 0], [8, 10]]]],
  ['e', [[[9, 0], [0, 0], [0, 10], [9, 10]], [[0, 5], [7, 5]]]],
  ['e', [[[0, 5], [9, 5], [8, 2], [5, 0], [2, 1], [0, 5], [1, 8], [4, 10], [8, 9]]]],
  ['f', [[[9, 0], [0, 0], [0, 10]], [[0, 5], [7, 5]]]],
  ['f', [[[7, 1], [5, 0], [3, 1], [3, 10]], [[0, 4], [6, 4]]]],
  ['g', [[[9, 1], [7, 0], [3, 0], [1, 2], [0, 5], [1, 8], [3, 10], [7, 10], [9, 8], [9, 5], [5, 5]]]],
  ['g', [[[8, 1], [5, 0], [2, 1], [1, 3], [2, 5], [5, 6], [8, 4]], [[8, 0], [8, 10], [6, 12], [2, 12], [0, 10]]]],
  ['h', [[[0, 0], [0, 10]], [[10, 0], [10, 10]], [[0, 5], [10, 5]]]],
  ['h', [[[0, 0], [0, 10]], [[0, 6], [3, 4], [6, 4], [8, 6], [8, 10]]]],
  ['i', [[[5, 0], [5, 10]]]],
  ['i', [[[5, 0], [5, 10]], [[2, 0], [8, 0]], [[2, 10], [8, 10]]]],
  ['j', [[[8, 0], [8, 7], [7, 9], [5, 10], [3, 10], [1, 8]]]],
  ['k', [[[0, 0], [0, 10]], [[9, 0], [0, 6]], [[3, 4], [9, 10]]]],
  ['l', [[[0, 0], [0, 10], [8, 10]]]],
  ['m', [[[0, 10], [0, 0], [5, 6], [10, 0], [10, 10]]]],
  ['m', [[[0, 4], [0, 10]], [[0, 6], [2, 4], [4, 6], [4, 10]], [[4, 6], [6, 4], [8, 6], [8, 10]]]],
  ['n', [[[0, 10], [0, 0], [10, 10], [10, 0]]]],
  ['n', [[[0, 4], [0, 10]], [[0, 6], [3, 4], [6, 4], [8, 6], [8, 10]]]],
  ['o', [[[5, 0], [2, 1], [0, 5], [2, 9], [5, 10], [8, 9], [10, 5], [8, 1], [5, 0]]]],
  ['p', [[[0, 10], [0, 0], [6, 0], [8, 1], [8, 4], [6, 5], [0, 5]]]],
  ['q', [[[5, 0], [2, 1], [0, 5], [2, 9], [5, 10], [8, 9], [10, 5], [8, 1], [5, 0]], [[6, 7], [10, 11]]]],
  ['q', [[[8, 1], [5, 0], [2, 1], [0, 3], [2, 6], [5, 6], [8, 4]], [[8, 0], [8, 12]]]],
  ['r', [[[0, 10], [0, 0], [6, 0], [8, 1], [8, 4], [6, 5], [0, 5]], [[3, 5], [9, 10]]]],
  ['r', [[[0, 4], [0, 10]], [[0, 7], [2, 5], [5, 4], [8, 5]]]],
  ['s', [[[9, 1], [7, 0], [3, 0], [1, 1], [1, 4], [3, 5], [7, 5], [9, 6], [9, 9], [7, 10], [3, 10], [0, 9]]]],
  ['t', [[[0, 0], [10, 0]], [[5, 0], [5, 10]]]],
  ['t', [[[3, 0], [3, 9], [5, 10], [7, 10]], [[0, 3], [7, 3]]]],
  ['u', [[[0, 0], [0, 7], [2, 10], [8, 10], [10, 7], [10, 0]]]],
  ['u', [[[0, 0], [0, 7], [2, 10], [6, 10], [8, 7]], [[8, 0], [8, 10]]]],
  ['v', [[[0, 0], [5, 10], [10, 0]]]],
  ['w', [[[0, 0], [2, 10], [5, 4], [8, 10], [10, 0]]]],
  ['x', [[[0, 0], [10, 10]], [[10, 0], [0, 10]]]],
  ['y', [[[0, 0], [5, 5], [10, 0]], [[5, 5], [5, 10]]]],
  ['y', [[[0, 0], [4, 6]], [[8, 0], [2, 12]]]],
  ['z', [[[0, 0], [10, 0], [0, 10], [10, 10]]]],
];

// Strokes: arrays of [x, y]. Returns POINTS points [x, y, stroke] scaled into
// [0, 1] by the larger side and centred, or null when the strokes have no
// length.
export function resample(strokes) {
  let length = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i++) length += Math.hypot(stroke[i][0] - stroke[i - 1][0], stroke[i][1] - stroke[i - 1][1]);
  }
  if (length <= 0) return null;
  const step = length / (POINTS - 1);
  const points = [];
  let walked = 0;
  strokes.forEach((stroke, id) => {
    if (stroke.length === 0) return;
    if (points.length === 0) points.push([stroke[0][0], stroke[0][1], id]);
    let [px, py] = stroke[0];
    for (let i = 1; i < stroke.length; i++) {
      const [x, y] = stroke[i];
      let d = Math.hypot(x - px, y - py);
      while (walked + d >= step && d > 0 && points.length < POINTS) {
        const t = (step - walked) / d;
        px += t * (x - px);
        py += t * (y - py);
        points.push([px, py, id]);
        d = Math.hypot(x - px, y - py);
        walked = 0;
      }
      walked += d;
      px = x;
      py = y;
    }
  });
  const lastStroke = strokes.length - 1;
  const last = strokes[lastStroke].at(-1);
  while (points.length < POINTS) points.push([last[0], last[1], lastStroke]);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const width = maxX - minX;
  const height = maxY - minY;
  const size = Math.max(width, height);
  // Letters are stretched to fill the square, except thin ones such as I
  // and a dash, which keep their proportions.
  if (Math.min(width, height) >= THIN * size) {
    return points.map(([x, y, id]) => [(x - minX) / width, (y - minY) / height, id]);
  }
  const offX = (size - width) / 2;
  const offY = (size - height) / 2;
  return points.map(([x, y, id]) => [(x - minX + offX) / size, (y - minY + offY) / size, id]);
}

// Orientation of the stroke at each point in whole degrees 0..179.
export function orientations(points) {
  return points.map((p, i) => {
    const a = i > 0 && points[i - 1][2] === p[2] ? points[i - 1] : p;
    const b = i < points.length - 1 && points[i + 1][2] === p[2] ? points[i + 1] : p;
    let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (angle < 0) angle += Math.PI;
    return Math.round((angle * 180) / Math.PI) % 180;
  });
}

function cellOf(x, y) {
  const cx = Math.min(GRID - 1, Math.max(0, Math.floor(x * GRID)));
  const cy = Math.min(GRID - 1, Math.max(0, Math.floor(y * GRID)));
  return cy * GRID + cx;
}

// Orientation difference in degrees, 0..90.
function turn(a, b) {
  const d = Math.abs(a - b);
  return Math.min(d, 180 - d);
}

// Strokes to glyph bytes, or null.
export function encode(strokes) {
  const points = resample(strokes);
  if (points === null) return null;
  const degrees = orientations(points);
  const bytes = new Uint8Array(GLYPH_BYTES);
  points.forEach(([x, y], i) => {
    bytes[i] = cellOf(x, y);
    bytes[POINTS + i] = degrees[i];
  });
  for (let bin = 0; bin < BINS; bin++) {
    for (let cell = 0; cell < CELLS; cell++) {
      const cx = ((cell % GRID) + 0.5) / GRID;
      const cy = (Math.floor(cell / GRID) + 0.5) / GRID;
      let best = Infinity;
      points.forEach(([x, y], i) => {
        best = Math.min(best, Math.hypot(x - cx, y - cy) + (WEIGHT * turn(bin * STEP, degrees[i])) / STEP);
      });
      bytes[MAPS + bin * CELLS + cell] = Math.min(255, Math.round(best * SCALE));
    }
  }
  return bytes;
}

// Map value for one point: cell and orientation, between two bins. Integer
// arithmetic, as on the watch.
function lookup(glyph, cell, degrees) {
  const low = Math.floor(degrees / STEP);
  const high = (low + 1) % BINS;
  const part = degrees - low * STEP;
  return glyph[MAPS + low * CELLS + cell] * (STEP - part) + glyph[MAPS + high * CELLS + cell] * part;
}

export function score(input, template) {
  let sum = 0;
  for (let i = 0; i < POINTS; i++) {
    sum += lookup(template, input[i], input[POINTS + i]) + lookup(input, template[i], template[POINTS + i]);
  }
  return sum;
}

// Letters ordered by their best template score: [[letter, score], ...].
export function rank(input, templates) {
  const best = new Map();
  for (const [letter, bytes] of templates) {
    const s = score(input, bytes);
    if (!best.has(letter) || s < best.get(letter)) best.set(letter, s);
  }
  return [...best.entries()].sort((a, b) => a[1] - b[1]);
}

// The letters for one keypad slot.
export function slot(ranking) {
  const limit = ranking[0][1] * RATIO;
  return ranking.filter(([, s], i) => i < MAX_LETTERS && s <= limit).map(([letter]) => letter).join('');
}

// Resource files: CHUNKS arrays of [letter, base64 glyph].
export const CHUNKS = 3;
export function resourceData() {
  const all = builtTemplates().map(([letter, bytes]) => [letter, Buffer.from(bytes).toString('base64')]);
  const size = Math.ceil(all.length / CHUNKS);
  return Array.from({ length: CHUNKS }, (_, i) => all.slice(i * size, (i + 1) * size));
}

export function builtTemplates() {
  return TEMPLATES.map(([letter, strokes]) => [letter, encode(strokes)]);
}

function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// A hand-drawn-looking copy: rotation, shear, uneven scale, wobble and
// densified strokes as a finger would report them.
export function distort(strokes, rnd, amount = 1) {
  const angle = (rnd() - 0.5) * 0.35 * amount;
  const shear = (rnd() - 0.5) * 0.4 * amount;
  const sx = 1 + (rnd() - 0.5) * 0.5 * amount;
  const sy = 1 + (rnd() - 0.5) * 0.5 * amount;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return strokes.map((stroke) => {
    const dense = [stroke[0]];
    for (let i = 1; i < stroke.length; i++) {
      const [ax, ay] = stroke[i - 1];
      const [bx, by] = stroke[i];
      for (let k = 1; k <= 6; k++) dense.push([ax + ((bx - ax) * k) / 6, ay + ((by - ay) * k) / 6]);
    }
    const phase = rnd() * 6;
    return dense.map(([x, y], i) => {
      const wx = x + Math.sin(i * 0.7 + phase) * 0.35 * amount + (rnd() - 0.5) * 0.3 * amount;
      const wy = y + Math.cos(i * 0.6 + phase) * 0.35 * amount + (rnd() - 0.5) * 0.3 * amount;
      const hx = (wx + shear * wy) * sx;
      const hy = wy * sy;
      return [hx * cos - hy * sin, hx * sin + hy * cos];
    });
  });
}

export function evaluate(samplesPerTemplate = 20, amount = 1, seed = 7) {
  const templates = builtTemplates();
  const rnd = random(seed);
  let total = 0;
  let top1 = 0;
  let inSlot = 0;
  let letters = 0;
  for (const [letter, strokes] of TEMPLATES) {
    for (let i = 0; i < samplesPerTemplate; i++) {
      const ranking = rank(encode(distort(strokes, rnd, amount)), templates);
      const chosen = slot(ranking);
      total += 1;
      if (ranking[0][0] === letter) top1 += 1;
      if (chosen.includes(letter)) inSlot += 1;
      letters += chosen.length;
    }
  }
  return { total, top1: top1 / total, inSlot: inSlot / total, letters: letters / total };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const command = process.argv[2];
  if (command === 'build') {
    // Several files keep each resource under the 8 KB the compiler suggests.
    resourceData().forEach((chunk, i) => {
      const out = new URL(`../resources/jsonData/glyphs-${i + 1}.json`, import.meta.url);
      writeFileSync(out, `${JSON.stringify(chunk)}\n`);
      console.log(`wrote ${chunk.length} templates to ${fileURLToPath(out)}`);
    });
  } else if (command === 'eval') {
    for (const amount of [0.5, 1, 1.5]) {
      const r = evaluate(20, amount);
      console.log(`distortion ${amount}: top1 ${(r.top1 * 100).toFixed(1)}%, in slot ${(r.inSlot * 100).toFixed(1)}%, ${r.letters.toFixed(2)} letters per slot (${r.total} samples)`);
    }
  } else {
    console.log('usage: node tools/glyphs.mjs build|eval');
  }
}
