/**
 * The length of a range `[from, to)` of a text, in bytes of UTF-8, compared with a limit. A UTF-16
 * unit is one byte to three, a pair being four of two, so each unit is counted as one and has at
 * most two more. Each check stops as soon as the characters left can change nothing either way, and
 * reads no character of most texts. A lone surrogate, which has no UTF-8, counts three, and so does
 * the half of a pair that the range cuts.
 */

/** Whether the range is more than `maxBytes` bytes of UTF-8. */
export function isLongerThan(text: string, from: number, to: number, maxBytes: number): boolean {
  let spare = maxBytes - (to - from);
  for (let i = from; spare >= 0 && spare < 2 * (to - i);) {
    const codePoint = text.codePointAt(i) ?? 0;
    spare -= bytesPastUnits(codePoint);
    i += codePoint > 0xffff ? 2 : 1;
  }
  return spare < 0;
}

/** Whether the range is fewer than `minBytes` bytes of UTF-8. */
export function isShorterThan(text: string, from: number, to: number, minBytes: number): boolean {
  let missing = minBytes - (to - from);
  for (let i = from; missing > 0 && missing <= 2 * (to - i);) {
    const codePoint = text.codePointAt(i) ?? 0;
    missing -= bytesPastUnits(codePoint);
    i += codePoint > 0xffff ? 2 : 1;
  }
  return missing > 0;
}

/**
 * How many bytes of UTF-8 a character has more than its UTF-16 units. It is two for a pair and for
 * one half of it, so a pair that the range cuts needs no case of its own.
 */
function bytesPastUnits(codePoint: number): number {
  return codePoint < 0x80 ? 0 : codePoint < 0x800 ? 1 : 2;
}
