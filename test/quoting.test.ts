import { quote } from '@ltr8/unicode-units';
import { describe, expect, it } from 'vitest';
import { identifierParser } from '../src/identifier-parser.js';
import { identifierProfile, identifierViolation } from '../src/identifier-profile.js';

/**
 * A refusal quotes the text by ltr8-unicode-units' quotation, the family's one rule: its first 40
 * code points, each control, separator, lone surrogate and invisible character escaped by a frozen
 * set, the Hangul fillers among them, and `"` and `\`.
 */
const MIXED = '\u0007\u0085\u200B\u{E0001}\u2028\u2029\uD800\u115F\u3164\uFFA0\uDC00é';

const QUOTED =
  '"\\u0007\\u0085\\u200B\\u{E0001}\\u2028\\u2029\\uD800\\u115F\\u3164\\uFFA0\\uDC00é"';

const AS_WRITTEN = identifierProfile({ normalization: 'NONE' });
const IN_NFC = identifierProfile({ startAdd: '_', medial: '-' });

function violationOf(text: string, profile = AS_WRITTEN): string {
  const violation = identifierViolation(profile, text);
  if (violation === undefined) throw new Error(`${JSON.stringify(text)} was not refused`);
  return violation.message;
}

function parseMessageOf(text: string, profile = AS_WRITTEN): string {
  try {
    identifierParser({ profile, maxLength: 2048 }).parse(text);
  } catch (error) {
    if (error instanceof Error) return error.message;
  }
  throw new Error(`${JSON.stringify(text)} was not refused`);
}

describe('a refused text quoted', () => {
  it('is quoted by the units library, every invisible character escaped', () => {
    expect(quote(MIXED)).toBe(QUOTED);
    expect(
      violationOf(MIXED).startsWith(`${QUOTED}: U+0007 at index 0 cannot start an identifier`),
    ).toBe(true);
    expect(parseMessageOf(MIXED)).toBe(
      `${QUOTED}: U+D800 at index 7 cannot appear in an identifier`,
    );
  });

  it('holds nothing of the text beyond the quotation', () => {
    const text = `\u0007${'a'.repeat(1000)}`;
    const message = violationOf(text);
    expect(message.startsWith(`${quote(text)}: U+0007 at index 0 `)).toBe(true);
    expect(message).toContain(`"\\u0007${'a'.repeat(39)}..."`);
    expect(message.length).toBeLessThan(250);
    expect(parseMessageOf(`b${'a'.repeat(1 << 20)}`)).toBe(
      'the text is longer than maxLength, 2048 code points',
    );
  });

  it('quotes the value where the form changed the text, and a text not in the form', () => {
    const text = `${'é'.repeat(30)}--`;
    const value = text.normalize('NFC');
    expect(parseMessageOf(text, IN_NFC)).toBe(
      `once normalized, ${quote(value)}: U+002D at index 31 follows another medial character`,
    );
    expect(violationOf(text, IN_NFC)).toBe(`${quote(text)} is not in NFC form`);
  });

  it('quotes every refused text alike, a pair whole and its halves escaped', () => {
    for (const text of ['a"b', 'a\\b', `${'a'.repeat(39)}\u{1F600}!`, 'x\uD800', '\u{1F600}']) {
      expect(violationOf(text).startsWith(`${quote(text)}: U+`), text).toBe(true);
      expect(parseMessageOf(text).startsWith(`${quote(text)}: U+`), text).toBe(true);
    }
  });

  it("quotes a profile's added Start characters", () => {
    const quoted = identifierProfile({ start: 'NONE', startAdd: '"_', continue: 'XID' });
    expect(violationOf('1x', quoted)).toBe(
      `${quote('1x')}: U+0031 at index 0 cannot start an identifier -- its Start characters ` +
        `are ${quote('"_')}`,
    );
  });
});
