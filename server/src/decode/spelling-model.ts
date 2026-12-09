import type { Slot } from './decode-request.js';

const END = '$';
/** Orders 2 to 5: each predicts a letter from the 1 to 4 letters before it. */
const ORDERS = [2, 3, 4, 5] as const;
/** Mixing weights of the orders, tuned on held-out names and rare words. */
const WEIGHTS = [0.1, 0.3, 0.35, 0.25] as const;
const MAX_CONTEXT = 4;
const PAD = '^'.repeat(MAX_CONTEXT);
/** Keeps a probability of zero finite for letter runs never seen. */
const FLOOR = 1e-6;
const BEAM_WIDTH = 256;

interface Counts {
  readonly next: Map<string, number>;
  readonly context: Map<string, number>;
}

interface Partial {
  readonly text: string;
  readonly score: number;
}

/**
 * Interpolated letter n-gram model of dictionary words. It spells words that
 * are not in the dictionary, such as names and rare forms, from the letters
 * allowed at each position, so the model only has to recognise the right
 * spelling among a few.
 */
export class SpellingModel {
  private readonly counts: Counts[] = ORDERS.map(() => ({
    next: new Map<string, number>(),
    context: new Map<string, number>(),
  }));

  /** Folded words, a–z only. */
  constructor(words: Iterable<string>) {
    for (const word of words) {
      const marked = PAD + word + END;
      for (let i = MAX_CONTEXT; i < marked.length; i += 1) {
        ORDERS.forEach((order, index) => {
          const context = marked.slice(i - order + 1, i);
          const counts = this.counts[index];
          if (counts !== undefined) {
            increment(counts.next, context + marked.charAt(i));
            increment(counts.context, context);
          }
        });
      }
    }
  }

  /** Most likely letter strings that fit the positions, best first. */
  spell(word: readonly Slot[], limit: number): string[] {
    let beam: Partial[] = [{ text: PAD, score: 0 }];
    for (const slot of word) {
      const next: Partial[] = [];
      for (const partial of beam) {
        for (const letter of slot) {
          next.push({
            text: partial.text + letter,
            score: partial.score + this.logProbability(partial.text, letter),
          });
        }
      }
      next.sort((a, b) => b.score - a.score);
      beam = next.slice(0, BEAM_WIDTH);
    }
    return beam
      .map((partial) => ({
        text: partial.text.slice(MAX_CONTEXT),
        score: partial.score + this.logProbability(partial.text, END),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((partial) => partial.text);
  }

  private logProbability(text: string, next: string): number {
    let probability = 0;
    ORDERS.forEach((order, index) => {
      const counts = this.counts[index];
      const context = text.slice(text.length - order + 1);
      const total = counts?.context.get(context) ?? 0;
      if (counts !== undefined && total > 0) {
        const seen = counts.next.get(context + next) ?? 0;
        probability += (WEIGHTS[index] ?? 0) * (seen / total);
      }
    });
    return Math.log(probability + FLOOR);
  }
}

function increment(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
