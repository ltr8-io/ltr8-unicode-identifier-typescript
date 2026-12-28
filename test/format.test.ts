import { describe, expect, it } from 'vitest';
import {
  IDENTIFIER_READ_REFUSAL,
  IDENTIFIER_WRITE_REFUSAL,
  IdentifierConstraintError,
  identifierFormat,
  IdentifierLimitError,
  identifierProfile,
  identifierProfileOf,
  type IdentifierReadRefusal,
  IdentifierSyntaxError,
  type IdentifierValue,
  type IdentifierWriteRefusal,
  normalize,
  STANDARD_IDENTIFIER_FORMAT,
} from '../src/index.js';
import { hostPropertyIfKnown } from '../src/host.js';
import { refusalOf } from './refusal-of.js';

/**
 * The format of identifiers: its options, its reads of a whole text and of a range, its value
 * function, its write and the write rule, and the refusals of a caller's it is given.
 */

const E_AND_ACUTE = 'e\u0301';
const E_ACUTE = '\u00e9';
const SOFT_HYPHEN = '\u00ad';

const NAMES = identifierProfile({ startAdd: '_$', medial: '-', normalization: 'NFC' });
const FOLDED = identifierProfile({ startAdd: '_', normalization: 'NFKC_CASEFOLD' });

function thrown(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error('nothing was thrown');
}

/** A refusal that records what it is handed, the method's name first. */
class Handed extends Error {
  constructor(readonly args: readonly unknown[]) {
    super('handed');
  }
}

const HANDING_READ: IdentifierReadRefusal = {
  syntax: (...args) => new Handed(['syntax', ...args]),
  length: (...args) => new Handed(['length', ...args]),
  limit: (...args) => new Handed(['limit', ...args]),
};

const HANDING_WRITE: IdentifierWriteRefusal = {
  syntax: (...args) => new Handed(['syntax', ...args]),
  length: (...args) => new Handed(['length', ...args]),
  limit: (...args) => new Handed(['limit', ...args]),
};

const NEVER = (): never => {
  throw new Error('a refusal was called');
};
const NEVER_READ: IdentifierReadRefusal = { syntax: NEVER, length: NEVER, limit: NEVER };
const NEVER_WRITE: IdentifierWriteRefusal = { syntax: NEVER, length: NEVER, limit: NEVER };

describe('the format of no option', () => {
  it('reads the default identifier in NFC of 256 code points at most', () => {
    expect(STANDARD_IDENTIFIER_FORMAT.options).toStrictEqual({
      profile: identifierProfile(),
      minLength: 0,
      maxLength: 256,
    });
    expect(STANDARD_IDENTIFIER_FORMAT.read(`caf${E_AND_ACUTE}`)).toBe(`caf${E_ACUTE}`);
    expect(STANDARD_IDENTIFIER_FORMAT.isValid('a'.repeat(256))).toBe(true);
    expect(STANDARD_IDENTIFIER_FORMAT.isValid('a'.repeat(257))).toBe(false);
    expect(STANDARD_IDENTIFIER_FORMAT.isValid('_a')).toBe(false);
  });

  it('is frozen, and its options make the same format again', () => {
    for (const format of [STANDARD_IDENTIFIER_FORMAT, identifierFormat({ profile: NAMES })]) {
      expect(Object.isFrozen(format)).toBe(true);
      expect(Object.isFrozen(format.options)).toBe(true);
      const again = identifierFormat({ ...format.options });
      expect(again.options).toStrictEqual(format.options);
      for (const text of ['a', `$${E_AND_ACUTE}`, 'a-b', '-a', '']) {
        expect(again.tryRead(text)).toBe(format.tryRead(text));
      }
    }
  });

  it('is identifierFormat() and identifierFormat({})', () => {
    for (const format of [identifierFormat(), identifierFormat({})]) {
      expect(format.options).toStrictEqual(STANDARD_IDENTIFIER_FORMAT.options);
    }
  });
});

describe('a read of a range', () => {
  const format = identifierFormat({ profile: NAMES, maxLength: 8 });

  it('reads the range as it would the text it holds, each index into the whole text', () => {
    const text = `[${E_AND_ACUTE}-b]`;
    expect(format.read(text, 1, 5)).toBe(`${E_ACUTE}-b`);
    expect(format.readString(text, 1, 5)).toBe(`${E_AND_ACUTE}-b`);
    expect(format.tryRead(text, 1, 5)).toBe(`${E_ACUTE}-b`);
    expect(format.tryReadString(text, 1, 5)).toBe(`${E_AND_ACUTE}-b`);
    expect(format.isValid(text, 1, 5)).toBe(true);
    expect(format.isWritable(text, 1, 5)).toBe(true);
    expect(refusalOf(format, text, 1, 4)).toStrictEqual({ rule: 'MEDIAL_AT_END', index: 3 });
    expect(refusalOf(format, text, 0, 5)).toStrictEqual({ rule: 'NOT_START_CHARACTER', index: 0 });
    expect(refusalOf(format, text, 3, 3)).toStrictEqual({ rule: 'EMPTY', index: 3 });
    expect(refusalOf(format, `xx${'a'.repeat(9)}`, 2)).toStrictEqual({
      constraint: 'MAX_LENGTH',
      bound: 8,
    });
  });

  it('gives a limit an index into the whole text', () => {
    const over = `${'!'.repeat(5)}${'a'.repeat(8193)}`;
    expect(refusalOf(format, over, 5)).toStrictEqual({
      limit: 'INPUT_LENGTH',
      bound: 8192,
      index: 5 + 8192,
    });
    const marks = `!!q${'\u0301'.repeat(31)}`;
    expect(refusalOf(format, marks, 2)).toStrictEqual({
      limit: 'MARKS_IN_A_ROW',
      bound: 30,
      index: 3,
    });
  });

  it('agrees with a read of the text it holds, over generated texts', () => {
    const pieces = ['a', 'B', '_', '$', '-', '1', E_AND_ACUTE, E_ACUTE, '\u0301', ' ', '\u{1F600}'];
    let state = 7;
    const next = (below: number) => {
      state = (state * 48_271) % 2_147_483_647;
      return state % below;
    };
    for (let n = 0; n < 3000; n++) {
      let text = '';
      for (let i = next(7); i > 0; i--) text += pieces[next(pieces.length)] ?? '';
      const given = `\u{1F600}${text}#`;
      const whole = refusalOf(format, text);
      const ranged = refusalOf(format, given, 2, 2 + text.length);
      expect(ranged, JSON.stringify(text)).toStrictEqual(
        whole !== undefined && 'index' in whole ? { ...whole, index: whole.index + 2 } : whole,
      );
      expect(format.tryRead(given, 2, 2 + text.length)).toBe(format.tryRead(text));
      expect(format.isValid(given, 2, 2 + text.length)).toBe(format.isValid(text));
    }
  });

  it('throws RangeError for a range that is none, from every read', () => {
    const value: IdentifierValue<string> = (_t, _f, _to, v) => v;
    for (const [from, to] of [
      [-1, 1],
      [2, 1],
      [0, 4],
      [0.5, 1],
      [Number.NaN, 1],
      [0, Number.POSITIVE_INFINITY],
    ] as const) {
      const reads: readonly (() => unknown)[] = [
        () => format.read('abc', from, to),
        () => format.tryRead('abc', from, to),
        () => format.readString('abc', from, to),
        () => format.tryReadString('abc', from, to),
        () => format.readValue('abc', value, from, to),
        () => format.tryReadValue('abc', value, from, to),
        () => format.isValid('abc', from, to),
        () => format.isWritable('abc', from, to),
      ];
      for (const read of reads) expect(read, `${String(from)} ${String(to)}`).toThrow(RangeError);
    }
  });

  it('answers undefined and false, quietly, for what is no text, and throws TypeError loudly', () => {
    for (const text of [undefined, null, 1, {}, ['a']] as unknown as string[]) {
      expect(format.tryRead(text)).toBeUndefined();
      expect(format.tryReadString(text)).toBeUndefined();
      expect(format.tryReadValue(text, () => 1)).toBeUndefined();
      expect(format.isValid(text)).toBe(false);
      expect(format.isWritable(text)).toBe(false);
      expect(() => format.read(text)).toThrow(TypeError);
      expect(() => format.readString(text)).toThrow(TypeError);
      expect(() => format.readValue(text, () => 1)).toThrow(TypeError);
      expect(() => format.write(text)).toThrow(TypeError);
    }
  });
});

describe('a value function', () => {
  const format = identifierFormat({ profile: NAMES });

  it('is handed the very text, the range and the identifier, once, after the range is judged', () => {
    const text = `([${E_AND_ACUTE}])`;
    const calls: unknown[][] = [];
    const value: IdentifierValue<string> = (...args) => {
      calls.push(args);
      return 'made';
    };
    expect(format.readValue(text, value, 2, 4)).toBe('made');
    expect(format.tryReadValue(text, value, 2, 4)).toBe('made');
    expect(calls).toStrictEqual([
      [text, 2, 4, E_ACUTE],
      [text, 2, 4, E_ACUTE],
    ]);
    expect(format.readValue('ab', value)).toBe('made');
    expect(calls.at(-1)).toStrictEqual(['ab', 0, 2, 'ab']);
    calls.length = 0;
    expect(() => format.readValue('-a', value)).toThrow(IdentifierSyntaxError);
    expect(format.tryReadValue('-a', value)).toBeUndefined();
    expect(calls).toStrictEqual([]);
  });

  it('may not answer null or undefined, which is the caller fault, a TypeError', () => {
    for (const none of [null, undefined]) {
      const value: IdentifierValue<unknown> = () => none;
      expect(() => format.readValue('a', value)).toThrow(TypeError);
      expect(() => format.tryReadValue('a', value)).toThrow(TypeError);
    }
    for (const value of [undefined, null, {}, 'a'] as unknown as IdentifierValue<string>[]) {
      expect(() => format.readValue('a', value)).toThrow(TypeError);
      expect(() => format.tryReadValue('a', value)).toThrow(TypeError);
      // Before the text is judged: a refused text is no excuse for a function that is none.
      expect(() => format.readValue('-a', value)).toThrow(TypeError);
      expect(() => format.tryReadValue('-a', value)).toThrow(TypeError);
    }
  });
});

describe('a write', () => {
  const format = identifierFormat({ profile: NAMES, minLength: 2, maxLength: 4 });

  it('answers the text as given, which readString reads back, and the identifier read', () => {
    for (const text of ['ab', `$${E_AND_ACUTE}`, 'a-b', `${E_AND_ACUTE}${E_AND_ACUTE}`]) {
      expect(format.write(text)).toBe(text);
      expect(format.readString(format.write(text))).toBe(text);
      expect(format.read(format.write(text))).toBe(format.read(text));
    }
  });

  it('refuses what a read refuses, for the same reason at the same index', () => {
    for (const text of ['a', 'abcde', '-ab', `a${'\u0301'.repeat(31)}`, 'a'.repeat(8193), '']) {
      const read = thrown(() => format.read(text));
      const written = thrown(() => format.write(text));
      expect(written, JSON.stringify(text.slice(0, 8))).toStrictEqual(read);
      expect((written as Error).constructor).toBe((read as Error).constructor);
      expect(format.isWritable(text)).toBe(false);
    }
  });

  it('holds over generated texts: what it writes reads back to the same text and value', () => {
    const plain = identifierFormat({ profile: FOLDED });
    const pieces = ['A', 'b', '_', E_AND_ACUTE, 'ß', '\ufb01', SOFT_HYPHEN, '1', '\u{1D400}'];
    let state = 11;
    const next = (below: number) => {
      state = (state * 48_271) % 2_147_483_647;
      return state % below;
    };
    let written = 0;
    for (let n = 0; n < 4000; n++) {
      let text = '';
      for (let i = 1 + next(6); i > 0; i--) text += pieces[next(pieces.length)] ?? '';
      expect(plain.isWritable(text)).toBe(plain.isValid(text));
      if (!plain.isValid(text)) continue;
      const out = plain.write(text);
      expect(plain.readString(out)).toBe(text);
      expect(plain.read(out)).toBe(plain.read(text));
      // The identifier read is written as itself, and reads to itself.
      const value = plain.read(text);
      expect(plain.read(plain.write(value))).toBe(value);
      written++;
    }
    expect(written).toBeGreaterThan(1000);
  });
});

describe("a caller's refusal", () => {
  it('of a read is handed the very text, the range, the format and the reason', () => {
    const format = identifierFormat({
      profile: NAMES,
      minLength: 2,
      maxLength: 4,
      readRefusal: HANDING_READ,
    });
    const args = (text: string, from?: number, to?: number) =>
      (thrown(() => format.read(text, from, to)) as Handed).args;
    // The form changed the text: the value and the index into it are handed.
    const formed = `[${E_AND_ACUTE}!]`;
    expect(args(formed, 1, 4)).toStrictEqual([
      'syntax',
      formed,
      1,
      4,
      format,
      'NOT_IDENTIFIER_CHARACTER',
      3,
      `${E_ACUTE}!`,
      1,
    ]);
    // The form did not: no value is handed.
    expect(args('a!')).toStrictEqual([
      'syntax',
      'a!',
      0,
      2,
      format,
      'NOT_IDENTIFIER_CHARACTER',
      1,
      undefined,
      undefined,
    ]);
    // A lone surrogate, refused before any form.
    expect(args(`a${E_AND_ACUTE}\ud800`)).toStrictEqual([
      'syntax',
      `a${E_AND_ACUTE}\ud800`,
      0,
      4,
      format,
      'NOT_IDENTIFIER_CHARACTER',
      3,
      undefined,
      undefined,
    ]);
    expect(args('abcde')).toStrictEqual(['length', 'abcde', 0, 5, format, 'MAX_LENGTH', 5, 4]);
    expect(args(`#${E_AND_ACUTE}`, 1)).toStrictEqual([
      'length',
      `#${E_AND_ACUTE}`,
      1,
      3,
      format,
      'MIN_LENGTH',
      1,
      2,
    ]);
    const over = `#${'a'.repeat(8193)}`;
    expect(args(over, 1)).toStrictEqual([
      'limit',
      over,
      1,
      8194,
      format,
      'INPUT_LENGTH',
      8192,
      8193,
    ]);
    expect(args(over, 1)[1]).toBe(over);
  });

  it('of an emptied range is handed the empty value at 0, and the range start', () => {
    const format = identifierFormat({ profile: FOLDED, readRefusal: HANDING_READ });
    const text = `a${SOFT_HYPHEN}${SOFT_HYPHEN}`;
    expect((thrown(() => format.read(text, 1)) as Handed).args).toStrictEqual([
      'syntax',
      text,
      1,
      3,
      format,
      'EMPTY',
      1,
      '',
      0,
    ]);
  });

  it('of a write is handed the caller own text, and the length no text', () => {
    const format = identifierFormat({ profile: NAMES, maxLength: 4, writeRefusal: HANDING_WRITE });
    const args = (text: string) => (thrown(() => format.write(text)) as Handed).args;
    expect(args(`${E_AND_ACUTE}!`)).toStrictEqual([
      'syntax',
      `${E_AND_ACUTE}!`,
      format,
      'NOT_IDENTIFIER_CHARACTER',
      2,
      `${E_ACUTE}!`,
      1,
    ]);
    expect(args('abcde')).toStrictEqual(['length', format, 'MAX_LENGTH', 5, 4]);
    expect(args(`a${'\u0301'.repeat(31)}`)).toStrictEqual([
      'limit',
      `a${'\u0301'.repeat(31)}`,
      format,
      'MARKS_IN_A_ROW',
      30,
      1,
    ]);
  });

  it('is called by no quiet read and no check', () => {
    const format = identifierFormat({
      profile: NAMES,
      maxLength: 4,
      readRefusal: NEVER_READ,
      writeRefusal: NEVER_WRITE,
    });
    for (const text of ['-a', 'abcde', 'a'.repeat(8193), `a${'\u0301'.repeat(31)}`, '', '\ud800']) {
      expect(format.tryRead(text)).toBeUndefined();
      expect(format.tryReadString(text)).toBeUndefined();
      expect(format.tryReadValue(text, () => 1)).toBeUndefined();
      expect(format.isValid(text)).toBe(false);
      expect(format.isWritable(text)).toBe(false);
    }
  });

  it("words its own message by spreading the library's for the rest", () => {
    const format = identifierFormat({
      profile: NAMES,
      readRefusal: {
        ...IDENTIFIER_READ_REFUSAL,
        syntax: (text, from, to, _format, rule, index) =>
          new SyntaxError(
            `${JSON.stringify(text.slice(from, to))}: ${rule} at ${String(index - from)}`,
          ),
      },
    });
    expect(() => format.read('(-a)', 1, 3)).toThrow('"-a": NOT_START_CHARACTER at 0');
    expect(() => format.read('a'.repeat(257))).toThrow(IdentifierConstraintError);
  });

  it('words a refusal of a range as it words the text the range holds, at its index', () => {
    const whole = thrown(() => STANDARD_IDENTIFIER_FORMAT.read('2a')) as Error;
    const ranged = thrown(() => STANDARD_IDENTIFIER_FORMAT.read('((2a', 2)) as Error;
    expect(whole.message).toMatch(/^the character at index 0 cannot start an identifier -- /);
    expect(ranged.message).toBe(whole.message.replace('index 0', 'index 2'));
  });

  it("is the library's where none is given: errors that hold nothing of the text, frozen", () => {
    expect(Object.isFrozen(IDENTIFIER_READ_REFUSAL)).toBe(true);
    expect(Object.isFrozen(IDENTIFIER_WRITE_REFUSAL)).toBe(true);
    const secret = 'Zq7Wv3KxPm9';
    const format = identifierFormat({ profile: NAMES, maxLength: 8 });
    for (const text of [`${secret}!`, `${secret}${secret}`, `-${secret}`, secret.repeat(800)]) {
      for (const error of [thrown(() => format.read(text)), thrown(() => format.write(text))]) {
        expect(
          error instanceof IdentifierSyntaxError ||
            error instanceof IdentifierConstraintError ||
            error instanceof IdentifierLimitError,
        ).toBe(true);
        expect((error as Error).message).not.toContain(secret.slice(0, 4));
        expect(JSON.stringify(Object.entries(error as object))).not.toContain(secret.slice(0, 4));
      }
    }
    // A library refusal handed arguments directly words them as the format's read does.
    const error = IDENTIFIER_READ_REFUSAL.syntax(
      '(a!)',
      1,
      3,
      format,
      'NOT_IDENTIFIER_CHARACTER',
      2,
      undefined,
      undefined,
    );
    expect(error).toStrictEqual(thrown(() => format.read('(a!)', 1, 3)));
    expect(error.message).toBe((thrown(() => format.read('(a!)', 1, 3)) as Error).message);
  });
});

describe('options a format cannot be made with', () => {
  it('are refused, a RangeError for a value out of range and a TypeError for one of no type', () => {
    const ranges: readonly object[] = [
      { maxLength: 0 },
      { maxLength: 2049 },
      { minLength: -1 },
      { minLength: 2049 },
      { minLength: 5, maxLength: 4 },
      { minLength: 1.5 },
      { maxLength: Number.NaN },
    ];
    for (const options of ranges) {
      expect(() => identifierFormat(options), JSON.stringify(options)).toThrow(RangeError);
    }
    const types: readonly unknown[] = [
      null,
      1,
      'a',
      { maxLength: '4' },
      { minLength: 1n },
      { profile: 'NFC' },
      { profile: null },
      { readRefusal: {} },
      { readRefusal: null },
      { readRefusal: { ...IDENTIFIER_READ_REFUSAL, limit: 1 } },
      { writeRefusal: { syntax: NEVER, length: NEVER } },
    ];
    for (const options of types) {
      expect(() => identifierFormat(options as never), String(options)).toThrow(TypeError);
    }
  });

  it('include a refusal lacking a method, which does not compile', () => {
    // @ts-expect-error a read refusal has three methods
    const lacking: IdentifierReadRefusal = { syntax: NEVER, length: NEVER };
    expect(() => identifierFormat({ readRefusal: lacking })).toThrow(TypeError);
  });

  it('include an incoherent profile, a RangeError', () => {
    expect(() =>
      identifierFormat({
        profile: { ...identifierProfile(), startBase: 'NONE' },
      }),
    ).toThrow(RangeError);
  });
});

describe('the fix round', () => {
  it('a length error carries the count beside the bound, the figure the refusal is handed', () => {
    const format = identifierFormat({ profile: NAMES, maxLength: 3 });
    const wide = '\u{10400}\u{10401}\u{10402}\u{10403}';
    expect(thrown(() => format.read(wide))).toMatchObject({
      constraint: 'MAX_LENGTH',
      count: 4,
      bound: 3,
    });
    expect(thrown(() => format.read(`(${wide})`, 1, 9))).toMatchObject({ count: 4, bound: 3 });
    expect(thrown(() => format.write(wide))).toMatchObject({ count: 4, bound: 3 });
    const least = identifierFormat({ profile: NAMES, minLength: 3 });
    expect(thrown(() => least.read('\u{10400}'))).toMatchObject({
      constraint: 'MIN_LENGTH',
      count: 1,
      bound: 3,
    });
    // Counted of the value in the profile's form: NFKC folds U+FB01 to two letters.
    const folded = identifierFormat({ profile: FOLDED, maxLength: 1 });
    expect(thrown(() => folded.read('\ufb01'))).toMatchObject({ count: 2, bound: 1 });
  });

  it('a range that is none throws RangeError from a quiet read of what is no text', () => {
    const format = STANDARD_IDENTIFIER_FORMAT;
    const value = () => 1;
    for (const [from, to] of [
      [2, 1],
      [-1, undefined],
      [0.5, undefined],
    ] as const) {
      expect(() => format.tryRead(1 as unknown as string, from, to)).toThrow(RangeError);
      expect(() => format.isValid(1 as unknown as string, from, to)).toThrow(RangeError);
      expect(() => format.isWritable(1 as unknown as string, from, to)).toThrow(RangeError);
      expect(() => format.tryReadString(1 as unknown as string, from, to)).toThrow(RangeError);
      expect(() => format.tryReadValue(1 as unknown as string, value, from, to)).toThrow(
        RangeError,
      );
    }
  });

  it('an absent range bound is undefined alone: null is a RangeError', () => {
    const none = null as unknown as number;
    const format = STANDARD_IDENTIFIER_FORMAT;
    for (const run of [
      () => format.read('ab', none),
      () => format.read('ab', 0, none),
      () => format.isValid('ab', none, none),
      () => format.tryRead('ab', none),
      () => format.isWritable('ab', 0, none),
      () => format.isValid(1 as unknown as string, none),
    ]) {
      expect(run).toThrow(RangeError);
    }
    expect(format.read('ab', undefined, undefined)).toBe('ab');
  });

  it('a profile made by hand is checked where the format is made, and never at a read', () => {
    const made = identifierProfile();
    const by = (change: Record<string, unknown>) => () =>
      identifierFormat({ profile: { ...made, ...change } });
    expect(by({ normalization: 'BOGUS' })).toThrow(RangeError);
    expect(by({ normalization: undefined })).toThrow(RangeError);
    expect(by({ startBase: 'XIDS' })).toThrow(RangeError);
    expect(by({ continueBase: undefined })).toThrow(RangeError);
    expect(by({ startAdd: [Number.NaN] })).toThrow(TypeError);
    expect(by({ startAdd: ['a'] })).toThrow(TypeError);
    expect(by({ medial: '-' })).toThrow(TypeError);
    // eslint-disable-next-line no-sparse-arrays
    expect(by({ exclude: [, 0x41] })).toThrow(TypeError);
    expect(by({ startAdd: [0x110000] })).toThrow(RangeError);
    expect(by({ startAdd: [-1] })).toThrow(RangeError);
    // A set out of order is read as the set it holds: the format answers as the profile made so.
    const unordered = identifierFormat({
      profile: { ...made, startAdd: [0x5f, 0x24, 0x5f] } as unknown as typeof made,
    });
    const ordered = identifierFormat({ profile: identifierProfile({ startAdd: '$_' }) });
    for (const text of ['_a', '$a', 'a', '-a']) {
      expect(unordered.isValid(text), text).toBe(ordered.isValid(text));
    }
    expect(Object.isFrozen(unordered.options.profile)).toBe(true);
    expect(unordered.options.profile.startAdd).toStrictEqual([0x24, 0x5f]);
    // A frozen profile whose frozen set is out of order is copied, and the set put in order.
    const frozen = Object.freeze({
      ...made,
      startAdd: Object.freeze([0x5f, 0x24]),
    }) as unknown as typeof made;
    const fromFrozen = identifierFormat({ profile: frozen });
    expect(fromFrozen.options.profile).not.toBe(frozen);
    expect(fromFrozen.options.profile.startAdd).toStrictEqual([0x24, 0x5f]);
    expect(fromFrozen.isValid('$a')).toBe(true);
    // A profile the library made is copied too: the format keeps no object of the caller's.
    const fromNames = identifierFormat({ profile: NAMES }).options.profile;
    expect(fromNames).not.toBe(NAMES);
    expect(fromNames).toStrictEqual(NAMES);
    expect(Object.isFrozen(fromNames) && Object.isFrozen(fromNames.startAdd)).toBe(true);
    // A profile whose member is a getter is read once, at the factory.
    let reads = 0;
    const shifting = {
      ...made,
      get normalization() {
        reads++;
        return reads === 1 ? 'NFC' : 'BOGUS';
      },
    } as unknown as typeof made;
    const format = identifierFormat({ profile: shifting });
    expect(format.isValid('a')).toBe(true);
    expect(format.read('a')).toBe('a');
    expect(reads).toBe(1);
  });
});

/** What a call answers, or the error it throws. */
function outcome(run: () => unknown): unknown {
  try {
    return run();
  } catch (error) {
    return error;
  }
}

/** An object whose `name` answers each of `values` in turn, the last again after them. */
function turning<T extends object>(base: T, name: string, values: readonly unknown[]): T {
  let asked = 0;
  return Object.defineProperty({ ...base }, name, {
    enumerable: true,
    get: () => values[Math.min(asked++, values.length - 1)],
  });
}

/** The answers of a format to a few texts: reads, checks and a write, or what each throws. */
function answers(format: ReturnType<typeof identifierFormat>): unknown[] {
  return ['_a', '1a', E_AND_ACUTE, 'a-b', 'ab', 'a'.repeat(5)].flatMap((text) => [
    outcome(() => format.read(text)),
    format.isValid(text),
    format.isWritable(text),
    outcome(() => format.write(text)),
  ]);
}

describe('the second fix round', () => {
  /** A switch a forged profile reads, and three forgeries over it. */
  function forgeries() {
    const live = { form: 'NFC' as unknown, start: 0x5f as unknown };
    const base = identifierProfile({ startAdd: '_', normalization: 'NFC' });
    // A getter inherited under a frozen object of own data.
    const inheritedFrom = Object.create(null, {
      normalization: { get: () => live.form },
      startAdd: { get: () => [live.start] },
    }) as object;
    const { normalization: _n, startAdd: _s, ...own } = base;
    const inherited = Object.freeze(Object.assign(Object.create(inheritedFrom) as object, own));
    // A proxy over a frozen target that lacks the members it answers.
    const proxied = new Proxy(Object.freeze({ ...own }), {
      get: (target, key): unknown =>
        key === 'normalization'
          ? live.form
          : key === 'startAdd'
            ? [live.start]
            : Reflect.get(target, key),
    });
    // A frozen set that holds an accessor at an index.
    const set: number[] = [0];
    Object.defineProperty(set, 0, { get: () => live.start, enumerable: true });
    Object.freeze(set);
    const indexed = Object.freeze({ ...base, startAdd: set });
    return { live, profiles: { inherited, proxied, indexed } };
  }

  it('a format keeps no profile of the caller: each forgery switched after build changes nothing', () => {
    for (const name of ['inherited', 'proxied', 'indexed'] as const) {
      const { live, profiles } = forgeries();
      const format = identifierFormat({ profile: profiles[name] as never });
      const before = answers(format);
      const stated = JSON.stringify(format.options);
      expect(format.read('_a'), name).toBe('_a');
      expect(format.isValid('1a'), name).toBe(false);
      for (const [form, start] of [
        ['NONE', 0x31],
        ['BOGUS', Number.NaN],
        ['NFKC', -1],
      ] as const) {
        live.form = form;
        live.start = start;
        expect(answers(format), `${name} ${form}`).toStrictEqual(before);
        expect(JSON.stringify(format.options), name).toBe(stated);
      }
      expect(Object.isFrozen(format.options.profile.startAdd)).toBe(true);
    }
  });

  it("a frozen set's own methods are never called, at build or at a read", () => {
    const calls: string[] = [];
    const set = [0x24, 0x5f];
    const medial = [0x2d];
    for (const method of ['filter', 'some', 'every', 'map', 'includes', 'indexOf', 'forEach']) {
      Object.defineProperty(set, method, {
        value: (...args: unknown[]) => {
          calls.push(method);
          return (Array.prototype as unknown as Record<string, (...a: unknown[]) => unknown>)[
            method
          ]?.apply(set, args);
        },
      });
    }
    Object.defineProperty(set, Symbol.iterator, {
      value: () => {
        calls.push('iterator');
        return [][Symbol.iterator]();
      },
    });
    Object.freeze(set);
    Object.setPrototypeOf(medial, Object.getPrototypeOf(set) as object);
    for (const key of Reflect.ownKeys(set)) {
      if (key !== 'length' && key !== '0' && key !== '1') {
        Object.defineProperty(medial, key, Object.getOwnPropertyDescriptor(set, key) ?? {});
      }
    }
    Object.freeze(medial);
    const profile = Object.freeze({ ...NAMES, startAdd: set, medial });
    const format = identifierFormat({ profile });
    expect(format.read('$a')).toBe('$a');
    expect(outcome(() => format.read('1a'))).toBeInstanceOf(IdentifierSyntaxError);
    expect(format.isValid('_a')).toBe(true);
    expect(format.write('_a')).toBe('_a');
    expect(calls).toStrictEqual([]);
  });

  it('a factory reads each option once, and builds the format of the first value it read', () => {
    const turns: readonly (readonly [string, readonly unknown[]])[] = [
      ['profile', [NAMES, FOLDED]],
      ['profile', [NAMES, { startBase: 'BOGUS' }]],
      ['minLength', [2, 9_000]],
      ['maxLength', [4, 100_000]],
      ['maxLength', [4, 0]],
      ['maxLength', [100_000, 4]],
      ['readRefusal', [IDENTIFIER_READ_REFUSAL, null]],
      ['writeRefusal', [IDENTIFIER_WRITE_REFUSAL, {}]],
    ];
    for (const [name, values] of turns) {
      const built = outcome(() => identifierFormat(turning({}, name, values)));
      const first = outcome(() => identifierFormat({ [name]: values[0] }));
      if (first instanceof Error) {
        expect(built, name).toBeInstanceOf(Error);
        continue;
      }
      const made = built as ReturnType<typeof identifierFormat>;
      const expected = first as ReturnType<typeof identifierFormat>;
      expect(made.options, name).toStrictEqual(expected.options);
      expect(answers(made), name).toStrictEqual(answers(expected));
    }
  });

  it('a refusal method reassigned after the format is made changes nothing', () => {
    const mine = { ...IDENTIFIER_READ_REFUSAL, syntax: () => new SyntaxError('first') };
    const format = identifierFormat({ readRefusal: mine });
    mine.syntax = () => new SyntaxError('second');
    expect(() => format.read('1a')).toThrow('first');
    const write = { ...IDENTIFIER_WRITE_REFUSAL, length: () => new RangeError('first') };
    const writer = identifierFormat({ maxLength: 1, writeRefusal: write });
    write.length = () => new RangeError('second');
    expect(() => writer.write('ab')).toThrow('first');
  });

  it('a refusal whose method is a getter answering two functions keeps the first', () => {
    const readRefusal = turning({ ...IDENTIFIER_READ_REFUSAL }, 'syntax', [
      () => new SyntaxError('first'),
      () => new SyntaxError('second'),
    ]);
    const format = identifierFormat({ readRefusal });
    expect(() => format.read('1a')).toThrow('first');
    expect(() => format.read('2a')).toThrow('first');
    const notAFunction = turning({ ...IDENTIFIER_READ_REFUSAL }, 'limit', [1, () => new Error()]);
    expect(() => identifierFormat({ readRefusal: notAFunction })).toThrow(TypeError);
  });

  it("a refusal's method is called with the caller's object as this", () => {
    const seen: unknown[] = [];
    const readRefusal: IdentifierReadRefusal & { readonly mark: string } = {
      ...IDENTIFIER_READ_REFUSAL,
      mark: 'mine',
      syntax(this: unknown) {
        seen.push(this);
        return new SyntaxError('mine');
      },
    };
    expect(() => identifierFormat({ readRefusal }).read('1a')).toThrow('mine');
    expect(seen).toStrictEqual([readRefusal]);
    expect(() =>
      identifierFormat({ readRefusal: null as unknown as IdentifierReadRefusal }),
    ).toThrow(TypeError);
  });
});

describe('what is no text, and a profile declared', () => {
  /** Things that are no string, each counting every call of the caller's methods it carries. */
  function noTexts(calls: string[]): readonly (readonly [string, unknown])[] {
    const count = (name: string, answer: () => unknown) => (): unknown => {
      calls.push(name);
      return answer();
    };
    const octets = new TextEncoder().encode('_ab_');
    const atOffset = new Uint8Array(octets.buffer, 1, 2);
    const detached = new Uint8Array(new TextEncoder().encode('ab').buffer);
    (detached.buffer as ArrayBuffer & { transfer(): ArrayBuffer }).transfer();
    const resizable = new (
      ArrayBuffer as unknown as new (
        length: number,
        options: { maxByteLength: number },
      ) => ArrayBuffer & { resize(length: number): void }
    )(4, { maxByteLength: 8 });
    const outOfBounds = new Uint8Array(resizable, 2, 2);
    resizable.resize(1);
    class Lying extends Uint8Array {}
    Object.defineProperty(Lying, Symbol.species, { get: count('species', () => Uint8Array) });
    const lying = Object.defineProperties(new Lying([97, 98]), {
      [Symbol.iterator]: { value: count('iterator', () => [97][Symbol.iterator]()) },
      subarray: { value: count('subarray', () => new Uint8Array([97])) },
    });
    const sparse: unknown[] = [];
    sparse[1] = 'a';
    class Listed extends Array<string> {}
    const listed = Listed.from(['a', 'b']);
    const iterated = ['a', 'b'];
    Object.defineProperty(iterated, Symbol.iterator, {
      value: count('iterator', () => ['a'][Symbol.iterator]()),
    });
    const revocable = Proxy.revocable({}, {});
    revocable.revoke();
    const boxed = Object.defineProperties(Object('ab') as object, {
      [Symbol.iterator]: { value: count('iterator', () => ['a'][Symbol.iterator]()) },
      toString: { value: count('toString', () => 'ab') },
      valueOf: { value: count('valueOf', () => 'ab') },
    });
    return [
      ['octets', octets],
      ['a view at an offset', atOffset],
      ['a view over a detached buffer', detached],
      ['a view out of its shrunk buffer', outOfBounds],
      ['a view of length 0', new Uint8Array(0)],
      ['a Uint8Array whose iterator, subarray and species lie', lying],
      ['a sparse Array', sparse],
      ['an Array subclass', listed],
      ['an Array with its own iterator', iterated],
      ['a revoked proxy', revocable.proxy],
      ['a String object with its own iterator and toString', boxed],
    ];
  }

  it('a check answers false and a quiet read undefined, and a read or a write throws TypeError', () => {
    const calls: string[] = [];
    const never: IdentifierValue<unknown> = () => {
      calls.push('value');
      return 1;
    };
    for (const format of [STANDARD_IDENTIFIER_FORMAT, identifierFormat({ profile: FOLDED })]) {
      for (const [name, given] of noTexts(calls)) {
        const text = given as string;
        expect(format.isValid(text), name).toBe(false);
        expect(format.isWritable(text), name).toBe(false);
        expect(format.isWritable(text, 0, 1), name).toBe(false);
        expect(format.tryRead(text), name).toBeUndefined();
        expect(format.tryReadString(text), name).toBeUndefined();
        expect(format.tryReadValue(text, never), name).toBeUndefined();
        expect(() => format.read(text), name).toThrow(TypeError);
        expect(() => format.readString(text), name).toThrow(TypeError);
        expect(() => format.readValue(text, never), name).toThrow(TypeError);
        expect(() => format.write(text), name).toThrow(TypeError);
      }
    }
    expect(calls).toStrictEqual([]);
  });

  it('identifierProfile and identifierProfileOf read each member once and call none of its code', () => {
    const turns: readonly (readonly [string, readonly unknown[]])[] = [
      ['start', ['ASCII', 'BOGUS']],
      ['continue', ['ASCII', 'NONE']],
      ['startAdd', ['_', '1']],
      ['continueAdd', ['-', '\u0000']],
      ['medial', ['.', 'a']],
      ['exclude', ['z', '']],
      ['normalization', ['NFKC_CASEFOLD', 'BOGUS']],
    ];
    const whole = { start: 'XID', continue: 'XID', normalization: 'NFC' } as const;
    for (const [name, values] of turns) {
      const first = identifierProfile({ [name]: values[0] });
      expect(identifierProfile(turning({}, name, values)), name).toStrictEqual(first);
      const of = identifierProfileOf(turning(whole, name, values));
      expect(of, name).toStrictEqual(identifierProfileOf({ ...whole, [name]: values[0] }));
    }
    const calls: string[] = [];
    const boxed = Object.defineProperties(Object('_') as object, {
      [Symbol.iterator]: {
        value: () => {
          calls.push('iterator');
          return ['_'][Symbol.iterator]();
        },
      },
    });
    const worded = {
      toString: () => {
        calls.push('toString');
        return 'XID';
      },
      [Symbol.toPrimitive]: () => {
        calls.push('toPrimitive');
        return 'XID';
      },
    };
    for (const set of ['startAdd', 'continueAdd', 'medial', 'exclude']) {
      expect(() => identifierProfile({ [set]: boxed }), set).toThrow(TypeError);
      expect(() => identifierProfile({ [set]: ['_'] }), set).toThrow(TypeError);
    }
    expect(() => identifierProfile({ start: worded as never })).toThrow(
      'an object is no identifier base',
    );
    expect(() => identifierProfile({ normalization: worded as never })).toThrow(
      'an object is no normalization form',
    );
    expect(() => normalize(worded as never, 'a')).toThrow('an object is no normalization form');
    expect(() => normalize(Symbol('NFC') as never, 'a')).toThrow('a symbol is no normalization');
    expect(calls).toStrictEqual([]);
  });
});

describe('a profile read while the format is made', () => {
  const TEXTS = ['_a', 'a$', 'a.b', 'ab', 'Ab', 'a', E_AND_ACUTE, '1a', '2a'];

  /** What a format answers of a few texts: each read, check and write, or what each throws. */
  function asked(format: ReturnType<typeof identifierFormat>): unknown[] {
    return TEXTS.flatMap((text) => [
      outcome(() => format.read(text)),
      format.isValid(text),
      format.isWritable(text),
      outcome(() => format.write(text)),
    ]);
  }

  /** A profile whose `name` answers `first`, then `second` at every later read, and its reads. */
  function turningProfile(name: string, first: unknown, second: unknown) {
    const reads = { count: 0 };
    const profile = Object.defineProperty({ ...identifierProfile() }, name, {
      enumerable: true,
      get: () => (reads.count++ === 0 ? first : second),
    });
    return { profile, reads };
  }

  it.each([
    ['startBase', 'ASCII', 'BOGUS'],
    ['continueBase', 'ASCII', 'BOGUS'],
    ['normalization', 'NFKC_CASEFOLD', 'BOGUS'],
    ['startAdd', [0x5f], [Number.NaN]],
    ['continueAdd', [0x24], [Number.NaN]],
    ['medial', [0x2e], [Number.NaN]],
    ['exclude', [0x61], [Number.NaN]],
  ] as const)(
    'each member is read once: %s answering two values in turn',
    (name, first, second) => {
      const { profile, reads } = turningProfile(name, first, second);
      const format = identifierFormat({ profile: profile });
      expect(reads.count, name).toBe(1);
      const expected = identifierFormat({
        profile: { ...identifierProfile(), [name]: first },
      });
      expect(format.options, name).toStrictEqual(expected.options);
      expect(asked(format), name).toStrictEqual(asked(expected));
    },
  );

  /** A code point each set may hold in a coherent profile, and a second. */
  const HELD = {
    startAdd: [0x5f, 0x24],
    continueAdd: [0x5f, 0x24],
    medial: [0x2e, 0x2d],
    exclude: [0x5f, 0x24],
  } as const;

  it.each(['startAdd', 'continueAdd', 'medial', 'exclude'] as const)(
    'an element of %s is read once: a code point, then NaN',
    (name) => {
      const [held] = HELD[name];
      let reads = 0;
      const set: number[] = [0];
      Object.defineProperty(set, 0, {
        enumerable: true,
        get: () => (reads++ === 0 ? held : Number.NaN),
      });
      const format = identifierFormat({ profile: { ...identifierProfile(), [name]: set } });
      expect(reads, name).toBe(1);
      expect(format.options.profile[name], name).toStrictEqual([held]);
      const expected = identifierFormat({ profile: { ...identifierProfile(), [name]: [held] } });
      expect(asked(format), name).toStrictEqual(asked(expected));
    },
  );

  it.each(['startAdd', 'continueAdd', 'medial', 'exclude'] as const)(
    'the length of %s is read once: 1, then 2',
    (name) => {
      let reads = 0;
      const set = new Proxy([...HELD[name]], {
        get: (target, key): unknown =>
          key === 'length' ? (reads++ === 0 ? 1 : 2) : Reflect.get(target, key),
      });
      const format = identifierFormat({ profile: { ...identifierProfile(), [name]: set } });
      expect(reads, name).toBe(1);
      expect(format.options.profile[name], name).toStrictEqual([HELD[name][0]]);
    },
  );
});

describe("the host's answer that it knows no property", () => {
  it('is undefined for a SyntaxError alone, and any other error passes through', () => {
    expect(hostPropertyIfKnown('Script=NoSuchScript')).toBeUndefined();
    const host = globalThis.RegExp;
    const fault = new RangeError('Maximum call stack size exceeded');
    globalThis.RegExp = function () {
      throw fault;
    } as unknown as RegExpConstructor;
    try {
      expect(() => hostPropertyIfKnown('Script=Latin')).toThrow(fault);
    } finally {
      globalThis.RegExp = host;
    }
    expect(hostPropertyIfKnown('Script=Latin')?.(0x61)).toBe(true);
  });
});

describe('a base or a form that is a function', () => {
  it('is named by its kind, and its toString is never called', () => {
    let calls = 0;
    const given = Object.assign(() => 'XID', {
      toString: () => {
        calls++;
        return 'XID';
      },
    });
    expect(() => identifierProfile({ start: given as never })).toThrow(
      'a function is no identifier base',
    );
    expect(() => identifierProfile({ continue: given as never })).toThrow(
      'a function is no identifier base',
    );
    expect(() => identifierProfile({ normalization: given as never })).toThrow(
      'a function is no normalization form',
    );
    expect(() => normalize(given as never, 'a')).toThrow('a function is no normalization form');
    expect(calls).toBe(0);
  });
});
