import {
  IdentifierConstraintError,
  type IdentifierFormat,
  identifierFormat,
  type IdentifierLimit,
  IdentifierLimitError,
  type IdentifierBase,
  type IdentifierProfileDeclaration,
  identifierProfile,
  IdentifierSyntaxError,
  isXidContinue,
  type Normalization,
  STANDARD_IDENTIFIER_FORMAT,
} from '../../src/index.js';
import { type Refusal as IdentifierRefusal } from '../refusal-of.js';
import {
  type CaseRefusal,
  codePointIndex,
  type Declarations,
  type Format,
  hubCases,
  type HubCase,
  type Json,
  judgeOptions,
  judgeRead,
  type ListedLimit,
  OCTETS_CAPABILITY,
  type OwnCapabilities,
  suiteLimits,
  type SyntaxRefusal,
} from './suite.js';

/**
 * The judge of ltr8-unicode-identifier's stated cases: each is asked of every read of a format of
 * its options, of the text and of a range of a larger text, `read`, `tryRead`, `readString`,
 * `tryReadString`, `readValue`, `tryReadValue` and `isValid`, and of its write, `write` and
 * `isWritable`; and of the format of no option where the case sets none.
 */

export const IDENTIFIER_FORMATS: Readonly<Record<string, Format>> = {
  identifier: {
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
    constraints: ['min_length', 'max_length'],
    textConstraints: ['min_length', 'max_length'],
    writes: false,
  },
};

/** The hub whose cases these are. */
export const HUB = 'ltr8-unicode-identifier';

/** Each refusal the hub's README lists as a limit, by the name this port's limit kind gives it. */
export const PORT_LIMITS: Readonly<Record<string, IdentifierLimit>> = {
  INPUT_LENGTH: 'INPUT_LENGTH',
  MARKS_IN_A_ROW: 'MARKS_IN_A_ROW',
};

/** The bound each limit carries, as the hub's `docs/parser.md` states it. */
const LIMIT_BOUNDS: Readonly<Record<IdentifierLimit, number>> = {
  INPUT_LENGTH: 8192,
  MARKS_IN_A_ROW: 30,
};

let listed: readonly ListedLimit[] | undefined;

/**
 * The README's list of limits, read once from the pinned hub.
 *
 * @throws Error if the README's section of limits is the suite's fault
 */
export function listedLimits(): readonly ListedLimit[] {
  if (listed === undefined) {
    const read = suiteLimits(hubCases(HUB));
    if ('fault' in read) throw new Error(`README.md ${read.fault}`);
    listed = read;
  }
  return listed;
}

/** The refusals the README lists as limits of `format`. */
function limitsOf(format: string): ReadonlySet<string> {
  return new Set(
    listedLimits()
      .filter((row) => row.reads.includes(format))
      .map((row) => row.refusal),
  );
}

/**
 * A refusal the library threw, as data, its index moved back by `shift`, or `undefined` where it is
 * none of the library's.
 */
function dataOf(thrown: unknown, shift = 0): IdentifierRefusal | undefined {
  if (thrown instanceof IdentifierSyntaxError) {
    const { rule, index } = thrown;
    return { rule, index: index - shift };
  }
  if (thrown instanceof IdentifierConstraintError) {
    return thrown.bound === undefined
      ? { constraint: thrown.constraint }
      : { constraint: thrown.constraint, bound: thrown.bound };
  }
  if (thrown instanceof IdentifierLimitError) {
    return { limit: thrown.limit, bound: thrown.bound, index: thrown.index - shift };
  }
  return undefined;
}

/** The hub's own capability: a case whose answer turns on a joiner that a host of 15.1 admits. */
export const JOINERS_CAPABILITY = 'joiners';

const FULL_BASES: readonly (Json | undefined)[] = [undefined, 'XID', 'ID'];

/** What marks it, as the hub's `conformance/cases/README.md` states. */
export const IDENTIFIER_CAPABILITIES: OwnCapabilities = {
  [JOINERS_CAPABILITY]: (c) =>
    c.input !== undefined &&
    /[\u{200c}\u{200d}]/u.test(c.input) &&
    FULL_BASES.includes(c.options?.continue_base) &&
    c.options?.normalization !== 'NFKC_CASEFOLD',
};

/** What this port lacks whatever its host, as the hub's `docs/differences.md` declares it. */
export const LACKS: Declarations = { [OCTETS_CAPABILITY]: 'a format reads a string' };

/** What it lacks on a host of Unicode 15.0, which has a joiner in no identifier property. */
export const LACKS_ON_15_0: Declarations = {
  ...LACKS,
  [JOINERS_CAPABILITY]: 'the host has a joiner in no identifier property',
};

/** What it lacks on this host, which is asked for the property itself. */
export const LACKS_HERE: Declarations = isXidContinue(0x200c) ? LACKS : LACKS_ON_15_0;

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

/** The names that an option takes, for one that takes a name. */
const NAMES: Readonly<Record<string, readonly string[]>> = {
  start_base: BASES,
  continue_base: BASES,
  normalization: FORMS,
};

/**
 * The format of a case's options. The library refuses a name that is none with the `RangeError` it
 * refuses an incoherent profile with, so a name is held to the library's own first: one that is
 * none is a fault of the case, and a `TypeError`.
 */
function formatOf(c: HubCase): IdentifierFormat {
  const declaration: Partial<Record<keyof IdentifierProfileDeclaration, Json>> = {};
  const lengths: { minLength?: number; maxLength?: number } = {};
  for (const [name, value] of Object.entries(c.options ?? {})) {
    const option = PROFILE_OPTIONS[name];
    if (option !== undefined) {
      if (typeof value !== 'string') throw new TypeError(`the option ${name} is no text`);
      if (NAMES[name]?.includes(value) === false) {
        throw new TypeError(`the option ${name} has no value ${value}`);
      }
      declaration[option] = value;
    } else if (typeof value !== 'number') throw new TypeError(`the option ${name} is no integer`);
    else if (name === 'min_length') lengths.minLength = value;
    else if (name === 'max_length') lengths.maxLength = value;
    else throw new TypeError(`the option ${name} is not read`);
  }
  const profile = identifierProfile(declaration as Parameters<typeof identifierProfile>[0]);
  return identifierFormat({ profile, ...lengths });
}

/** The formats a case is asked of: of its options, and the format of no option where it sets none. */
function formatsOf(c: HubCase): readonly (readonly [string, IdentifierFormat])[] {
  const made: [string, IdentifierFormat] = ['a format', formatOf(c)];
  return c.options === undefined || Object.keys(c.options).length === 0
    ? [made, ['the standard format', STANDARD_IDENTIFIER_FORMAT]]
    : [made];
}

/** The value function of the hub's reads: the identifier, checked to be handed its range. */
function identifierOf(given: string, from: number, to: number) {
  return (text: string, start: number, end: number, value: string): string => {
    if (text !== given || start !== from || end !== to) {
      return `handed ${JSON.stringify([start, end])}, not ${JSON.stringify([from, to])}`;
    }
    return value;
  };
}

/** What differs between the library's answers and the case's, empty where the case holds. */
export function judgeIdentifier(c: HubCase): readonly string[] {
  if (c.refused?.options === true) {
    return judgeOptions(
      c,
      { identifierFormat: () => formatOf(c) },
      (thrown) => thrown instanceof RangeError,
    );
  }
  const text = c.input;
  if (text === undefined) return ['the case holds no input, and a format reads a text'];
  const refused = statedRefusal(c, text);
  const out: string[] = [];
  for (const [named, format] of formatsOf(c)) {
    // The text whole, and as the range of a larger text: each index the read gives is into the
    // larger text, and is moved back by the range's start before it is judged.
    for (const [where, given, from] of [
      ['', text, 0],
      [' of a range', `\u{1F600}${text}\u{1F600}`, 2],
    ] as const) {
      const to = from + text.length;
      const ranged = from === 0 ? [] : [from, to];
      const syntax = (thrown: unknown) => {
        const data = dataOf(thrown, from);
        const said = data === undefined ? undefined : refused(data);
        return said !== undefined && 'reason' in said ? said : undefined;
      };
      const constraint = (thrown: unknown) => {
        const data = dataOf(thrown, from);
        const said = data === undefined ? undefined : refused(data);
        return said !== undefined && 'constraint' in said ? said.constraint : undefined;
      };
      const differs = (value: string, accepted: Json) =>
        value === accepted
          ? undefined
          : `${JSON.stringify(value)}, expected ${JSON.stringify(accepted)}`;
      const asGiven = (value: string) =>
        value === text ? undefined : `${JSON.stringify(value)}, expected the text as given`;
      const said = (each: readonly string[]) => each.map((d) => `${named}${where}: ${d}`);
      out.push(
        ...said(
          judgeRead<string>(c, {
            raising: {
              read: () => format.read(given, ...ranged),
              readValue: () => format.readValue(given, identifierOf(given, from, to), ...ranged),
            },
            optional: {
              tryRead: () => format.tryRead(given, ...ranged),
              tryReadValue: () =>
                format.tryReadValue(given, identifierOf(given, from, to), ...ranged),
            },
            boolean: {
              isValid: () => format.isValid(given, ...ranged),
              isWritable: () => format.isWritable(given, ...ranged),
            },
            syntax,
            constraint,
            differs,
          }),
        ),
        ...said(
          judgeRead<string>(c, {
            raising: { readString: () => format.readString(given, ...ranged) },
            optional: { tryReadString: () => format.tryReadString(given, ...ranged) },
            syntax,
            constraint,
            differs: asGiven,
          }),
        ),
      );
    }
    // A write of the text: as `readString` reads it, refused for the same reason at the same index.
    out.push(
      ...judgeRead<string>(c, {
        raising: { write: () => format.write(text) },
        syntax: (thrown) => {
          const data = dataOf(thrown);
          const said = data === undefined ? undefined : refused(data);
          return said !== undefined && 'reason' in said ? said : undefined;
        },
        constraint: (thrown) => {
          const data = dataOf(thrown);
          const said = data === undefined ? undefined : refused(data);
          return said !== undefined && 'constraint' in said ? said.constraint : undefined;
        },
        differs: (value) =>
          value === text ? undefined : `${JSON.stringify(value)}, expected the text as given`,
      }).map((d) => `${named}: ${d}`),
    );
    const constraint = c.refused?.constraint;
    if (constraint !== undefined) out.push(...boundDifferences(c, constraint, format, text));
  }
  return out;
}

/**
 * How the library's refusal of `text` is stated as the case states one. The README's list of
 * limits says which refusal is a limit: the library refuses it with its limit kind, of the limit
 * {@link PORT_LIMITS} names, with its bound and with the index the case states, and with no other
 * kind. Anything else is stated as a refusal no case states, naming what is wrong, so that the
 * case fails. Every index is into the text.
 */
function statedRefusal(c: HubCase, text: string): (refusal: IdentifierRefusal) => CaseRefusal {
  const listed = limitsOf(c.format);
  return (refusal) => {
    if ('rule' in refusal) {
      if (listed.has(refusal.rule)) {
        return { reason: `${refusal.rule} as a syntax error, which is a limit`, index: undefined };
      }
      const syntax: SyntaxRefusal = {
        reason: refusal.rule,
        index: codePointIndex(text, refusal.index),
      };
      return syntax;
    }
    if ('constraint' in refusal) {
      const name = refusal.constraint.toLowerCase();
      return listed.has(name)
        ? { constraint: `${name} as a constraint, which is a limit` }
        : { constraint: name };
    }
    const name = Object.keys(PORT_LIMITS).find(
      (each) => PORT_LIMITS[each] === refusal.limit && listed.has(each),
    );
    if (name === undefined) {
      return {
        constraint: `the limit ${refusal.limit}, which the README lists for no ${c.format}`,
      };
    }
    const bound = LIMIT_BOUNDS[refusal.limit];
    if (refusal.bound !== bound) {
      return {
        constraint: `${name} with the bound ${String(refusal.bound)}, not ${String(bound)}`,
      };
    }
    return { reason: name, index: codePointIndex(text, refusal.index) };
  };
}

/**
 * What differs in the `bound` of a refusal for a length, of a read and of a write, from the length
 * the case's option holds the text to, or the format's default where the case sets none.
 */
function boundDifferences(
  c: HubCase,
  constraint: string,
  format: IdentifierFormat,
  text: string,
): readonly string[] {
  const set = c.options?.[constraint];
  const expected =
    typeof set === 'number'
      ? set
      : constraint === 'min_length'
        ? format.options.minLength
        : format.options.maxLength;
  const boundOf = (run: () => unknown): number | undefined => {
    try {
      run();
    } catch (error) {
      if (error instanceof IdentifierConstraintError) return error.bound;
    }
    return undefined;
  };
  const bounds = {
    read: boundOf(() => format.read(text)),
    write: boundOf(() => format.write(text)),
  };
  return Object.entries(bounds)
    .filter(([, bound]) => bound !== expected)
    .map(([way, bound]) => `${way}'s bound is ${String(bound)}, expected ${String(expected)}`);
}
