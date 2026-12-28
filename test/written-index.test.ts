import { describe, expect, it, vi } from 'vitest';
import {
  identifierFormat,
  identifierProfile,
  identifierViolation,
  normalize,
  type IdentifierProfile,
  type IdentifierProfileDeclaration,
  type Normalization,
  type ViolationRule,
} from '../src/index.js';
import { SHRINK } from '../src/written-index.js';
import { scanOfEveryPrefix } from './written-scan.js';
import { refusalOf } from './refusal-of.js';

/**
 * Where the form changed a text, a refusal's index is into the text the caller wrote: the start of
 * the character whose form holds the one refused, in each form.
 */

// The count of forms asked for, so that the cost of a refusal is held to what the README states.
const asked = vi.hoisted(() => ({ forms: 0 }));
vi.mock('../src/normalization.js', async (original) => {
  const real = await original<typeof import('../src/normalization.js')>();
  return {
    ...real,
    normalize: (form: Normalization, text: string): string => {
      asked.forms++;
      return real.normalize(form, text);
    },
  };
});

const FORMS: readonly Normalization[] = [
  'NONE',
  'NFC',
  'NFD',
  'NFKC',
  'NFKD',
  'NFKC_CASEFOLD',
  'ASCII_CASEFOLD',
];

function cp(...points: number[]): string {
  return String.fromCodePoint(...points);
}

function parserOf(declaration: Partial<IdentifierProfileDeclaration>, maxLength?: number) {
  return identifierFormat({
    profile: identifierProfile(declaration),
    ...(maxLength === undefined ? {} : { maxLength }),
  });
}

/**
 * A text refused in `form`, and what its refusal is: the index into the text, and into the value.
 */
interface Refused {
  readonly form: Normalization;
  readonly text: string;
  readonly rule: ViolationRule;
  readonly index: number;
  readonly value: string;
  readonly valueIndex: number;
}

const NOT_ID: ViolationRule = 'NOT_IDENTIFIER_CHARACTER';

const REFUSED: readonly Refused[] = [
  // A decomposed sequence composes, and a run that composes is refused at its start.
  { form: 'NFC', text: 'e\u0301!', rule: NOT_ID, index: 2, value: '\u00E9!', valueIndex: 1 },
  { form: 'NFC', text: 'a=\u0338', rule: NOT_ID, index: 1, value: 'a\u2260', valueIndex: 1 },
  {
    form: 'NFC',
    text: '\u{20000}e\u0301!',
    rule: NOT_ID,
    index: 4,
    value: '\u{20000}\u00E9!',
    valueIndex: 3,
  },
  // The form of the prefix to U+0304 is longer than the form of the run, U+1E38.
  { form: 'NFC', text: 'L\u0304\u0323!', rule: NOT_ID, index: 3, value: '\u1E38!', valueIndex: 1 },
  { form: 'NFD', text: '\u00E9!', rule: NOT_ID, index: 1, value: 'e\u0301!', valueIndex: 2 },
  { form: 'NFD', text: 'a\u2260', rule: NOT_ID, index: 1, value: 'a=\u0338', valueIndex: 1 },
  {
    form: 'NFD',
    text: '\u{20000}\u00E9!',
    rule: NOT_ID,
    index: 3,
    value: '\u{20000}e\u0301!',
    valueIndex: 4,
  },
  // U+FDFA is 18 code points in a compatibility form, the fourth of them a space.
  {
    form: 'NFKC',
    text: 'a\uFDFA!',
    rule: NOT_ID,
    index: 1,
    value: `a${normalize('NFKC', '\uFDFA')}!`,
    valueIndex: 4,
  },
  { form: 'NFKC', text: '\uFB01!', rule: NOT_ID, index: 1, value: 'fi!', valueIndex: 2 },
  { form: 'NFKC', text: '\u{1D400}!', rule: NOT_ID, index: 2, value: 'A!', valueIndex: 1 },
  {
    form: 'NFKD',
    text: 'a\uFDFA!',
    rule: NOT_ID,
    index: 1,
    value: `a${normalize('NFKD', '\uFDFA')}!`,
    valueIndex: 4,
  },
  { form: 'NFKD', text: '\u00E9!', rule: NOT_ID, index: 1, value: 'e\u0301!', valueIndex: 2 },
  { form: 'NFKD', text: '\u{1D400}!', rule: NOT_ID, index: 2, value: 'A!', valueIndex: 1 },
  // A default-ignorable the form deletes is passed over, to the character after it.
  { form: 'NFKC_CASEFOLD', text: 'a\u00AD!', rule: NOT_ID, index: 2, value: 'a!', valueIndex: 1 },
  {
    form: 'NFKC_CASEFOLD',
    text: 'a\u00AD\u00AD!',
    rule: NOT_ID,
    index: 3,
    value: 'a!',
    valueIndex: 1,
  },
  {
    form: 'NFKC_CASEFOLD',
    text: '\u0130!',
    rule: NOT_ID,
    index: 1,
    value: 'i\u0307!',
    valueIndex: 2,
  },
  { form: 'NFKC_CASEFOLD', text: '\u00DF!', rule: NOT_ID, index: 1, value: 'ss!', valueIndex: 2 },
  { form: 'NFKC_CASEFOLD', text: '\u{1D400}!', rule: NOT_ID, index: 2, value: 'a!', valueIndex: 1 },
  {
    form: 'NFKC_CASEFOLD',
    text: '\uFDFA',
    rule: NOT_ID,
    index: 0,
    value: normalize('NFKC_CASEFOLD', '\uFDFA'),
    valueIndex: 3,
  },
  {
    form: 'NFKC_CASEFOLD',
    text: '1\u00AD',
    rule: 'NOT_START_CHARACTER',
    index: 0,
    value: '1',
    valueIndex: 0,
  },
  { form: 'ASCII_CASEFOLD', text: 'AB!', rule: NOT_ID, index: 2, value: 'ab!', valueIndex: 2 },
  {
    form: 'ASCII_CASEFOLD',
    text: 'A\u{1D400}!',
    rule: NOT_ID,
    index: 3,
    value: 'a\u{1D400}!',
    valueIndex: 3,
  },
  // A text the form empties has no character refused, and is refused at its start.
  {
    form: 'NFKC_CASEFOLD',
    text: '\u00AD\u00AD',
    rule: 'EMPTY',
    index: 0,
    value: '',
    valueIndex: 0,
  },
];

/**
 * What the refusal of `text` is, thrown and as data: its `{ rule, index }`. It throws where the
 * text is not refused for a rule.
 */
function ruleOf(
  parser: ReturnType<typeof parserOf>,
  text: string,
): { rule: ViolationRule; index: number } {
  let thrown: unknown;
  try {
    parser.read(text);
  } catch (error) {
    thrown = error;
  }
  const data = refusalOf(parser, text);
  if (data === undefined || !('rule' in data))
    throw new Error('the text is not refused for a rule');
  expect(thrown).toMatchObject({
    name: 'IdentifierSyntaxError',
    rule: data.rule,
    index: data.index,
  });
  return { rule: data.rule, index: data.index };
}

/**
 * What is wrong with `index` as the index into `text` of the character written that `form` makes
 * the value's at `valueIndex`: it starts a character, the form of the text before it is the
 * value's up to no further than `valueIndex`, and the form of the text to the end of the run it
 * starts, which is the character unless the form composes or reorders it with what follows, is
 * the value's past `valueIndex`.
 */
function comesBack(form: Normalization, text: string, index: number, valueIndex: number): string[] {
  const value = normalize(form, text);
  const low = (i: number): boolean => {
    const unit = text.charCodeAt(i);
    return unit >= 0xdc00 && unit <= 0xdfff;
  };
  const high = (i: number): boolean => {
    const unit = text.charCodeAt(i);
    return unit >= 0xd800 && unit <= 0xdbff;
  };
  if (index < 0 || index >= text.length || (index > 0 && low(index) && high(index - 1))) {
    return [`${String(index)} starts no character of the text`];
  }
  const wrong: string[] = [];
  const before = normalize(form, text.slice(0, index));
  if (!value.startsWith(before) || before.length > valueIndex) {
    wrong.push(
      `the form of the text before ${String(index)} is not the value's to ${String(valueIndex)}`,
    );
  }
  let end = index;
  let through: string;
  do {
    end += high(end) && end + 1 < text.length && low(end + 1) ? 2 : 1;
    through = normalize(form, text.slice(0, end));
  } while (!value.startsWith(through));
  if (through.length <= valueIndex) {
    wrong.push(
      `the character at ${String(index)} makes no more of the value than to ` +
        `${String(through.length)}, not past ${String(valueIndex)}`,
    );
  }
  return wrong;
}

describe('a refusal in a form that changed the text', () => {
  it('is at the character written that it came from, in each form', () => {
    const forms = new Set<Normalization>();
    for (const row of REFUSED) {
      const parser = parserOf({ normalization: row.form });
      const got = ruleOf(parser, row.text);
      expect(got, row.text).toEqual({ rule: row.rule, index: row.index });
      expect(normalize(row.form, row.text), row.text).toBe(row.value);
      if (row.rule !== 'EMPTY') {
        const violation = identifierViolation(parser.options.profile, row.value);
        expect(violation?.index, row.text).toBe(row.valueIndex);
        expect(comesBack(row.form, row.text, row.index, row.valueIndex), row.text).toEqual([]);
      }
      forms.add(row.form);
    }
    expect([...forms].sort()).toEqual(FORMS.filter((each) => each !== 'NONE').sort());
  });

  it('says in its message the index into the text, and nothing of the value', () => {
    const parser = parserOf({ normalization: 'NFC' });
    expect(() => parser.read('e\u0301!')).toThrow(
      /^the character at index 2 cannot appear in an identifier$/,
    );
  });

  it.each(FORMS.filter((each) => each !== 'NONE'))(
    'of the longest value, in %s, is at its last character',
    (form) => {
      const parser = parserOf({ normalization: form }, 2048);
      const text =
        form === 'NFD' || form === 'NFKD'
          ? '\u00C5'.repeat(1023) + 'a!'
          : 'A\u030A\u00C5'.repeat(682) + 'a!';
      expect(ruleOf(parser, text)).toEqual({ rule: NOT_ID, index: text.length - 1 });
    },
  );

  it('of a long run the form makes as one is at the start of the run', () => {
    const nfc = parserOf({ normalization: 'NFC' }, 2048);
    // U+0338 is reordered before every U+0301 and composes `=` into U+2260.
    expect(ruleOf(nfc, `a=${'\u0301'.repeat(29)}\u0338`)).toEqual({ rule: NOT_ID, index: 1 });
    // A profile that excludes U+0301 refuses the first of them once U+0323, of a lower class, is
    // reordered before them all.
    const noAcute = parserOf({ exclude: '\u0301', normalization: 'NFC' }, 2048);
    expect(ruleOf(noAcute, `q${'\u0301'.repeat(15)}${'\u0323'.repeat(15)}`)).toEqual({
      rule: NOT_ID,
      index: 1,
    });
  });

  it('is not a lone surrogate, a limit or a constraint mapped', () => {
    const parser = parserOf({ normalization: 'NFC' }, 4);
    expect(ruleOf(parser, 'e\u0301\uD800')).toEqual({ rule: NOT_ID, index: 2 });
    expect(refusalOf(parser, 'e\u0301e\u0301e\u0301e\u0301e\u0301')).toEqual({
      constraint: 'MAX_LENGTH',
      bound: 4,
    });
    expect(refusalOf(parser, 'a'.repeat(8193))).toEqual({
      limit: 'INPUT_LENGTH',
      bound: 8192,
      index: 8192,
    });
  });

  it('holds nothing of the text: no member, message, JSON or own property', () => {
    const secret = 'Zq7Wv3KxPm9';
    const parser = parserOf({ normalization: 'NFC' });
    const text = `${secret}e\u0301${secret.toLowerCase()}!`;
    let error: unknown;
    try {
      parser.read(text);
    } catch (thrown) {
      error = thrown;
    }
    const refusal = refusalOf(parser, text);
    const said: string[] = [JSON.stringify(refusal), JSON.stringify(error), String(error)];
    for (const name of Object.getOwnPropertyNames(error)) {
      said.push(String((error as Record<string, unknown>)[name]));
    }
    expect(Object.keys(refusal ?? {}).sort()).toEqual(['index', 'rule']);
    for (const each of said) {
      for (const piece of [secret.slice(0, 3), secret.slice(3, 6), '\u00E9', 'e\u0301']) {
        expect(each).not.toContain(piece);
      }
    }
  });
});

describe('the bisection of the written index', () => {
  it('finds a longer prefix whose form is shorter', () => {
    expect(normalize('NFC', 'L\u0304')).toBe('L\u0304');
    expect(normalize('NFC', 'L\u0304\u0323')).toBe('\u1E38');
  });

  it('normalizes O(log n) prefixes of the longest text, not each', () => {
    // 8,192 code points of which 6,144 are soft hyphens, which NFKC_CASEFOLD removes: the value
    // is 2,048 code points, `a` and then `!` last.
    const text = `${'a\u00AD\u00AD\u00AD'.repeat(2047)}\u00AD\u00AD\u00AD!`;
    expect(points(text)).toHaveLength(8192);
    const parser = parserOf({ normalization: 'NFKC_CASEFOLD' }, 2048);
    asked.forms = 0;
    expect(refusalOf(parser, text)).toEqual({ rule: NOT_ID, index: text.length - 1 });
    // The read itself is one, and the rest are prefixes.
    expect(asked.forms).toBeLessThanOrEqual(2 * 14 + 4);
    expect(asked.forms).toBeGreaterThan(2);
  });

  it('is built from forms of prefixes that are what it assumes, over random texts', () => {
    const random = prng(0x1de471f1);
    let prefixes = 0;
    let mostShrunk = 0;
    for (let round = 0; round < 300 + FIXED.length; round++) {
      const text = FIXED[round] ?? randomText(random);
      for (const form of FORMS) {
        const value = normalize(form, text);
        const at = boundaries(text);
        const prefix = at.map((end) => normalize(form, text.slice(0, end)));
        let lastValue = '';
        for (const each of prefix) {
          if (!each.startsWith(lastValue)) {
            expect.fail(`${form} ${JSON.stringify(points(text))}`);
          }
          if (value.startsWith(each)) lastValue = each;
        }
        let shortestLater = Number.MAX_SAFE_INTEGER;
        for (let k = prefix.length - 1; k >= 0; k--) {
          const each = prefix[k] ?? '';
          mostShrunk = Math.max(mostShrunk, each.length - shortestLater);
          if (value.startsWith(each)) shortestLater = Math.min(shortestLater, each.length);
        }
        prefixes += prefix.length;
      }
    }
    expect(mostShrunk).toBeLessThanOrEqual(SHRINK);
    expect(prefixes).toBeGreaterThan(150_000);
  });

  it('equals the scan of every prefix, over random texts in every form and three profiles', () => {
    const profiles: Partial<IdentifierProfileDeclaration>[] = [
      {},
      { exclude: '\u0301\u0338' },
      { start: 'ASCII', continue: 'ASCII' },
    ];
    const random = prng(0x1d_e471);
    let refused = 0;
    let changed = 0;
    let read = 0;
    let late = 0;
    for (let round = 0; round < 1000 + FIXED.length; round++) {
      const text = FIXED[round] ?? randomText(random);
      for (const form of FORMS) {
        const value = normalize(form, text);
        for (const declaration of profiles) {
          const profile: IdentifierProfile = identifierProfile({
            ...declaration,
            normalization: form,
          });
          const parser = identifierFormat({ profile, maxLength: 2048 });
          const answer = refusalOf(parser, text);
          if (answer === undefined) {
            read++;
            continue;
          }
          if (!('rule' in answer)) throw new Error(`refused for ${JSON.stringify(answer)}`);
          refused++;
          if (answer.rule === 'EMPTY') {
            expect(answer.index).toBe(0);
            continue;
          }
          if (value !== text) changed++;
          if (answer.index >= 50) late++;
          const valueIndex = identifierViolation(profile, value)?.index ?? 0;
          const where = `${form} ${JSON.stringify(points(text))}`;
          expect(answer.index, where).toBe(
            value === text ? valueIndex : scanOfEveryPrefix(form, text, value, valueIndex),
          );
          expect(comesBack(form, text, answer.index, valueIndex), where).toEqual([]);
        }
      }
    }
    expect(read).toBeGreaterThan(500);
    expect(refused).toBeGreaterThan(15_000);
    expect(changed).toBeGreaterThan(10_000);
    expect(late).toBeGreaterThan(1_000);
  }, 600_000);
});

/** Texts every property is asked first, the random texts not being sure to hold their shapes. */
const FIXED: readonly string[] = ['L\u0304\u0323!', 'aL\u0304\u0323L\u0304\u0323\u0338!'];

/** The code points of `text`, as numbers. */
function points(text: string): number[] {
  return Array.from(text, (each) => each.codePointAt(0) ?? 0);
}

function boundaries(text: string): number[] {
  const at = [0];
  for (let i = 0; i < text.length;) {
    i += (text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
    at.push(i);
  }
  return at;
}

/** Whole numbers below the one asked for, the same in every run. */
function prng(seed: number): (below: number) => number {
  let state = seed >>> 0;
  return (below) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4_294_967_296) * below);
  };
}

/**
 * Characters the forms move, compose, expand, fold or delete, and that the profiles refuse:
 * combining marks of several classes, Hangul jamo, compatibility characters, default ignorables,
 * characters that fold, supplementary characters, and letters that the marks compose with.
 */
const POOL: readonly number[] = [
  0x0300, 0x0301, 0x0302, 0x0304, 0x0306, 0x0307, 0x0308, 0x030a, 0x0313, 0x0323, 0x0327, 0x0328,
  0x0338, 0x0342, 0x0345, 0x05b0, 0x0f71, 0x0f72, 0x0f80, 0x0b3e, 0x0b47, 0x0cc6, 0x0cd5, 0x1100,
  0x1161, 0x11a8, 0xac00, 0x1112, 0x1175, 0xfdfa, 0x3316, 0xfb01, 0x2460, 0xff21, 0x00bd, 0x2126,
  0x212b, 0x1e9b, 0x00ad, 0x200b, 0x200c, 0x200d, 0x034f, 0xfe0f, 0x2060, 0x03a3, 0x03c3, 0x03c2,
  0x00df, 0x0130, 0x1e9e, 0x212a, 0x01c4, 0x1d400, 0x20000, 0x11099, 0x110ba, 0x1f600, 0x10400,
  0x1d15e, 0x41, 0x5a, 0x61, 0x65, 0x4c, 0x6c, 0x52, 0x72, 0x71, 0x6f, 0x75, 0x03b1, 0x03c9, 0x03b9,
  0x00c5, 0x00e9,
];

/** Characters each profile refuses wherever they stand. */
const REFUSED_ANYWHERE: readonly number[] = [0x21, 0x20, 0x2d, 0x24, 0x3d, 0x2260, 0x00a0];

/** Of the pool, characters that an identifier in NFC may hold after its first. */
const ADMITTED: readonly number[] = POOL.filter(
  (each) =>
    ![
      0xfdfa, 0x3316, 0xfb01, 0x2460, 0xff21, 0x00bd, 0x2126, 0x212b, 0x1e9b, 0x00ad, 0x200b,
      0x200c, 0x200d, 0x034f, 0xfe0f, 0x2060, 0x1f600, 0x1d15e,
    ].includes(each),
);

/**
 * A text of up to 300 code points: half of them from the pool, with digits and refused characters
 * among a few, and half a letter and characters admitted, with one refused character in its last
 * quarter.
 */
function randomText(random: (below: number) => number): string {
  const length = 1 + random(random(2) === 0 ? 20 : 300);
  let text = '';
  if (random(2) === 0) {
    for (let i = 0; i < length; i++) {
      const dice = random(40);
      text += cp(
        dice === 0
          ? (REFUSED_ANYWHERE[random(REFUSED_ANYWHERE.length)] ?? 0x21)
          : dice === 1
            ? 0x30 + random(10)
            : (POOL[random(POOL.length)] ?? 0x61),
      );
    }
    return text;
  }
  const refused = length - 1 - random(Math.floor(length / 4) + 1);
  text = 'a';
  for (let i = 1; i < length; i++) {
    text += cp(
      i === refused
        ? (REFUSED_ANYWHERE[random(REFUSED_ANYWHERE.length)] ?? 0x21)
        : (ADMITTED[random(ADMITTED.length)] ?? 0x61),
    );
  }
  return text;
}
