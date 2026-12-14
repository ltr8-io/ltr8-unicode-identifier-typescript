import { describe, expect, it } from 'vitest';
import { isLongerThan, isShorterThan } from '../src/utf8-length.js';

// Characters of one byte to four, at the edges between them, and halves that meet as a pair or not.
const UNITS = [
  0x61, 0x7f, 0x80, 0x7ff, 0x800, 0x4e00, 0xd7ff, 0xd800, 0xdbff, 0xdc00, 0xdfff, 0xe000, 0xffff,
];

/** The bytes of UTF-8 of a text, by its code points: a lone surrogate is one of them. */
function bytesOf(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    bytes += codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4;
  }
  return bytes;
}

describe('a length in bytes of UTF-8', () => {
  it('is compared with each limit, over ranges that cut pairs', () => {
    let state = 5;
    const random = (below: number): number => {
      state = (state * 48_271) % 2_147_483_647;
      return state % below;
    };
    for (let t = 0; t < 200_000; t++) {
      const units = Array.from({ length: random(12) }, () => UNITS[random(UNITS.length)] ?? 0);
      const text = String.fromCharCode(...units);
      const from = random(text.length + 1);
      const to = from + random(text.length - from + 1);
      const bytes = bytesOf(text.slice(from, to));
      const limit = random(40);
      const answers = [isLongerThan(text, from, to, limit), isShorterThan(text, from, to, limit)];
      if (answers[0] !== bytes > limit || answers[1] !== bytes < limit) {
        expect(answers, JSON.stringify({ text, from, to, limit })).toEqual([
          bytes > limit,
          bytes < limit,
        ]);
      }
    }
  });

  it('is within a limit that it meets', () => {
    for (const unit of [0x61, 0x5d0, 0x4e00, 0xd800]) {
      const text = String.fromCharCode(unit).repeat(100);
      const bytes = bytesOf(text);
      expect(isLongerThan(text, 0, 100, bytes)).toBe(false);
      expect(isLongerThan(text, 0, 100, bytes - 1)).toBe(true);
      expect(isShorterThan(text, 0, 100, bytes)).toBe(false);
      expect(isShorterThan(text, 0, 100, bytes + 1)).toBe(true);
    }
  });

  it('is three for a surrogate beside a neighbour of the surrogates', () => {
    for (const text of ['\uD7FF\uDC00', '\uD800\uE000', '\uDC00\uD800']) {
      expect(isLongerThan(text, 0, 2, 6)).toBe(false);
      expect(isLongerThan(text, 0, 2, 5)).toBe(true);
      expect(isShorterThan(text, 0, 2, 6)).toBe(false);
      expect(isShorterThan(text, 0, 2, 7)).toBe(true);
    }
  });
});
