import {
  IdentifierConstraintError,
  type IdentifierBase,
  identifierFormat,
  type IdentifierFormatOptions,
  IdentifierLimitError,
  type IdentifierProfileDeclaration,
  identifierProfile,
  type IdentifierReadRefusal,
  IdentifierSyntaxError,
  type IdentifierValue,
  type IdentifierWriteRefusal,
  isXidContinue,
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
  noteAsked,
  type Options,
  type OwnCapabilities,
  type PortRefusal,
  type ReadEntry,
  type RefusalKind,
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
  // The value is a text: a write is given a text, and an accepted case's write appends its input
  // (A write).
  writesByText: true,
};

/** A refusal the reader's caller refusals give, holding what the library handed them. */
export class CallerRefusal extends Error {
  constructor(readonly refusal: PortRefusal) {
    super('the reader’s caller refusal');
  }
}

function caller(kind: RefusalKind, name: string, more: Partial<PortRefusal> = {}): CallerRefusal {
  return new CallerRefusal({ kind, name, ...more, caller: true });
}

/** The reader's read refusal: each method answers what it is handed. */
export const CALLER_READ: IdentifierReadRefusal = {
  syntax: (_text, _from, _to, _format, rule, index) => caller('syntax', rule, { index }),
  length: (_text, _from, _to, _format, constraint, count, bound) =>
    caller('constraint', constraint, { count, bound }),
  limit: (_text, _from, _to, _format, limit, bound, index) =>
    caller('limit', limit, { bound, index }),
};

/** The reader's write refusal: each method answers what it is handed. */
export const CALLER_WRITE: IdentifierWriteRefusal = {
  syntax: (_text, _format, rule, index) => caller('syntax', rule, { index }),
  length: (_format, constraint, count, bound) => caller('constraint', constraint, { count, bound }),
  limit: (_text, _format, limit, bound, index) => caller('limit', limit, { bound, index }),
};

/**
 * The index, the count and the bound a refusal holds, each wherever the error holds it, so that one
 * where none is due reaches the reader and fails.
 */
function figuresOf(thrown: object): Pick<PortRefusal, 'index' | 'count' | 'bound'> {
  const out: { index?: number; count?: number; bound?: number | bigint } = {};
  for (const key of ['index', 'count', 'bound'] as const) {
    const held: unknown = Reflect.get(thrown, key);
    if (typeof held === 'number' || typeof held === 'bigint') out[key] = held as number;
    else if (held !== undefined) throw new TypeError(`the refusal's ${key} is no number`);
  }
  return out;
}

/** The library's refusal, or the reader's caller refusal, in what a read or a write threw. */
export function refusalOf(thrown: unknown): PortRefusal | undefined {
  if (thrown instanceof CallerRefusal) return thrown.refusal;
  if (thrown instanceof IdentifierSyntaxError) {
    return { kind: 'syntax', name: thrown.rule, ...figuresOf(thrown), caller: false };
  }
  if (thrown instanceof IdentifierLimitError) {
    return { kind: 'limit', name: thrown.limit, ...figuresOf(thrown), caller: false };
  }
  if (thrown instanceof IdentifierConstraintError) {
    return { kind: 'constraint', name: thrown.constraint, ...figuresOf(thrown), caller: false };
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

/** The names of the package's functions called since the last format made, not yet noted. */
const CALLED: string[] = [];

/**
 * A function of the package, called through a recorder: the call is held by the function's own
 * name, and then made, so that no hand-made stand-in is counted. The names are noted in the
 * reader's tally when the format they went into is made ({@link noteCalled}): a case of options
 * refused asks the factory alone, and a profile of a format not made is no question of its shape.
 */
function recorded<A extends unknown[], R>(called: (...args: A) => R): (...args: A) => R {
  return (...args) => {
    CALLED.push(called.name);
    return called(...args);
  };
}

/** Notes in the tally each call held since the last format made, once that format is made. */
function noteCalled(): void {
  for (const name of CALLED.splice(0)) noteAsked(name);
}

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
export function optionsOf(options: Options = {}): IdentifierFormatOptions {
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
  return {
    profile: recorded(identifierProfile)(declaration as Partial<IdentifierProfileDeclaration>),
    ...lengths,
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

/** The greatest `max_length` (The options), with which a value refused for a length is read again. */
const GREATEST = 2048;

export const IDENTIFIER: FormatAdapter = {
  listing: LISTING,
  factory: identifierFormat.name,
  make: (options, asCaller) => {
    CALLED.length = 0;
    const made = identifierFormat({
      ...optionsOf(options),
      ...(asCaller ? { readRefusal: CALLER_READ, writeRefusal: CALLER_WRITE } : {}),
    });
    noteCalled();
    return made;
  },
  standard: { name: 'STANDARD_IDENTIFIER_FORMAT', format: STANDARD_IDENTIFIER_FORMAT },
  // An incoherent profile, and a length out of its range, are each a `RangeError`, of which a
  // refusal of a text is none.
  refusesOptions: (thrown) =>
    thrown instanceof RangeError &&
    !(thrown instanceof IdentifierConstraintError) &&
    !(thrown instanceof IdentifierLimitError),
  reads: READS,
  // The value written is the text as given, which `readString` answers: an accepted case's write
  // appends its `input`, and not its `accepted` (A write).
  valueRead: 'readString',
  writes: [{ name: 'write', check: 'isWritable', args: (_fields, held) => [held] }],
  refusal: refusalOf,
  // The value is read again with the case's options but the lengths, and the greatest
  // `max_length`, since left out it would be 256 (A value written again).
  readAgain: (options) => ({ ...options, max_length: GREATEST }),
  // A character beyond U+FFFF before the range, which no profile reads, and a mark after it, which
  // a form would compose with the text's last character or count in its run of marks.
  around: { before: '\u{1F600}', after: '\u0301' },
  // The format reads a string alone (The capabilities).
  readsOctets: false,
  // Every format the reader makes is of a profile made from the case's options, so every case's
  // shape asks the profile's maker.
  moreRequired: () => [identifierProfile.name],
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
 * it, on a host that has the joiners. It changes with the pin.
 */
const ASKED: Readonly<Record<string, number>> = {
  identifierFormat: 216,
  identifierProfile: 10658,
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
  identifierProfile: 10122,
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

/** The adapter of ltr8-unicode-identifier, of what this host lacks and of the figures stated. */
export function identifierAdapter(
  declared: Declarations = HAS_JOINERS ? LACKS : LACKS_ON_15_0,
  counts: Counts = HAS_JOINERS ? COUNTS : COUNTS_ON_15_0,
): Adapter {
  return {
    hub: HUB,
    formats: { identifier: IDENTIFIER },
    declared,
    own: OWN,
    counts,
    limitBounds: (_format, limit) => LIMIT_BOUNDS[limit] ?? [],
  };
}
