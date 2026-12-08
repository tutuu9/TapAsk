export const CLOCK = Symbol('CLOCK');

/** Milliseconds since the epoch; replaced by a controllable clock in tests. */
export type Clock = () => number;

export const systemClock: Clock = () => Date.now();
