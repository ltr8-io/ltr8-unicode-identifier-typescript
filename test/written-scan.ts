import { normalize, type Normalization } from '../src/index.js';

/**
 * The index the bisection of `src/written-index.ts` must answer, by the scan of every prefix: the
 * last code point boundary whose prefix's form is the value's and no longer than `valueIndex`,
 * scanned up to the first whose form is the value's and longer.
 */
export function scanOfEveryPrefix(
  form: Normalization,
  text: string,
  value: string,
  valueIndex: number,
): number {
  let start = 0;
  for (let i = 0; i < text.length;) {
    i += (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
    const prefix = normalize(form, text.slice(0, i));
    if (value.startsWith(prefix)) {
      if (prefix.length > valueIndex) return start;
      start = i;
    }
  }
  return start;
}
