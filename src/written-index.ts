import { normalize } from './normalization.js';
import type { Normalization } from './normalization.js';

/**
 * Where, in a text a form changed, the character written starts whose form holds the value's
 * character at an index: the last code point boundary whose prefix normalizes to a prefix of the
 * value that stops at or before the index. A form normalizes a text in segments that normalize
 * apart, so such a boundary ends a segment; between two is a run the form composes or reorders as
 * one, which is answered by its start, and a character the form deletes is passed over.
 *
 * The boundaries are bisected by the length of their prefix's form, so that a text of n code
 * points is normalized O(log n) times and not n: the scan of every prefix takes most of a second
 * over the longest text in `NFKC_CASEFOLD`, and a refusal is something anyone who sends a name can
 * ask for. Two properties of the forms make the bisection exact, and the tests hold both over
 * every form:
 *
 * - a boundary whose prefix's form is the value's ends a segment, so the form of every longer
 *   prefix begins with it; and
 * - a prefix's form is never more than {@link SHRINK} units longer than the form of a longer
 *   prefix that is the value's.
 *
 * The length is not monotone: `L` and U+0304 are two characters in NFC, and with U+0323 after them
 * one, U+1E38, U+0323 being reordered before U+0304 and each composing. So a bisection that stops
 * at a boundary whose prefix's form is too long has proved only the boundaries {@link SHRINK}
 * units further on not to be the answer.
 */

/**
 * The most a prefix's form shrinks once more of the text is read, in UTF-16 units: one in every
 * Unicode version, by a composition that waits on a mark reordered before another. Four leaves
 * room for a chain of them.
 */
export const SHRINK = 4;

/**
 * The string index in `text` of the character written whose form, in `form`, is `value`'s at
 * `valueIndex`, a string index into `value`.
 */
export function writtenIndex(
  text: string,
  form: Normalization,
  value: string,
  valueIndex: number,
): number {
  // The code point boundaries of the text, from 0 to its length.
  const at: number[] = [0];
  for (let i = 0; i < text.length;) {
    i += (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
    at.push(i);
  }
  const n = at.length;
  // The length of each boundary's prefix's form, or -1 until it is normalized, and how much of it
  // is the value's, from its start.
  const length = new Array<number>(n).fill(-1);
  const agree = new Array<number>(n).fill(0);
  length[0] = 0;

  const measured = (k: number): number => {
    if (length[k] === -1) {
      const prefix = normalize(form, text.slice(0, at[k]));
      const most = Math.min(prefix.length, value.length);
      let i = 0;
      while (i < most && prefix.charCodeAt(i) === value.charCodeAt(i)) i++;
      length[k] = prefix.length;
      agree[k] = i;
    }
    return length[k] ?? 0;
  };

  // Each round bisects the boundaries below `below` for the last whose prefix's form is short
  // enough to be the answer, and judges it. Where its form is not the value's, the answer's form
  // is a prefix of its own, which bounds the answer's length by how much of it agrees. Every round
  // lowers `below`, and the first boundary, whose form is empty, is always one.
  let below = n;
  let most = valueIndex;
  // A boundary that is the value's, with a form no longer than `most`: the answer is no earlier.
  let known = 0;
  for (;;) {
    let lo = known;
    for (let hi = below; hi - lo > 1;) {
      const mid = (lo + hi) >>> 1;
      if (measured(mid) > most + SHRINK) {
        hi = mid;
      } else {
        lo = mid;
        if ((length[mid] ?? 0) <= most && agree[mid] === length[mid]) known = mid;
      }
    }
    measured(lo);
    if (agree[lo] === length[lo]) {
      if ((length[lo] ?? 0) <= most) return at[lo] ?? 0;
    } else {
      most = Math.min(most, agree[lo] ?? 0);
      if ((length[known] ?? 0) > most) known = 0;
    }
    below = lo;
  }
}
