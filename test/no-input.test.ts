import { quote } from '@ltr8/unicode-units';
import { describe, expect, it } from 'vitest';
import {
  IdentifierConstraintError,
  identifierEnd,
  IdentifierLimitError,
  identifierParser,
  identifierProfile,
  IdentifierSyntaxError,
  identifierViolation,
  isXidContinue,
  joinerPermitted,
  normalize,
  unicodeOf,
  type IdentifierParser,
  type IdentifierProfile,
  type Violation,
} from '../src/index.js';

/**
 * A refusal holds nothing of the input: no character, no quotation, no `U+XXXX` name of one, and
 * no cause. What it says is its rule, its index and a length, and a caller that would show the
 * text has it. Two members are made of the text and are kept, the hub's cases stating them: a
 * violation's `codePoint`, a number, and a parser's `value` where the form changed the text.
 */

/** Letters and digits mixed, so that no word of a message holds three of them in a row. */
const SECRET = 'Zq7Wv3KxPm9';
const FOLDED = SECRET.toLowerCase();
const PIECES = [SECRET, FOLDED].flatMap((each) =>
  Array.from({ length: each.length - 2 }, (_, i) => each.slice(i, i + 3)),
);

function holdsNothing(said: string, what: string): void {
  for (const piece of PIECES) expect(said, `${what} holds ${piece}`).not.toContain(piece);
}

function thrown(read: () => unknown): Error {
  try {
    read();
  } catch (caught) {
    if (caught instanceof Error) return caught;
  }
  throw new Error('nothing thrown');
}

const PLAIN = identifierProfile();
const KEBAB = identifierProfile({ medial: '-' });
const FOLDING = identifierProfile({ medial: '-', normalization: 'NFKC_CASEFOLD' });
const UNDERSCORE_FIRST = identifierProfile({ start: 'NONE', startAdd: '_' });

/** A joiner is refused for its context where the host has it in `XID_Continue`, and else as any. */
const JOINER = isXidContinue(0x200d) ? 'JOINER_OUT_OF_CONTEXT' : 'NOT_IDENTIFIER_CHARACTER';

/** Each rule of a violation of a text, the secret where the fault is found and around it. */
const VIOLATIONS: readonly (readonly [IdentifierProfile, string, string])[] = [
  [PLAIN, '', 'EMPTY'],
  [PLAIN, `${SECRET}e\u0301${SECRET}`, 'NOT_NORMALIZED'],
  [PLAIN, `9${SECRET}`, 'NOT_START_CHARACTER'],
  [PLAIN, `\u0660${SECRET}`, 'NOT_START_CHARACTER'],
  [UNDERSCORE_FIRST, `${SECRET}_`, 'NOT_START_CHARACTER'],
  [PLAIN, `${SECRET}\u200D${SECRET}`, JOINER],
  [KEBAB, `${SECRET}--${SECRET}`, 'MEDIAL_AFTER_MEDIAL'],
  [PLAIN, `${SECRET}!${SECRET}`, 'NOT_IDENTIFIER_CHARACTER'],
  [PLAIN, `${SECRET}\u3002${SECRET}`, 'NOT_IDENTIFIER_CHARACTER'],
  [KEBAB, `${SECRET}-`, 'MEDIAL_AT_END'],
];

function violationKeys(violation: Violation): string[] {
  return violation.index === undefined
    ? ['message', 'rule']
    : ['codePoint', 'index', 'message', 'rule'];
}

describe('a violation of a text', () => {
  it.each(VIOLATIONS)(
    'of %#: says its rule and index, and nothing of the text',
    (p, text, rule) => {
      const violation = identifierViolation(p, text);
      expect(violation?.rule).toBe(rule);
      if (violation === undefined) return;
      expect(Object.keys(violation).sort()).toEqual(violationKeys(violation));
      for (const [key, value] of Object.entries(violation)) holdsNothing(String(value), key);
    },
  );

  it('of the restricted-character rule says nothing of the text', () => {
    const violation = unicodeOf('17.0').restrictedCharacter(`${SECRET}\u0114${SECRET}`, PLAIN);
    expect(violation).toEqual({
      rule: 'RESTRICTED_CHARACTER',
      index: SECRET.length,
      codePoint: 0x114,
      message:
        `the character at index ${String(SECRET.length)} ` +
        'is Identifier_Status=Restricted (UTS #39)',
    });
  });

  it('says the same of every character refused at the same index for the same rule', () => {
    const messages = new Set<string>();
    for (let codePoint = 0; codePoint < 0x80; codePoint++) {
      if (isXidContinue(codePoint)) continue;
      messages.add(
        identifierViolation(PLAIN, `a${String.fromCodePoint(codePoint)}b`)?.message ?? '',
      );
    }
    expect([...messages]).toEqual(['the character at index 1 cannot appear in an identifier']);
  });

  it('is as short for a long text as for a short one', () => {
    const violation = identifierViolation(PLAIN, `${SECRET.repeat(1000)}!${SECRET}`);
    expect(violation?.message).toBe(
      `the character at index ${String(SECRET.length * 1000)} cannot appear in an identifier`,
    );
  });

  it("quotes a profile's added Start characters, the caller's argument and not the text", () => {
    const quoted = identifierProfile({ start: 'NONE', startAdd: '"_', continue: 'XID' });
    expect(identifierViolation(quoted, `1${SECRET}`)?.message).toBe(
      'the character at index 0 cannot start an identifier -- ' +
        `its Start characters are ${quote('"_')}`,
    );
  });
});

/** A parser left at its defaults, and one made with options of every kind. */
const PARSERS: readonly (readonly [string, IdentifierParser])[] = [
  ['the bare parser', identifierParser({ profile: KEBAB })],
  ['a parser with options', identifierParser({ profile: FOLDING, minLength: 0, maxLength: 64 })],
];

/** Each rule a parser refuses a text by, the secret where the fault is found and around it. */
const SYNTAX: readonly (readonly [string, string])[] = [
  ['', 'EMPTY'],
  [`9${SECRET}`, 'NOT_START_CHARACTER'],
  [`\u0660${SECRET}`, 'NOT_START_CHARACTER'],
  [`\uD800${SECRET}`, 'NOT_START_CHARACTER'],
  [`${SECRET}\u200D${SECRET}`, JOINER],
  [`${SECRET}--${SECRET}`, 'MEDIAL_AFTER_MEDIAL'],
  [`${SECRET}!${SECRET}`, 'NOT_IDENTIFIER_CHARACTER'],
  [`${SECRET}\uDC00${SECRET}`, 'NOT_IDENTIFIER_CHARACTER'],
  [`${SECRET}-`, 'MEDIAL_AT_END'],
];

describe.each(PARSERS)('a refusal by %s', (_name, parser) => {
  const form = parser.options.profile.normalization;
  // NFKC_Casefold removes a joiner, the text then reading.
  const syntax = SYNTAX.filter(([text]) => form !== 'NFKC_CASEFOLD' || !text.includes('\u200D'));

  it.each(syntax)('of %j says its rule and index, and nothing of the text', (text, rule) => {
    const refusal = parser.refusal(text);
    expect(refusal !== undefined && 'rule' in refusal ? refusal.rule : undefined).toBe(rule);
    if (refusal === undefined || !('rule' in refusal)) return;
    // The value, which the hub's cases state, is the one member made of the text.
    const { value, ...rest } = refusal;
    const lone = /\p{Surrogate}/u.test(text);
    const formed = normalize(form, text);
    expect(value).toBe(lone || formed === text ? undefined : formed);
    expect(Object.keys(refusal).sort()).toEqual(
      value === undefined ? ['index', 'rule'] : ['index', 'rule', 'value'],
    );
    for (const [key, member] of Object.entries(rest)) holdsNothing(String(member), key);

    const error = thrown(() => parser.parse(text));
    expect(error).toBeInstanceOf(IdentifierSyntaxError);
    expect(Object.keys(error).sort()).toEqual(['index', 'name', 'rule', 'value']);
    expect(error).toMatchObject({ rule: refusal.rule, index: refusal.index });
    expect((error as IdentifierSyntaxError).value).toBe(value);
    expect('cause' in error).toBe(false);
    holdsNothing(error.message, 'the message');
    for (const [key, member] of Object.entries(error)) {
      if (key !== 'value') holdsNothing(String(member), key);
    }
    expect(error.message).toMatch(
      value === undefined
        ? /^(the character at index \d+ |an identifier may not be empty$)/
        : /^once normalized, the character at index \d+ /,
    );
  });
});

describe('a refusal of a length', () => {
  const parser = identifierParser({ profile: KEBAB, minLength: 30, maxLength: 40 });

  it.each([
    [`${SECRET}${SECRET}`, 'MIN_LENGTH', 30, 'the value is shorter than minLength, 30 code points'],
    [SECRET.repeat(4), 'MAX_LENGTH', 40, 'the value is longer than maxLength, 40 code points'],
  ])('of %j says the bound, and nothing of the text', (text, constraint, bound, message) => {
    const refusal = parser.refusal(text);
    expect(refusal).toEqual({ constraint, bound });
    const error = thrown(() => parser.parse(text));
    expect(error).toBeInstanceOf(IdentifierConstraintError);
    expect(Object.keys(error).sort()).toEqual(['bound', 'constraint', 'name']);
    expect('cause' in error).toBe(false);
    expect(error.message).toBe(message);
  });
});

describe('a refusal of a limit', () => {
  it.each(PARSERS)('by %s says the bound and the index, and nothing of the text', (_, parser) => {
    const text = SECRET.repeat(745) + SECRET.slice(0, 8);
    expect(text).toHaveLength(8203);
    const refusal = parser.refusal(text);
    expect(refusal).toEqual({ limit: 'INPUT_LENGTH', bound: 8192, index: 8192 });
    const error = thrown(() => parser.parse(text));
    expect(error).toBeInstanceOf(IdentifierLimitError);
    expect(Object.keys(error).sort()).toEqual(['bound', 'index', 'limit', 'name']);
    expect('cause' in error).toBe(false);
    holdsNothing(error.message, 'the message');
    expect(error.message).toBe(
      'the text passes 8192 code points, the most a parser reads, at index 8192',
    );
  });

  it.each(PARSERS)(
    'of marks in a row by %s says the bound and the index, and nothing of the text',
    (_, parser) => {
      const text = `${SECRET}${'\u0301'.repeat(31)}${SECRET}`;
      const refusal = parser.refusal(text);
      expect(refusal).toEqual({ limit: 'MARKS_IN_A_ROW', bound: 30, index: 11 });
      const error = thrown(() => parser.parse(text));
      expect(error).toBeInstanceOf(IdentifierLimitError);
      expect(Object.keys(error).sort()).toEqual(['bound', 'index', 'limit', 'name']);
      expect('cause' in error).toBe(false);
      holdsNothing(error.message, 'the message');
      expect(error.message).toBe(
        'the text has more than 30 marks in a row, the most a parser reads, in a run from index 11',
      );
    },
  );
});

describe('an error of a call that cannot be answered', () => {
  const calls: readonly (readonly [string, () => unknown])[] = [
    ['identifierEnd', () => identifierEnd(PLAIN, SECRET, 99)],
    ['joinerPermitted', () => joinerPermitted(SECRET, 99)],
  ];

  it.each(calls)('of %s names its arguments, and nothing of the text', (_name, call) => {
    const error = thrown(call);
    expect(error).toBeInstanceOf(RangeError);
    expect('cause' in error).toBe(false);
    for (const said of [error.message, ...Object.values(error).map(String)]) {
      holdsNothing(said, 'the error');
    }
  });
});
