import { codePointLength } from '@ltr8/unicode-units';
import { describe, expect, it } from 'vitest';
import {
  IdentifierConstraintError,
  IdentifierLimitError,
  IdentifierSyntaxError,
  identifierFormat,
  type IdentifierFormat,
  type IdentifierFormatOptions,
} from '../src/identifier-format.js';
import {
  identifierProfile,
  identifierProfileOf,
  identifierViolation,
} from '../src/identifier-profile.js';
import { isNormalized, normalize, type Normalization } from '../src/normalization.js';
import { scanOfEveryPrefix } from './written-scan.js';
import { refusalOf } from './refusal-of.js';

function cp(...points: number[]): string {
  return String.fromCodePoint(...points);
}

/** Whole numbers below the one asked for, the same in every run. */
function randomFrom(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % below;
  };
}

const FORMS: readonly Normalization[] = [
  'NONE',
  'NFC',
  'NFD',
  'NFKC',
  'NFKD',
  'NFKC_CASEFOLD',
  'ASCII_CASEFOLD',
];

const E_ACUTE = cp(0xe9);
const E_AND_ACUTE = cp(0x65, 0x301);

type Lengths = Omit<IdentifierFormatOptions, 'profile' | 'readRefusal' | 'writeRefusal'>;

function parser(normalization: Normalization, lengths: Lengths = {}): IdentifierFormat {
  return identifierFormat({
    profile: identifierProfile({ startAdd: '$', medial: '-', normalization }),
    ...lengths,
  });
}

/** What `parse` answers: the value, or what its error carries, in the shape `refusal` answers. */
function read(by: IdentifierFormat, text: string): unknown {
  try {
    return by.read(text);
  } catch (error) {
    if (error instanceof IdentifierSyntaxError) {
      const { rule, index } = error;
      return { rule, index };
    }
    if (error instanceof IdentifierConstraintError) {
      const { constraint, bound } = error;
      return bound === undefined ? { constraint } : { constraint, bound };
    }
    if (error instanceof IdentifierLimitError) {
      const { limit, bound, index } = error;
      return { limit, bound, index };
    }
    throw error;
  }
}

/** The refusal of a text shorter than `minLength`, which is `bound`. */
function tooShort(bound: number): unknown {
  return { constraint: 'MIN_LENGTH', bound };
}

/** The refusal of a text longer than `maxLength`, which is `bound`. */
function tooLong(bound: number): unknown {
  return { constraint: 'MAX_LENGTH', bound };
}

/** The refusal of a text over the input ceiling, whose 8,193rd code point is at `index`. */
function overCeiling(index = 8192): unknown {
  return { limit: 'INPUT_LENGTH', bound: 8192, index };
}

/** The refusal of a text with more than 30 marks in a row, whose first mark is at `index`. */
function overMarks(index: number): unknown {
  return { limit: 'MARKS_IN_A_ROW', bound: 30, index };
}

describe('a parser of identifiers', () => {
  it('answers the text in the form of the profile', () => {
    expect(parser('NFC').read(`caf${E_AND_ACUTE}`)).toBe(`caf${E_ACUTE}`);
    expect(parser('NFD').read(`caf${E_ACUTE}`)).toBe(`caf${E_AND_ACUTE}`);
    expect(parser('NFKC').read(`${cp(0xfb01)}le`)).toBe('file');
    expect(parser('NFKC_CASEFOLD').read(`Stra${cp(0xdf)}e`)).toBe('strasse');
    expect(parser('ASCII_CASEFOLD').read('Content-Type')).toBe('content-type');
    expect(parser('NONE').read(`caf${E_AND_ACUTE}`)).toBe(`caf${E_AND_ACUTE}`);
  });

  it('refuses with a rule and an index into the text, where the form changed it too', () => {
    const nfc = parser('NFC');
    const zwnj = cp(0x200c);
    expect(read(nfc, '')).toEqual({ rule: 'EMPTY', index: 0 });
    expect(read(nfc, '2nd')).toEqual({ rule: 'NOT_START_CHARACTER', index: 0 });
    expect(read(nfc, `ad${zwnj}min`)).toEqual({ rule: 'JOINER_OUT_OF_CONTEXT', index: 2 });
    expect(read(nfc, 'a--b')).toEqual({ rule: 'MEDIAL_AFTER_MEDIAL', index: 2 });
    expect(read(nfc, 'a b')).toEqual({ rule: 'NOT_IDENTIFIER_CHARACTER', index: 1 });
    expect(read(nfc, 'a-')).toEqual({ rule: 'MEDIAL_AT_END', index: 1 });

    for (const [tail, rule, index] of [
      [`${zwnj}b`, 'JOINER_OUT_OF_CONTEXT', 1],
      ['--', 'MEDIAL_AFTER_MEDIAL', 2],
      ['!', 'NOT_IDENTIFIER_CHARACTER', 1],
      ['-', 'MEDIAL_AT_END', 1],
    ] as const) {
      // The run of e and U+0301 is one character in the form, and is refused at its start.
      expect(read(nfc, `${E_AND_ACUTE}${tail}`)).toEqual({ rule, index: index + 1 });
    }
    expect(read(nfc, `2${E_AND_ACUTE}`)).toEqual({ rule: 'NOT_START_CHARACTER', index: 0 });
    expect(read(parser('NFKC_CASEFOLD'), cp(0xad, 0xad))).toEqual({ rule: 'EMPTY', index: 0 });
  });

  it('refuses at the character written that the refused character of the value came from', () => {
    // U+FDFA is four words and the spaces between them in NFKC, the first space at index 4 of the
    // value, and the character written is U+FDFA at index 1 of the text.
    const refusal = refusalOf(parser('NFKC'), `a${cp(0xfdfa)}!`);
    expect(refusal).toEqual({ rule: 'NOT_IDENTIFIER_CHARACTER', index: 1 });
  });

  it('refuses a lone surrogate before anything else of the text, whatever the form and profile', () => {
    // U+200C removed joins the halves of U+1D400, whose form is `a`, and those of U+20000, its own.
    for (const normalization of FORMS) {
      const adding = identifierProfile({
        startAdd: '\uD835\uD840',
        continueAdd: '\uDC00',
        normalization,
      });
      expect(identifierViolation(adding, '\uD835')).toBeUndefined();
      for (const each of [parser(normalization), identifierFormat({ profile: adding })]) {
        for (const [broken, index] of [
          ['\uD835', 0],
          ['\uD835\u200C\uDC00', 0],
          ['\uD840\u200C\uDC00', 0],
          ['\uDC00\uD835', 0],
          ['\uD835A', 0],
          ['b\uD835\u00AD\uDC00', 1],
          ['1\uD835', 1],
          ['A\uDC00', 1],
          ['e\u0301!\uD840', 3],
          ['\uD840\uDC00\uDC00', 2],
          ['\uFDFA\uD840\uD840\uDC00', 1],
        ] as const) {
          const rule = index === 0 ? 'NOT_START_CHARACTER' : 'NOT_IDENTIFIER_CHARACTER';
          expect(read(each, broken)).toEqual({ rule, index });
          expect(each.isValid(broken)).toBe(false);
        }
      }
    }
    expect(() => parser('NFKC_CASEFOLD').read('b\uD835\u200C\uDC00')).toThrow(
      /^the character at index 1 cannot appear in an identifier$/,
    );
  });

  it('makes a value that is in the form of every well-formed text', () => {
    // Why a parser gives no NOT_NORMALIZED, and does not ask. The characters are those a form changes, and the marks, whose order it does: the ones that could
    // leave a value out of its form.
    const characters: string[] = [];
    for (let codePoint = 0; codePoint <= 0x10ffff; codePoint++) {
      const character = cp(codePoint);
      if (/\p{Surrogate}/u.test(character)) continue;
      if (
        /\p{Mn}/u.test(character) ||
        !isNormalized('NFKC_CASEFOLD', character) ||
        !isNormalized('NFD', character)
      ) {
        characters.push(character);
      }
    }
    const random = randomFrom(31);
    for (const form of FORMS) {
      for (let i = 0; i < 50_000; i++) {
        let text = '';
        for (let length = 1 + random(6); length > 0; length--) {
          text += characters[random(characters.length)] ?? '';
        }
        const value = normalize(form, text);
        if (!isNormalized(form, value)) expect.fail(JSON.stringify(text));
      }
    }
  });
});

describe('the length of a value', () => {
  /** Letters of one to four bytes of UTF-8, each one code point. */
  const LETTERS = ['a', cp(0x5d0), cp(0x4e00), cp(0x10000)];

  function countsAs(text: string, codePoints: number): void {
    for (let length = 1; length <= codePoints + 2; length++) {
      const what = `${JSON.stringify(text)} as ${String(length)}`;
      const atLeast = refusalOf(parser('NONE', { minLength: length }), text);
      const atMost = refusalOf(parser('NONE', { maxLength: length }), text);
      expect(atLeast !== undefined && 'constraint' in atLeast, what).toBe(codePoints < length);
      expect(atMost !== undefined && 'constraint' in atMost, what).toBe(codePoints > length);
      if (codePoints < length) expect(atLeast).toEqual(tooShort(length));
      if (codePoints > length) expect(atMost).toEqual(tooLong(length));
    }
  }

  it('is in code points', () => {
    for (const letter of LETTERS) {
      for (let count = 0; count <= 9; count++) {
        countsAs(letter.repeat(count), count);
        countsAs(`a${letter.repeat(count)}${cp(0x7ff)}`, 2 + count);
      }
    }
    for (const codePoint of [0x7f, 0x80, 0x7ff, 0x800, 0xffff, 0x10000, 0x10ffff]) {
      countsAs(cp(codePoint), 1);
    }
  });

  it('is not in bytes of UTF-8', () => {
    // Six bytes and two code points, and four bytes and one.
    const by = parser('NONE', { maxLength: 2 });
    expect(read(by, cp(0x4e00, 0x4e01))).toBe(cp(0x4e00, 0x4e01));
    expect(read(by, cp(0x4e00, 0x4e01, 0x4e02))).toEqual(tooLong(2));
    expect(read(parser('NONE', { maxLength: 1 }), cp(0x20000))).toBe(cp(0x20000));
    expect(read(parser('NONE', { minLength: 2 }), cp(0x4e00))).toEqual(tooShort(2));
    expect(read(parser('NONE', { minLength: 2 }), cp(0x20000))).toEqual(tooShort(2));
  });

  it('is not judged of a text with a lone surrogate, which has no value', () => {
    for (const [text, index] of [
      ['\uD840', 0],
      ['\uDC00\uD840', 0],
      ['a\uD840', 1],
      ['ab\uD840\uD840\uDC00', 2],
    ] as const) {
      const rule = index === 0 ? 'NOT_START_CHARACTER' : 'NOT_IDENTIFIER_CHARACTER';
      for (const by of [parser('NONE', { minLength: 6 }), parser('NFC', { maxLength: 1 })]) {
        expect(read(by, text)).toEqual({ rule, index });
        expect(refusalOf(by, text)).toEqual({ rule, index });
      }
    }
  });

  it('is of the value and not of the text', () => {
    const folding = parser('NFKC_CASEFOLD', { maxLength: 2 });
    expect(read(folding, cp(0xfb03, 0xfb01))).toEqual(tooLong(2));
    expect(read(parser('NFKC_CASEFOLD', { maxLength: 5 }), cp(0xfb03, 0xfb01))).toBe('ffifi');
    const nfc = parser('NFC', { maxLength: 1 });
    expect(read(nfc, E_AND_ACUTE)).toBe(E_ACUTE);
    expect(read(nfc, `${E_AND_ACUTE}${E_AND_ACUTE}`)).toEqual(tooLong(1));
    expect(read(parser('NFC', { minLength: 2 }), E_AND_ACUTE)).toEqual(tooShort(2));
    expect(read(parser('NFD', { maxLength: 1 }), E_ACUTE)).toEqual(tooLong(1));
    // 128 soft hyphens are no value under NFKC_CASEFOLD: below a minLength, and else EMPTY.
    const hyphens = cp(0xad).repeat(128);
    expect(read(parser('NFKC_CASEFOLD', { minLength: 1 }), hyphens)).toEqual(tooShort(1));
    expect(read(parser('NFKC_CASEFOLD'), hyphens)).toEqual({ rule: 'EMPTY', index: 0 });
    expect(read(parser('NFKC_CASEFOLD', { maxLength: 1 }), `${hyphens}a${hyphens}`)).toBe('a');
  });

  it('is at most 256 unless it is set, and 2,048 where it is', () => {
    for (const by of [parser('NONE'), parser('NONE', { maxLength: 2048 })]) {
      for (const letter of LETTERS) {
        const longest = letter.repeat(by.options.maxLength);
        expect(read(by, longest)).toBe(longest);
        expect(read(by, longest + letter)).toEqual(tooLong(by.options.maxLength));
      }
    }
  });

  it('refuses a value before the profile is asked of it', () => {
    const by = parser('NONE', { minLength: 2, maxLength: 5 });
    expect(read(by, '1')).toEqual(tooShort(2));
    expect(read(by, '')).toEqual(tooShort(2));
    expect(read(by, '1 2 3 ')).toEqual(tooLong(5));
    expect(read(by, '1 2 3')).toEqual({ rule: 'NOT_START_CHARACTER', index: 0 });
  });
});

describe('the input ceiling', () => {
  /** Letters of one to four bytes of UTF-8, each one code point. */
  const LETTERS = ['a', cp(0x5d0), cp(0x4e00), cp(0x10000)];

  it('refuses a text of more than 8,192 code points as a limit, whatever the options', () => {
    for (const letter of LETTERS) {
      const most = letter.repeat(8192);
      const index = letter.length * 8192;
      for (const form of FORMS) {
        for (const lengths of [{}, { maxLength: 1 }, { minLength: 2048, maxLength: 2048 }]) {
          const by = parser(form, lengths);
          expect(read(by, most)).not.toEqual(overCeiling(index));
          for (const over of [`${most}${letter}`, `${most}!`, `${most}${most}`]) {
            expect(read(by, over)).toEqual(overCeiling(index));
            expect(refusalOf(by, over)).toEqual(overCeiling(index));
            expect(by.tryRead(over)).toBeUndefined();
            expect(by.isValid(over)).toBe(false);
          }
        }
      }
    }
  });

  it('is judged first: before a lone surrogate, the value and the profile', () => {
    const by = parser('NFC', { minLength: 2048, maxLength: 2048 });
    expect(read(by, `\uD840${'a'.repeat(8192)}`)).toEqual(overCeiling());
    expect(read(by, `${'1'.repeat(8192)}\uDC00`)).toEqual(overCeiling());
    expect(read(by, `!${E_AND_ACUTE.repeat(4096)}`)).toEqual(overCeiling());
    expect(read(by, `${'a'.repeat(8191)}\uDC00`)).toEqual({
      rule: 'NOT_IDENTIFIER_CHARACTER',
      index: 8191,
    });
  });

  it('counts the text, a lone surrogate as one, and not the value', () => {
    const folding = parser('NFKC_CASEFOLD');
    expect(read(folding, `a${cp(0xad).repeat(8191)}`)).toBe('a');
    expect(read(folding, `a${cp(0xad).repeat(8192)}`)).toEqual(overCeiling());
    expect(read(parser('NFKC'), cp(0xfdfa).repeat(8192))).toEqual(tooLong(256));
    expect(read(parser('NONE'), '\uD840'.repeat(8192))).toEqual({
      rule: 'NOT_START_CHARACTER',
      index: 0,
    });
    expect(read(parser('NONE'), '\uD840'.repeat(8193))).toEqual(overCeiling());
    const pairs = cp(0x10000).repeat(8192);
    expect(read(parser('NONE'), `${pairs}\uD840`)).toEqual(overCeiling(16_384));
    expect(read(parser('NONE'), `\uD840${pairs}`)).toEqual(overCeiling(16_383));
  });

  it('refuses a long text at once', () => {
    // The host sorts these marks in time that grows with the square of their number, so one
    // `identifierViolation` of the text takes seconds. 7,000 reads of it fit in the limit here.
    const marks = `a${cp(0x301, 0x323).repeat(65_536)}`;
    expect(marks).toHaveLength(131_073);
    const start = performance.now();
    for (const form of FORMS) {
      const by = parser(form, { maxLength: 2048 });
      for (let i = 0; i < 250; i++) {
        expect(refusalOf(by, marks)).toEqual(overCeiling());
        expect(read(by, marks)).toEqual(overCeiling());
        expect(by.tryRead(marks)).toBeUndefined();
        expect(by.isValid(marks)).toBe(false);
        expect(performance.now() - start).toBeLessThan(2_000);
      }
    }
  });
});

describe('marks in a row', () => {
  const ACUTE = cp(0x301);
  /** Marks of each kind: `Mn`, `Mc`, `Me`, one beyond U+FFFF, and the two sound marks. */
  const MARKS = [ACUTE, cp(0x903), cp(0x20dd), cp(0x1d165), cp(0xff9e), cp(0xff9f)];

  /** A refusal for marks in a row, wherever the run. */
  const A_RUN: unknown = expect.objectContaining({ limit: 'MARKS_IN_A_ROW' });

  /** Each way in answers `answer` for `text`: the value it reads as, or the refusal. */
  function answers(by: IdentifierFormat, text: string, answer: unknown): void {
    const reads = typeof answer === 'string';
    expect(read(by, text)).toEqual(answer);
    expect(refusalOf(by, text)).toEqual(reads ? undefined : answer);
    expect(by.tryRead(text)).toBe(reads ? answer : undefined);
    expect(by.isValid(text)).toBe(reads);
  }

  it('reads 30 marks in a row and refuses 31 as a limit at the first, under every form', () => {
    for (const form of FORMS) {
      for (const lengths of [{}, { maxLength: 2048 }]) {
        const by = parser(form, lengths);
        const most = `q${ACUTE.repeat(30)}`;
        answers(by, most, normalize(form, most));
        answers(by, `q${ACUTE.repeat(31)}`, overMarks(1));
        const two = `q${ACUTE.repeat(30)}r${ACUTE.repeat(30)}`;
        answers(by, two, normalize(form, two));
        answers(by, ACUTE.repeat(31), overMarks(0));
        answers(by, `ab${ACUTE.repeat(30)}c${ACUTE.repeat(31)}`, overMarks(33));
      }
    }
  });

  it('counts a mark of each kind, the sound marks among them, at its index in UTF-16 units', () => {
    const by = parser('NONE');
    for (const mark of MARKS) {
      expect(refusalOf(by, `q${mark.repeat(30)}`)).not.toEqual(A_RUN);
      expect(refusalOf(by, `q${mark.repeat(31)}`)).toEqual(overMarks(1));
      expect(refusalOf(by, `${cp(0x10000)}${mark.repeat(31)}`)).toEqual(overMarks(2));
    }
    const mixed = MARKS.join('').repeat(5) + ACUTE;
    expect(codePointLength(mixed)).toBe(31);
    expect(refusalOf(by, `q${mixed}`)).toEqual(overMarks(1));
    expect(refusalOf(by, `q${mixed.slice(ACUTE.length)}`)).not.toEqual(overMarks(1));
  });

  it('passes over a default ignorable that is no mark, and counts one that is', () => {
    const by = parser('NONE');
    // A soft hyphen, a joiner, a word joiner, a tag, and two that no version assigns.
    for (const ignorable of [0xad, 0x200d, 0x2060, 0xe0001, 0x2065, 0xe0fff].map((c) => cp(c))) {
      const split = `q${ACUTE.repeat(15)}${ignorable}${ACUTE.repeat(16)}`;
      expect(refusalOf(by, split)).toEqual(overMarks(1));
      expect(refusalOf(by, `q${ignorable.repeat(40)}${ACUTE.repeat(31)}`)).toEqual(
        overMarks(1 + 40 * ignorable.length),
      );
      expect(
        refusalOf(by, `q${ACUTE.repeat(15)}${ignorable.repeat(100)}${ACUTE.repeat(15)}`),
      ).not.toEqual(A_RUN);
    }
    // A grapheme joiner and two variation selectors, each a mark.
    for (const mark of [0x34f, 0xfe0f, 0xe0100].map((c) => cp(c))) {
      expect(refusalOf(by, `q${ACUTE.repeat(30)}${mark}`)).toEqual(overMarks(1));
      expect(refusalOf(parser('NFKC_CASEFOLD'), `q${ACUTE.repeat(30)}${mark}`)).toEqual(
        overMarks(1),
      );
    }
  });

  it('ends a run at anything else', () => {
    const by = parser('NONE', { maxLength: 2048 });
    for (const end of ['r', '7', '_', ' ', '!', '\t', cp(0xfffd), cp(0x309b)]) {
      const text = `q${ACUTE.repeat(30)}${end}${ACUTE.repeat(30)}`;
      expect(refusalOf(by, text), JSON.stringify(end)).not.toEqual(A_RUN);
    }
  });

  it('counts the text as written, and not its form', () => {
    const DIALYTIKA_TONOS = cp(0x344);
    for (const form of FORMS) {
      const by = parser(form, { maxLength: 2048 });
      // Two marks in NFD each, and so 32 and 62 marks in a row in the value.
      expect(by.isValid(`q${DIALYTIKA_TONOS.repeat(16)}`)).toBe(true);
      expect(by.isValid(`${cp(0x1f82)}${DIALYTIKA_TONOS.repeat(30)}`)).toBe(true);
      expect(refusalOf(by, `${cp(0x1f82)}${DIALYTIKA_TONOS.repeat(31)}`)).toEqual(overMarks(1));
      // A grapheme joiner that NFKC_CASEFOLD removes counts all the same.
      expect(refusalOf(by, `q${cp(0x34f).repeat(31)}`)).toEqual(overMarks(1));
    }
  });

  it('reads a text whose value, lengthened past 30 marks in a row, would not read again', () => {
    const text = `q${cp(0xff9e, 0xff9f, 0x34e)}${cp(0x344).repeat(27)}`;
    for (const form of FORMS) {
      const by = parser(form);
      const value = by.read(text);
      const kept = form === 'NONE' || form === 'ASCII_CASEFOLD';
      expect(refusalOf(by, value)).toEqual(kept ? undefined : overMarks(1));
    }
  });

  it('follows the ceiling and a lone surrogate, and precedes the form, lengths, profile', () => {
    const run = ACUTE.repeat(31);
    for (const form of FORMS) {
      const by = parser(form, { minLength: 2048, maxLength: 2048 });
      expect(read(by, `q${run}${'a'.repeat(8192)}`)).toEqual(overCeiling());
      expect(read(by, `q${run}\uD800`)).toEqual({ rule: 'NOT_IDENTIFIER_CHARACTER', index: 32 });
      expect(read(by, `q${run}${'a'.repeat(5000)}\uDC00`)).toEqual({
        rule: 'NOT_IDENTIFIER_CHARACTER',
        index: 5032,
      });
      expect(read(by, `\uD800${run}`)).toEqual({ rule: 'NOT_START_CHARACTER', index: 0 });
      expect(read(by, `q${run}`)).toEqual(overMarks(1));
      expect(read(parser(form, { maxLength: 1 }), `q${run}`)).toEqual(overMarks(1));
      expect(read(parser(form), `1${run}`)).toEqual(overMarks(1));
      expect(read(parser(form), `q${cp(0x20dd).repeat(31)}`)).toEqual(overMarks(1));
      expect(read(parser(form), `q!${run}`)).toEqual(overMarks(2));
    }
  });

  it('refuses a long run at once, before the form sorts it', () => {
    // Marks in the reverse of their order, which the host sorts in time that grows with the square
    // of the run: about 50 to 90 ms a read under each form but NONE and ASCII_CASEFOLD.
    const reversed = `a${cp(0x301).repeat(4096)}${cp(0x323).repeat(4095)}`;
    expect(codePointLength(reversed)).toBe(8192);
    const start = performance.now();
    for (const form of FORMS) {
      const by = parser(form, { maxLength: 2048 });
      for (let i = 0; i < 25; i++) {
        answers(by, reversed, overMarks(1));
        expect(performance.now() - start).toBeLessThan(2_000);
      }
    }
  });
});

describe('the options of a parser', () => {
  it('are answered with each default filled in, and frozen', () => {
    const profile = identifierProfile();
    const by = identifierFormat({ profile });
    expect(by.options).toEqual({ profile, minLength: 0, maxLength: 256 });
    // The format keeps a copy of the profile, and not the caller's object.
    expect(by.options.profile).not.toBe(profile);
    expect(parser('NFC', { minLength: 257, maxLength: 257 }).options).toMatchObject({
      minLength: 257,
      maxLength: 257,
    });
    expect(parser('NFC', { minLength: 2048, maxLength: 2048 }).options.minLength).toBe(2048);
  });

  it('make no parser where a length is out of range, or the two admit nothing', () => {
    const refused: Lengths[] = [
      { minLength: -1 },
      { minLength: 0.5 },
      { minLength: NaN },
      { minLength: 257 },
      { minLength: 2049, maxLength: 2049 },
      { minLength: 3, maxLength: 2 },
      { maxLength: 0 },
      { maxLength: -1 },
      { maxLength: 2049 },
      { maxLength: 1.5 },
      { maxLength: Infinity },
    ];
    for (const lengths of refused) {
      expect(() => parser('NFC', lengths), JSON.stringify(lengths)).toThrow(RangeError);
    }
    for (const length of ['1', null, 1n]) {
      expect(() => parser('NFC', { minLength: length as never })).toThrow(TypeError);
      expect(() => parser('NFC', { maxLength: length as never })).toThrow(TypeError);
    }
  });

  it('make no parser of an incoherent profile', () => {
    const profile = identifierProfileOf({ start: 'NONE', continue: 'XID', normalization: 'NFC' });
    expect(() => identifierFormat({ profile })).toThrow(RangeError);
    expect(() => identifierFormat({ profile })).toThrow('the Start set is empty');
  });
});

describe('the ways in', () => {
  it('may be called apart from the format', () => {
    const { read, tryRead, isValid, readString, write, isWritable } = parser('NFC');
    expect([
      read(E_AND_ACUTE),
      tryRead(E_AND_ACUTE),
      isValid('a'),
      readString(E_AND_ACUTE),
      write(E_AND_ACUTE),
      isWritable('a'),
    ]).toEqual([E_ACUTE, E_ACUTE, true, E_AND_ACUTE, E_AND_ACUTE, true]);
  });

  it('throw a refusal of the members its kind has', () => {
    const by = parser('NFC', { maxLength: 4 });
    const errors = ['a-', `${E_AND_ACUTE}-`, 'long-', 'a'.repeat(8193)].map((text) => {
      try {
        by.read(text);
      } catch (error) {
        return error as object;
      }
      return {};
    });
    expect(errors.map((each) => Object.keys(each))).toEqual([
      ['name', 'rule', 'index'],
      ['name', 'rule', 'index'],
      ['name', 'constraint', 'bound', 'count'],
      ['name', 'limit', 'bound', 'index'],
    ]);
  });

  it('throw one of three errors, none a kind of another', () => {
    const by = parser('NFC', { minLength: 2, maxLength: 4 });
    const thrown = (text: string): unknown => {
      try {
        return by.read(text);
      } catch (error) {
        return error;
      }
    };
    const syntax = thrown('2nd');
    expect(syntax).toBeInstanceOf(IdentifierSyntaxError);
    expect(syntax).toBeInstanceOf(SyntaxError);
    expect(syntax).not.toBeInstanceOf(RangeError);
    expect(syntax).toMatchObject({ name: 'IdentifierSyntaxError' });
    const constraint = thrown('long-');
    expect(constraint).toBeInstanceOf(IdentifierConstraintError);
    expect(constraint).toBeInstanceOf(RangeError);
    expect(constraint).not.toBeInstanceOf(SyntaxError);
    expect(constraint).toMatchObject({ name: 'IdentifierConstraintError' });
    expect(constraint).not.toBeInstanceOf(IdentifierLimitError);
    const limit = thrown('a'.repeat(8193));
    expect(limit).toBeInstanceOf(IdentifierLimitError);
    expect(limit).toBeInstanceOf(RangeError);
    expect(limit).not.toBeInstanceOf(SyntaxError);
    expect(limit).not.toBeInstanceOf(IdentifierConstraintError);
    expect(limit).toMatchObject({ name: 'IdentifierLimitError' });
  });

  it('word a refusal for a person', () => {
    // The words may change. That they say where the character is, in the text, and the unit of a
    // length, and nothing of the text, may not.
    const by = parser('NFC', { minLength: 2, maxLength: 4 });
    expect(() => by.read('a--')).toThrow(
      /^the character at index 2 follows another medial character$/,
    );
    expect(() => by.read(`${E_AND_ACUTE}-`)).toThrow(
      expect.objectContaining({
        message: 'the character at index 2 is a medial character and cannot end an identifier',
      }),
    );
    expect(() => by.read('a')).toThrow(
      /^the value is shorter than the format's minLength, 2 code points$/,
    );
    expect(() => by.read('abcde')).toThrow(
      /^the value is longer than the format's maxLength, 4 code points$/,
    );
    expect(() => by.read(cp(0x10000).repeat(8193))).toThrow(
      /^the text passes 8192 code points, the most a format reads, at index 16384$/,
    );
    expect(() => by.read(`a${cp(0x301).repeat(31)}`)).toThrow(
      /^the text has more than 30 marks in a row, the most a format reads, in a run from index 1$/,
    );
  });

  it('refuse what is not a string', () => {
    const by = parser('NFC');
    for (const text of [undefined, null, 1, ['a'], new String('a')]) {
      expect(() => by.read(text as never)).toThrow(TypeError);
      expect(() => refusalOf(by, text as never)).toThrow(TypeError);
      expect(by.tryRead(text as never)).toBeUndefined();
      expect(by.isValid(text as never)).toBe(false);
    }
  });

  it.each(FORMS)('agree with the violation of the normalized text, %s', (form) => {
    const by = parser(form, { maxLength: 6 });
    const expected = (text: string): unknown => {
      let units = 0;
      let lone = -1;
      for (const character of text) {
        const codePoint = character.codePointAt(0) ?? 0;
        if (lone < 0 && codePoint >= 0xd800 && codePoint <= 0xdfff) lone = units;
        units += character.length;
      }
      if (lone === 0) return { rule: 'NOT_START_CHARACTER', index: 0 };
      if (lone > 0) return { rule: 'NOT_IDENTIFIER_CHARACTER', index: lone };
      const value = normalize(form, text);
      if (codePointLength(value) > 6) return tooLong(6);
      const violation = identifierViolation(by.options.profile, value);
      if (violation === undefined) return value;
      const { rule, index = 0 } = violation;
      return {
        rule,
        index:
          value === text || rule === 'EMPTY' ? index : scanOfEveryPrefix(form, text, value, index),
      };
    };
    // Compared as text, an assertion for each being most of the time of the test.
    const agrees = (text: string): void => {
      const answer = expected(text);
      const reads = typeof answer === 'string';
      const ways = JSON.stringify([
        read(by, text),
        by.tryRead(text) ?? null,
        refusalOf(by, text) ?? null,
        by.isValid(text),
      ]);
      const same = JSON.stringify([answer, reads ? answer : null, reads ? null : answer, reads]);
      if (ways !== same) expect(ways, JSON.stringify(text)).toBe(same);
    };
    for (let codePoint = 0; codePoint <= 0x10ffff; codePoint++) {
      const character = cp(codePoint);
      if (!/[\p{Cn}\p{Co}]/u.test(character)) agrees(`a${character}`);
    }
    // What composes, reorders, folds, vanishes and is refused, with halves that meet as a pair or not.
    const alphabet =
      'abZ1-$e' +
      cp(0x301, 0x316, 0x1100, 0x1161, 0xe9, 0xfb01, 0xfdfa, 0x200c, 0x200d, 0x628, 0x915, 0x94d) +
      cp(0xad, 0x430, 0x1d400, 0x20000);
    const random = randomFrom(30);
    for (let i = 0; i < 50_000; i++) {
      let text = '';
      for (let length = random(9); length > 0; length--) {
        text += alphabet.charAt(random(alphabet.length));
      }
      agrees(text);
    }
  });
});
