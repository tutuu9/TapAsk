import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { codePointLength, jsonByteLength } from '../common/text.js';
import { ConfigError } from './config-error.js';

export const PRESETS = Symbol('PRESETS');

export const PRESET_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;
export const MAX_PRESETS = 6;
export const MAX_PRESETS_RESPONSE_BYTES = 2048;

/** server/config/presets.json, the same relative path from src/ and dist/. */
export const DEFAULT_PRESETS_PATH = fileURLToPath(
  new URL('../../config/presets.json', import.meta.url),
);

export interface QuestionPreset {
  readonly id: string;
  readonly kind: 'question';
  readonly label: string;
  readonly prompt: string;
}

export interface ModePreset {
  readonly id: string;
  readonly kind: 'mode';
  readonly label: string;
  readonly instruction: string;
}

export type Preset = QuestionPreset | ModePreset;

export type PublicPreset =
  | {
      readonly id: string;
      readonly kind: 'question';
      readonly label: string;
      readonly prompt: string;
    }
  | { readonly id: string; readonly kind: 'mode'; readonly label: string };

export function toPublicPresets(presets: readonly Preset[]): PublicPreset[] {
  return presets.map((preset) =>
    preset.kind === 'question'
      ? {
          id: preset.id,
          kind: preset.kind,
          label: preset.label,
          prompt: preset.prompt,
        }
      : { id: preset.id, kind: preset.kind, label: preset.label },
  );
}

export function loadPresetsFile(path: string): Preset[] {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new ConfigError([
      `Preset file ${path} is missing or is not valid JSON`,
    ]);
  }
  return parsePresets(raw);
}

export function parsePresets(raw: unknown): Preset[] {
  const problems: string[] = [];
  if (!isPlainObject(raw) || !Array.isArray(raw.presets)) {
    throw new ConfigError([
      'Preset file must be an object with a "presets" array',
    ]);
  }
  checkKeys(raw, ['presets'], 'Preset file', problems);

  const items: unknown[] = raw.presets;
  if (items.length > MAX_PRESETS) {
    problems.push(`At most ${MAX_PRESETS} presets are allowed`);
  }

  const ids = new Set<string>();
  const presets: Preset[] = [];
  items.forEach((item, index) => {
    const where = `presets[${index}]`;
    if (!isPlainObject(item)) {
      problems.push(`${where} must be an object`);
      return;
    }
    const { id, kind, label } = item;
    if (typeof id !== 'string' || !PRESET_ID_PATTERN.test(id)) {
      problems.push(`${where}.id must match ${PRESET_ID_PATTERN.source}`);
      return;
    }
    if (ids.has(id)) {
      problems.push(`${where}.id "${id}" is not unique`);
    }
    ids.add(id);
    if (!isTextWithin(label, 32)) {
      problems.push(
        `${where}.label must be 1-32 code points without edge spaces`,
      );
    }
    if (kind === 'question') {
      checkKeys(item, ['id', 'kind', 'label', 'prompt'], where, problems);
      if (!isTextWithin(item.prompt, 120)) {
        problems.push(
          `${where}.prompt must be 1-120 code points without edge spaces`,
        );
      }
      presets.push({
        id,
        kind,
        label: String(label),
        prompt: String(item.prompt),
      });
    } else if (kind === 'mode') {
      checkKeys(item, ['id', 'kind', 'label', 'instruction'], where, problems);
      if (!isTextWithin(item.instruction, 2000)) {
        problems.push(
          `${where}.instruction must be 1-2000 code points without edge spaces`,
        );
      }
      presets.push({
        id,
        kind,
        label: String(label),
        instruction: String(item.instruction),
      });
    } else {
      problems.push(`${where}.kind must be "question" or "mode"`);
    }
  });

  if (
    problems.length === 0 &&
    jsonByteLength({ presets: toPublicPresets(presets) }) >
      MAX_PRESETS_RESPONSE_BYTES
  ) {
    problems.push(
      `GET /presets response would exceed ${MAX_PRESETS_RESPONSE_BYTES} bytes`,
    );
  }
  if (problems.length > 0) {
    throw new ConfigError(problems);
  }
  return presets;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTextWithin(value: unknown, maxCodePoints: number): value is string {
  if (typeof value !== 'string' || value !== value.trim()) {
    return false;
  }
  const length = codePointLength(value);
  return length >= 1 && length <= maxCodePoints;
}

function checkKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  where: string,
  problems: string[],
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      problems.push(`${where} has unknown field "${key}"`);
    }
  }
}
