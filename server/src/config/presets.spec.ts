import { ConfigError } from './config-error.js';
import {
  DEFAULT_PRESETS_PATH,
  loadPresetsFile,
  parsePresets,
  toPublicPresets,
} from './presets.js';

const question = {
  id: 'coffee',
  kind: 'question',
  label: 'Про кофе',
  prompt: 'Почему кофе горчит?',
};
const mode = {
  id: 'explain',
  kind: 'mode',
  label: 'Объясни проще',
  instruction: 'Объясни просто.',
};

function problemsOf(raw: unknown): readonly string[] {
  try {
    parsePresets(raw);
  } catch (error) {
    if (error instanceof ConfigError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

describe('presets', () => {
  it('loads the shipped config/presets.json', () => {
    const presets = loadPresetsFile(DEFAULT_PRESETS_PATH);
    expect(presets.length).toBeGreaterThan(0);
    expect(presets.length).toBeLessThanOrEqual(6);
  });

  it('hides mode instructions from the public list', () => {
    expect(
      toPublicPresets(parsePresets({ presets: [question, mode] })),
    ).toEqual([
      question,
      { id: 'explain', kind: 'mode', label: 'Объясни проще' },
    ]);
  });

  it('accepts an empty list', () => {
    expect(parsePresets({ presets: [] })).toEqual([]);
  });

  it('rejects more than six presets and duplicate ids', () => {
    const many = Array.from({ length: 7 }, (_, index) => ({
      ...question,
      id: `q${index}`,
    }));
    expect(problemsOf({ presets: many })).toContain(
      'At most 6 presets are allowed',
    );
    expect(problemsOf({ presets: [question, question] }).join('\n')).toMatch(
      /not unique/,
    );
  });

  it.each([
    ['an id with capitals', { ...question, id: 'Coffee' }],
    [
      'an id longer than 32 characters',
      { ...question, id: `a${'b'.repeat(32)}` },
    ],
    ['an empty label', { ...question, label: '' }],
    ['a label of 33 code points', { ...question, label: 'я'.repeat(33) }],
    ['a question without a prompt', { id: 'q', kind: 'question', label: 'Q' }],
    ['a prompt of 121 code points', { ...question, prompt: 'я'.repeat(121) }],
    ['a prompt with edge spaces', { ...question, prompt: ' Почему? ' }],
    ['a mode without an instruction', { id: 'm', kind: 'mode', label: 'M' }],
    ['a mode with a prompt', { ...mode, prompt: 'x' }],
    ['an unknown kind', { ...question, kind: 'other' }],
    ['an unknown field', { ...question, extra: true }],
  ])('rejects %s', (_case, preset) => {
    expect(problemsOf({ presets: [preset] }).length).toBeGreaterThan(0);
  });

  it('counts label and prompt length in code points', () => {
    const emoji = '😀'.repeat(32);
    expect(problemsOf({ presets: [{ ...question, label: emoji }] })).toEqual(
      [],
    );
  });

  it('rejects a list whose response would exceed 2048 bytes', () => {
    const big = Array.from({ length: 6 }, (_, index) => ({
      id: `q${index}`,
      kind: 'question',
      label: 'я'.repeat(32),
      prompt: 'я'.repeat(120),
    }));
    expect(problemsOf({ presets: big })).toContain(
      'GET /presets response would exceed 2048 bytes',
    );
  });

  it('rejects a malformed file', () => {
    expect(problemsOf([question]).length).toBe(1);
    expect(problemsOf({ presets: [], other: 1 })).toContain(
      'Preset file has unknown field "other"',
    );
  });
});
