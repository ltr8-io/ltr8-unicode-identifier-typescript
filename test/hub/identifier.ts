import * as PACKAGE from '../../src/index.js';
import {
  IdentifierConstraintError,
  type IdentifierBase,
  type IdentifierFormat,
  identifierFormat,
  type IdentifierFormatOptions,
  IdentifierLimitError,
  type IdentifierProfileDeclaration,
  identifierProfile,
  type IdentifierReadRefusal,
  IdentifierSyntaxError,
  type IdentifierValue,
  identifierViolation,
  type IdentifierWriteRefusal,
  isXidContinue,
  normalize,
  type Normalization,
  STANDARD_IDENTIFIER_FORMAT,
} from '../../src/index.js';
import {
  type Adapter,
  type Counts,
  type Declarations,
  type FormatAdapter,
  type HubCase,
  type Json,
  type Listing,
  type Options,
  type OwnCapabilities,
  type PackageExports,
  type PortRefusal,
  type ReadEntry,
  recorded,
  type RefusalKind,
  refusalFigures,
} from './suite.js';

/**
 * ltr8-unicode-identifier's adapter for the shared reader of `suite.ts`: what the hub's README
 * lists of its one format, `identifier`; how this port makes the format from a case's options,
 * with its own refusals and with the reader's caller refusals; and what each read, check and write
 * answers as a case states it.
 *
 * The suite's cases are those of the case format alone. The hub's Unicode data files, `ucd/`, are
 * read by this port's own tests (`ucd-tables.test.ts`, `normalization.test.ts`) and by the tables'
 * generator and check, and by no reader.
 */

/** The hub whose cases these are. */
export const HUB = 'ltr8-unicode-identifier';

/** What the README lists of the format: its options, its reasons, its two lengths. */
export const LISTING: Listing = {
  options: [
    'start_base',
    'continue_base',
    'start_add',
    'continue_add',
    'medial',
    'exclude',
    'normalization',
    'min_length',
    'max_length',
  ],
  // Every reason names an index (The reasons).
  reasons: {
    EMPTY: true,
    INPUT_LENGTH: true,
    MARKS_IN_A_ROW: true,
    NOT_START_CHARACTER: true,
    JOINER_OUT_OF_CONTEXT: true,
    MEDIAL_AFTER_MEDIAL: true,
    NOT_IDENTIFIER_CHARACTER: true,
    MEDIAL_AT_END: true,
  },
  // Both count the value, the form's text, and so are constraints on the value (The options): a
  // text refused for one is read again, and its value written again (A write, A value written
  // again).
  constraints: ['min_length', 'max_length'],
  valueLengths: ['min_length', 'max_length'],
  writes: false,
  // No case holds a value: the value is the text read (The format).
  writesValue: false,
  // The value is a text: a write is given a text, and an accepted case's write appends its input
  // (A write).
  writesByText: true,
};

/**
 * What a caller's refusal was handed that the reader does not hold (`PortRefusal.handed` holds the
 * text, the range and the format of a read, and the format of a write): the text of a write, of
 * each but its length, which is handed none; and of a syntax, the value and the index into it.
 */
export interface Kept {
  readonly text?: string;
  readonly value?: string | undefined;
  readonly valueIndex?: number | undefined;
}

/** A refusal the reader's caller refusals give, holding what the library handed them. */
export class CallerRefusal extends Error {
  constructor(
    readonly refusal: PortRefusal,
    readonly kept: Kept = {},
  ) {
    super('the reader’s caller refusal');
  }
}

/** What the library handed a caller's refusal of a read: the text, the range and the format. */
interface ReadHanded {
  readonly text: string;
  readonly from: number;
  readonly to: number;
  readonly format: IdentifierFormat;
}

function read(
  handed: ReadHanded,
  kind: RefusalKind,
  name: string,
  more: Partial<PortRefusal>,
  kept: Kept = {},
): CallerRefusal {
  return new CallerRefusal({ kind, name, ...more, caller: 'read', handed }, kept);
}

function write(
  format: IdentifierFormat,
  kind: RefusalKind,
  name: string,
  more: Partial<PortRefusal>,
  kept: Kept = {},
): CallerRefusal {
  return new CallerRefusal({ kind, name, ...more, caller: 'write', handed: { format } }, kept);
}

/** The reader's read refusal: each method answers what it is handed, and holds the rest. */
export const CALLER_READ: IdentifierReadRefusal = {
  syntax: (text, from, to, format, rule, index, value, valueIndex) =>
    read({ text, from, to, format }, 'syntax', rule, { index }, { value, valueIndex }),
  length: (text, from, to, format, constraint, count, bound) =>
    read({ text, from, to, format }, 'constraint', constraint, { count, bound }),
  limit: (text, from, to, format, limit, bound, index) =>
    read({ text, from, to, format }, 'limit', limit, { bound, index }),
};

/** The reader's write refusal: each method answers what it is handed, and holds the rest. */
export const CALLER_WRITE: IdentifierWriteRefusal = {
  syntax: (text, format, rule, index, value, valueIndex) =>
    write(format, 'syntax', rule, { index }, { text, value, valueIndex }),
  length: (format, constraint, count, bound) =>
    write(format, 'constraint', constraint, { count, bound }),
  limit: (text, format, limit, bound, index) =>
    write(format, 'limit', limit, { bound, index }, { text }),
};

/** The library's refusal, or the reader's caller refusal, in what a read or a write threw. */
export function refusalOf(thrown: unknown): PortRefusal | undefined {
  if (thrown instanceof CallerRefusal) return thrown.refusal;
  if (thrown instanceof IdentifierSyntaxError) {
    return { kind: 'syntax', name: thrown.rule, ...refusalFigures(thrown) };
  }
  if (thrown instanceof IdentifierLimitError) {
    return { kind: 'limit', name: thrown.limit, ...refusalFigures(thrown) };
  }
  if (thrown instanceof IdentifierConstraintError) {
    return {
      kind: 'constraint',
      name: thrown.constraint,
      ...refusalFigures(thrown),
    };
  }
  return undefined;
}

const PROFILE_OPTIONS: Readonly<Record<string, keyof IdentifierProfileDeclaration>> = {
  start_base: 'start',
  continue_base: 'continue',
  start_add: 'startAdd',
  continue_add: 'continueAdd',
  medial: 'medial',
  exclude: 'exclude',
  normalization: 'normalization',
};

const BASES: readonly IdentifierBase[] = ['XID', 'ID', 'ASCII', 'NONE'];
const FORMS: readonly Normalization[] = [
  'NONE',
  'NFC',
  'NFD',
  'NFKC',
  'NFKD',
  'NFKC_CASEFOLD',
  'ASCII_CASEFOLD',
];

/** The names an option takes, of one that takes a name. */
const NAMES: Readonly<Record<string, readonly string[]>> = {
  start_base: BASES,
  continue_base: BASES,
  normalization: FORMS,
};

/**
 * The options of a format of a case's options. The library refuses a name that is none with the
 * `RangeError` it refuses an incoherent profile with, so a name is held to the library's first: one
 * that is none is a fault of the case, and a `TypeError`, which is no refusal of the options.
 */
export function optionsOf(
  options: Options = {},
  refusals: Pick<IdentifierFormatOptions, 'readRefusal' | 'writeRefusal'> = {},
): IdentifierFormatOptions {
  const declaration: Partial<Record<keyof IdentifierProfileDeclaration, string>> = {};
  const lengths: { minLength?: number; maxLength?: number } = {};
  for (const [name, value] of Object.entries(options)) {
    const member = PROFILE_OPTIONS[name];
    if (member !== undefined) {
      if (typeof value !== 'string') throw new TypeError(`the option ${name} is no text`);
      if (NAMES[name]?.includes(value) === false) {
        throw new TypeError(`the option ${name} has no value ${value}`);
      }
      declaration[member] = value;
    } else if (typeof value !== 'number') {
      throw new TypeError(`the option ${name} is no integer`);
    } else if (name === 'min_length') {
      lengths.minLength = value;
    } else if (name === 'max_length') {
      lengths.maxLength = value;
    } else {
      throw new TypeError(`the option ${name} is none of the format's`);
    }
  }
  // The profile is made as the format reads it, so that the format's factory is called of every
  // case's options and an incoherent profile is refused inside it, as the reader asks (it holds
  // a format made of a case's options to be made by the factory, a format of options refused
  // among them).
  const profile = () =>
    recorded(identifierProfile, declaration as Partial<IdentifierProfileDeclaration>);
  return {
    get profile() {
      return profile();
    },
    ...lengths,
    ...refusals,
  };
}

/**
 * The value function a read through one is given: it answers the range of the text it was handed,
 * and the identifier, so that a value function handed another text or another range fails.
 */
const VALUE: IdentifierValue<Json> = (text, from, to, identifier) => ({
  given: text.slice(from, to),
  identifier,
});

const asGiven = (_accepted: Json, given: string): Json => given;
const handed = (accepted: Json, given: string): Json => ({ given, identifier: accepted });

/** Every read of the format, and the checks, each with what it answers as a case states it. */
const READS: readonly ReadEntry[] = [
  { name: 'read', kind: 'raising' },
  { name: 'tryRead', kind: 'quiet' },
  { name: 'isValid', kind: 'whether' },
  // A check of a write takes the range a read takes: it answers as `isValid` does (A write).
  { name: 'isWritable', kind: 'whether' },
  { name: 'readValue', kind: 'raising', extra: [VALUE], expected: handed },
  { name: 'tryReadValue', kind: 'quiet', extra: [VALUE], expected: handed },
  { name: 'readString', kind: 'raising', expected: asGiven },
  { name: 'tryReadString', kind: 'quiet', expected: asGiven },
];

/**
 * The greatest `max_length` (The options), with which a value refused for a length is read again.
 */
const GREATEST = 2048;

/**
 * A character beyond U+FFFF before the range, which no profile reads, and a mark after it, which a
 * form would compose with the text's last character or count in its run of marks. The range then
 * starts two string indexes in and one code point in, so that a range's start counted in code
 * points is an index the reader finds wrong.
 */
export const AROUND = { before: '\u{1F600}', after: '\u0301' } as const;

/** Whether `index` of `text`, in the range from `start` to `end`, is a lone surrogate. */
function loneAt(text: string, start: number, end: number, index: number): boolean {
  if (index < start || index >= end) return false;
  const unit = (i: number) => text.charCodeAt(i);
  const high = (i: number) => unit(i) >= 0xd800 && unit(i) <= 0xdbff;
  const low = (i: number) => unit(i) >= 0xdc00 && unit(i) <= 0xdfff;
  return high(index)
    ? !(index + 1 < end && low(index + 1))
    : low(index) && !(index > start && high(index - 1));
}

const show = (text: string | undefined): string =>
  text === undefined ? 'none' : JSON.stringify(text);

/**
 * What is wrong with what a caller's refusal was handed beside what the reader holds, where
 * `format` threw it of `range` of `text`, or of all of `text` written, of no range: of a write the
 * very text, and of a write's length none; and of a syntax, the form's value exactly where the form
 * changed the range and the refusal is at no lone surrogate, and the index into it where the
 * profile refuses it (`IdentifierReadRefusal.syntax`). The reader holds the text, the range and the
 * format of a read, and the format of a write (`PortRefusal.handed`). That the index into the text
 * comes back from the index into the value is the library's own test's (`written-index.test.ts`):
 * the reader holds the index into the text to the case's.
 */
function handedFaults(
  thrown: CallerRefusal,
  format: IdentifierFormat,
  text: string,
  range: { readonly from: number; readonly to: number } | undefined,
): readonly string[] {
  const out: string[] = [];
  const { refusal, kept } = thrown;
  if (range === undefined) {
    const due = refusal.kind === 'constraint' ? undefined : text;
    if (kept.text !== due) {
      out.push(
        `a caller's refusal of a write was handed the text ${show(kept.text)}, not ${show(due)}`,
      );
    }
  }
  if (refusal.kind !== 'syntax') return out;
  const start = range?.from ?? 0;
  const end = range?.to ?? text.length;
  const given = text.slice(start, end);
  const profile = format.options.profile;
  const form = profile.normalization;
  const formed = normalize(form, given);
  const index = refusal.index ?? -1;
  const lone = loneAt(text, start, end, index);
  const { value, valueIndex } = kept;
  if ((value !== undefined) !== !(formed === given || lone)) {
    out.push(
      `a caller's syntax was handed the value ${show(value)} where the form ${
        formed === given ? 'left' : 'changed'
      } the text${lone ? ', at a lone surrogate' : ''}`,
    );
  }
  if (value === undefined) {
    if (valueIndex !== undefined) {
      out.push(`a caller's syntax was handed the index ${String(valueIndex)} into no value`);
    }
    return out;
  }
  if (value !== formed) {
    out.push(`a caller's syntax was handed the value ${show(value)}, not the form's`);
  }
  const expected =
    refusal.name === 'EMPTY' ? 0 : (identifierViolation(profile, value)?.index ?? -2);
  if (valueIndex !== expected) {
    out.push(
      `a caller's syntax was handed the index ${String(valueIndex)} into the value, not ${String(expected)}`,
    );
  }
  return out;
}

/**
 * What a case asks of the caller's refusals beside the reader's figures: each raising read of the
 * case's input, whole and as a range among {@link AROUND}, and its write, through a format of the
 * case's options with `read` and `write` for its refusals, each caller's refusal held to what it
 * was handed ({@link handedFaults}). The reader judges what each answered.
 */
export function handedBy(
  read: IdentifierReadRefusal,
  write: IdentifierWriteRefusal,
): (c: HubCase) => readonly string[] {
  return (c) => {
    const input = c.input;
    if (input === undefined) return [];
    let format: IdentifierFormat;
    try {
      format = recorded(
        identifierFormat,
        optionsOf(c.options, { readRefusal: read, writeRefusal: write }),
      );
    } catch {
      // The reader judges the making of the format.
      return [];
    }
    const among = `${AROUND.before}${input}${AROUND.after}`;
    const range = { from: AROUND.before.length, to: AROUND.before.length + input.length };
    const asks: readonly [string, () => unknown, string, typeof range | undefined][] = [
      ['read(string)', () => format.read(input), input, { from: 0, to: input.length }],
      ['read(a range of a string)', () => format.read(among, range.from, range.to), among, range],
      ['readString(string)', () => format.readString(input), input, { from: 0, to: input.length }],
      [
        'readString(a range of a string)',
        () => format.readString(among, range.from, range.to),
        among,
        range,
      ],
      [
        'readValue(string)',
        () => format.readValue(input, VALUE),
        input,
        { from: 0, to: input.length },
      ],
      [
        'readValue(a range of a string)',
        () => format.readValue(among, VALUE, range.from, range.to),
        among,
        range,
      ],
      ['write', () => format.write(input), input, undefined],
    ];
    const out: string[] = [];
    for (const [name, ask, text, of] of asks) {
      try {
        ask();
      } catch (thrown) {
        if (!(thrown instanceof CallerRefusal)) continue;
        for (const wrong of handedFaults(thrown, format, text, of)) out.push(`${name}: ${wrong}`);
      }
    }
    return out;
  };
}

export const IDENTIFIER: FormatAdapter = {
  listing: LISTING,
  factory: identifierFormat.name,
  make: (options, asCaller) =>
    recorded(
      identifierFormat,
      optionsOf(options, asCaller ? { readRefusal: CALLER_READ, writeRefusal: CALLER_WRITE } : {}),
    ),
  standard: { name: 'STANDARD_IDENTIFIER_FORMAT', format: STANDARD_IDENTIFIER_FORMAT },
  // An incoherent profile, and a length out of its range, are each a `RangeError` itself; a
  // refusal of a text is a subclass of it.
  optionsRefusal: RangeError,
  reads: READS,
  // The value written is the text as given, which `readString` answers: an accepted case's write
  // appends its `input`, and not its `accepted` (A write).
  valueRead: 'readString',
  writes: [{ name: 'write', check: 'isWritable', args: (_fields, held) => [held] }],
  refusal: refusalOf,
  // The value is read again with the case's options but the lengths, and the greatest
  // `max_length`, since left out it would be 256 (A value written again).
  readAgain: (options) => ({ ...options, max_length: GREATEST }),
  around: AROUND,
  // The format holds its `max_length` in its `options`, as `maxLength`.
  heldLength: (format) => (format as IdentifierFormat).options.maxLength,
  // The format reads a string alone (The capabilities).
  readsOctets: false,
  // Every format the reader makes is of a profile made from the case's options, a case of
  // options refused among them, so every case's shape asks the profile's maker.
  moreRequired: () => [identifierProfile.name],
  more: handedBy(CALLER_READ, CALLER_WRITE),
};

/** The hub's own capability: a case whose answer turns on a joiner that a host of 15.1 admits. */
export const JOINERS = 'joiners';

const FULL_BASES: readonly (Json | undefined)[] = [undefined, 'XID', 'ID'];

/** What marks it, as the README's The capabilities states. */
export const OWN: OwnCapabilities = {
  [JOINERS]: (c: HubCase) =>
    c.input !== undefined &&
    /[\u{200c}\u{200d}]/u.test(c.input) &&
    FULL_BASES.includes(c.options?.continue_base) &&
    c.options?.normalization !== 'NFKC_CASEFOLD',
};

/** What this port lacks whatever its host, as the hub's `docs/differences.md` declares it. */
export const LACKS: Declarations = { octets: 'the format reads a string, and no octets' };

/** What it lacks on a host of Unicode 15.0, which has a joiner in no identifier property. */
export const LACKS_ON_15_0: Declarations = {
  ...LACKS,
  [JOINERS]: 'the host has U+200C and U+200D in no identifier property',
};

/** Whether this host has the joiners in `XID_Continue`, as every host from Unicode 15.1 has. */
export const HAS_JOINERS = isXidContinue(0x200c);

/**
 * How many times over the suite at the pin the reader asks each entry point, as the tally names
 * it, on a host that has the joiners. It changes with the pin. The profile's maker is asked as
 * well by {@link handedBy}, once a case it makes a format of.
 */
const ASKED: Readonly<Record<string, number>> = {
  identifierFormat: 216,
  identifierProfile: 12948,
  'isValid(a range of a string)': 4529,
  'isValid(string)': 4529,
  isWritable: 4529,
  'isWritable again': 97,
  'isWritable(a range of a string)': 4529,
  'isWritable(string)': 4529,
  'read again': 68,
  'read again, nothing read': 24,
  'read back': 1081,
  'read(a range of a string)': 4529,
  'read(string)': 4529,
  'readString(a range of a string)': 4529,
  'readString(string)': 4529,
  'readValue(a range of a string)': 4529,
  'readValue(string)': 4529,
  'tryRead(a range of a string)': 4529,
  'tryRead(string)': 4529,
  'tryReadString(a range of a string)': 4529,
  'tryReadString(string)': 4529,
  'tryReadValue(a range of a string)': 4529,
  'tryReadValue(string)': 4529,
  write: 4529,
  'write again': 97,
};

/** What the suite comes to at the pin, on a host that has the joiners. It changes with the pin. */
export const COUNTS: Counts = { run: 2182, skipped: { octets: 296 }, asked: ASKED };

/** How many times the reader asks each entry point on a host of Unicode 15.0. */
const ASKED_ON_15_0: Readonly<Record<string, number>> = {
  identifierFormat: 216,
  identifierProfile: 12301,
  'isValid(a range of a string)': 4222,
  'isValid(string)': 4222,
  isWritable: 4222,
  'isWritable again': 97,
  'isWritable(a range of a string)': 4222,
  'isWritable(string)': 4222,
  'read again': 68,
  'read again, nothing read': 24,
  'read back': 1035,
  'read(a range of a string)': 4222,
  'read(string)': 4222,
  'readString(a range of a string)': 4222,
  'readString(string)': 4222,
  'readValue(a range of a string)': 4222,
  'readValue(string)': 4222,
  'tryRead(a range of a string)': 4222,
  'tryRead(string)': 4222,
  'tryReadString(a range of a string)': 4222,
  'tryReadString(string)': 4222,
  'tryReadValue(a range of a string)': 4222,
  'tryReadValue(string)': 4222,
  write: 4222,
  'write again': 97,
};

/** What the suite comes to at the pin on a host of Unicode 15.0. It changes with the pin. */
export const COUNTS_ON_15_0: Counts = {
  run: 2071,
  skipped: { octets: 296, joiners: 111 },
  asked: ASKED_ON_15_0,
};

/** The limits of the README's list, each with the figure it states. */
const LIMIT_BOUNDS: Readonly<Record<string, readonly number[]>> = {
  INPUT_LENGTH: [8192],
  MARKS_IN_A_ROW: [30],
};

/** Why a refusal class is set aside. */
const REFUSAL_CLASS = "a refusal's class, which refusalOf tells the library's refusals by";

const SET_ASIDE: Readonly<Record<string, string>> = {
  IdentifierSyntaxError: REFUSAL_CLASS,
  IdentifierConstraintError: REFUSAL_CLASS,
  IdentifierLimitError: REFUSAL_CLASS,
  isXidContinue: 'asked once, of the host, to declare joiners: identifier-properties.test.ts',
  IDENTIFIER_READ_REFUSAL: "the format's default read refusal: format.test.ts",
  IDENTIFIER_WRITE_REFUSAL: "the format's default write refusal: format.test.ts",
  identifierProfileOf: 'a profile built unchecked: format.test.ts',
  RESTRICTION_LEVELS:
    'a constant of UTS #39 levels: invalid-input.test.ts, restriction-level.test.ts',
  restrictsCharacters: 'UTS #39 levels: invalid-input.test.ts, restriction-level.test.ts',
  restrictsScripts: 'UTS #39 levels: invalid-input.test.ts, restriction-level.test.ts',
  UNICODE_VERSIONS: 'a constant of the versions carried: confusable-scope.test.ts, version.test.ts',
  unicodeOf: 'a version named: confusable-scope.test.ts, version.test.ts',
  unicodeLatest: 'the newest version carried: invalid-input.test.ts, version.test.ts',
  unicodeRuntime: "the host's version: restriction-level.test.ts, version.test.ts",
  unicodeVersionOf: "a character's version: invalid-input.test.ts",
  detectUnicodeVersion: "the host's version: version.test.ts",
  hostUnicodeVersion: "the host's version: identifier-profile.test.ts",
  describeHostUnicode: "the host's version in words, for a message: version.test.ts",
  hostJudgement: "the host's words in a refusal's message: version.test.ts",
  ZWJ: 'a constant, U+200D: identifier-profile.test.ts, joining-controls.test.ts',
  ZWNJ: 'a constant, U+200C: confusable-scope.test.ts, joining-controls.test.ts',
  joinerPermitted: "UTS #39's contexts of a joiner: joining-controls.test.ts",
  joiningType: "a character's joining type: joining-tables.test.ts, ucd-tables.test.ts",
  isVirama: 'a virama: joining-tables.test.ts',
  asciiCasefold: 'a form: normalization.test.ts',
  normalize: 'a form by name: format.test.ts, normalization.test.ts',
  isNormalized: 'whether a text is in a form: identifier-format.test.ts, normalization.test.ts',
  nfc: 'a form: identifier-format.test.ts, normalization-forms.test.ts',
  isNfc: 'whether a text is in NFC: identifier-properties.test.ts',
  nfd: 'a form: normalization-forms.test.ts',
  nfkc: 'a form: normalization-forms.test.ts',
  nfkd: 'a form: normalization-forms.test.ts',
  nfkcCasefold: 'a form: normalization-forms.test.ts',
  identifierEnd: 'the end of an identifier in a text: identifier-profile.test.ts',
  identifierViolation: "a profile's first violation: identifier-format.test.ts",
  isIdentifierParserError: "a guard of the library's refusals: parser-error.test.ts",
  profileAdds: "a profile's additions: identifier-profile.test.ts",
  profileAdmits: "a profile's admission of a character: identifier-profile.test.ts",
  profileContinue: "a profile's Continue: identifier-profile.test.ts",
  profileIncoherence: "a profile's incoherence: identifier-profile.test.ts",
  profileMedial: "a profile's medial characters: identifier-profile.test.ts",
  profileStart: "a profile's Start: identifier-profile.test.ts",
  isIdStart: 'a property: identifier-profile.test.ts, invalid-input.test.ts',
  isIdContinue: 'a property: identifier-profile.test.ts, identifier-properties.test.ts',
  isXidStart: 'a property: identifier-profile.test.ts, identifier-properties.test.ts',
  isDefaultIgnorable: 'a property: invalid-input.test.ts, ucd-tables.test.ts',
  isPatternWhitespace: 'a property: invalid-input.test.ts, ucd-tables.test.ts',
  isWhitespace: 'a property: invalid-input.test.ts, ucd-tables.test.ts',
  scriptNamed: 'a script by name: script.test.ts',
  scriptOf: "a character's script: script.test.ts",
};

/** The commit of the hub these figures are of, which `scripts/fetch-references.sh` fetches. */
export const PIN = '9e30c08eeffe4cefadcd5f778cd83600b3198955';

/**
 * The own fields of the library's refusals beside `message` and `stack`: the class's name and the
 * rule, constraint or limit, each a name; the index and the count, figures; and the bound.
 */
const REFUSAL_FIELDS = {
  name: 'name',
  rule: 'name',
  constraint: 'name',
  limit: 'name',
  index: 'figure',
  count: 'figure',
  bound: 'bound',
} as const;

/** The package's index, and what of it the reader does not ask. */
export const EXPORTS: PackageExports = { index: PACKAGE, setAside: SET_ASIDE };

/** The adapter of ltr8-unicode-identifier, of what this host lacks and of the figures stated. */
export function identifierAdapter(
  declared: Declarations = HAS_JOINERS ? LACKS : LACKS_ON_15_0,
  counts: Counts = HAS_JOINERS ? COUNTS : COUNTS_ON_15_0,
): Adapter {
  return {
    hub: HUB,
    exports: EXPORTS,
    formats: { identifier: IDENTIFIER },
    declared,
    own: OWN,
    counts,
    limitBounds: (_format, limit) => LIMIT_BOUNDS[limit] ?? [],
    pin: PIN,
    refusalFields: REFUSAL_FIELDS,
  };
}
