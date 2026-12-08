/** Number of Unicode code points, the unit used by the HTTP contract. */
export function codePointLength(value: string): number {
  let count = 0;
  for (const _char of value) {
    count += 1;
  }
  return count;
}

/** UTF-8 size of the compact JSON serialization of a value. */
export function jsonByteLength(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), 'utf8');
}
