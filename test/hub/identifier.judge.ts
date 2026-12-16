import {
  IdentifierConstraintError,
  type IdentifierLimit,
  IdentifierLimitError,
  type IdentifierParser,
  identifierParser,
  type IdentifierBase,
  type IdentifierProfileDeclaration,
  type IdentifierRefusal,
  identifierProfile,
  IdentifierSyntaxError,
  isXidContinue,
  type Normalization,
} from '../../src/index.js';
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
 * The judge of ltr8-unicode-identifier's stated cases: each is asked of every way in to a parser
 * of its options, `parse`, `tryParse`, `isValid` and `refusal`.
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
    refusalValue: true,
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

/** A refusal the library threw, as data, or `undefined` where it is none of the library's. */
function dataOf(thrown: unknown): IdentifierRefusal | undefined {
  if (thrown instanceof IdentifierSyntaxError) {
    const { rule, index, value } = thrown;
    return value === undefined ? { rule, index } : { rule, index, value };
  }
  if (thrown instanceof IdentifierConstraintError) {
    return thrown.bound === undefined
      ? { constraint: thrown.constraint }
      : { constraint: thrown.constraint, bound: thrown.bound };
  }
  if (thrown instanceof IdentifierLimitError) {
    return { limit: thrown.limit, bound: thrown.bound, index: thrown.index };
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
export const LACKS: Declarations = { [OCTETS_CAPABILITY]: 'a parser reads a string' };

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
 * The parser of a case's options. The library refuses a name that is none with the `RangeError` it
 * refuses an incoherent profile with, so a name is held to the library's own first: one that is
 * none is a fault of the case, and a `TypeError`.
 */
function parserOf(c: HubCase): IdentifierParser {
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
  return identifierParser({ profile, ...lengths });
}

/** What differs between the library's answers and the case's, empty where the case holds. */
export function judgeIdentifier(c: HubCase): readonly string[] {
  if (c.refused?.options === true) {
    return judgeOptions(
      c,
      { identifierParser: () => parserOf(c) },
      (thrown) => thrown instanceof RangeError,
    );
  }
  const text = c.input;
  if (text === undefined) return ['the case holds no input, and a parser reads a text'];
  const parser = parserOf(c);
  const refused = statedRefusal(c, text);
  const differences = judgeRead<string, IdentifierRefusal>(c, {
    raising: { parse: () => parser.parse(text) },
    optional: { tryParse: () => parser.tryParse(text) },
    boolean: { isValid: () => parser.isValid(text) },
    refusal: { refusal: () => parser.refusal(text) },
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
    refused,
    differs: (value, accepted) =>
      value === accepted
        ? undefined
        : `${JSON.stringify(value)}, expected ${JSON.stringify(accepted)}`,
  });
  const constraint = c.refused?.constraint;
  return constraint === undefined
    ? differences
    : [...differences, ...boundDifferences(c, constraint, parser, text)];
}

/**
 * How the library's refusal of `text` is stated as the case states one. The README's list of
 * limits says which refusal is a limit: the library refuses it with its limit kind, of the limit
 * {@link PORT_LIMITS} names, with its bound and with the index the case states, and with no other
 * kind. Anything else is stated as a refusal no case states, naming what is wrong, so that the
 * case fails. An index is into the value where the refusal has one, and into the text otherwise.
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
        index: codePointIndex(refusal.value ?? text, refusal.index),
        value: refusal.value,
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
 * What differs in the `bound` of a refusal for a length, thrown and as data, from the length the
 * case's option holds the text to, or the parser's default where the case sets none.
 */
function boundDifferences(
  c: HubCase,
  constraint: string,
  parser: IdentifierParser,
  text: string,
): readonly string[] {
  const set = c.options?.[constraint];
  const expected =
    typeof set === 'number'
      ? set
      : constraint === 'min_length'
        ? parser.options.minLength
        : parser.options.maxLength;
  let thrown: unknown;
  try {
    parser.parse(text);
  } catch (error) {
    thrown = error;
  }
  const refusal = parser.refusal(text);
  const bounds = {
    parse: thrown instanceof IdentifierConstraintError ? thrown.bound : undefined,
    refusal: refusal !== undefined && 'constraint' in refusal ? refusal.bound : undefined,
  };
  return Object.entries(bounds)
    .filter(([, bound]) => bound !== expected)
    .map(([way, bound]) => `${way}'s bound is ${String(bound)}, expected ${String(expected)}`);
}
