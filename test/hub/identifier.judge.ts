import {
  IdentifierConstraintError,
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
  codePointIndex,
  type Declarations,
  type Format,
  type HubCase,
  type Json,
  judgeOptions,
  judgeRead,
  OCTETS_CAPABILITY,
  type OwnCapabilities,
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
  /** An index is into the value where the refusal has one, and into the text where it has none. */
  const syntax = (refusal: {
    readonly rule: string;
    readonly index: number;
    readonly value?: string | undefined;
  }): SyntaxRefusal => ({
    reason: refusal.rule,
    index: codePointIndex(refusal.value ?? text, refusal.index),
    value: refusal.value,
  });
  const differences = judgeRead<string, IdentifierRefusal>(c, {
    raising: { parse: () => parser.parse(text) },
    optional: { tryParse: () => parser.tryParse(text) },
    boolean: { isValid: () => parser.isValid(text) },
    refusal: { refusal: () => parser.refusal(text) },
    syntax: (thrown) => (thrown instanceof IdentifierSyntaxError ? syntax(thrown) : undefined),
    constraint: (thrown) =>
      thrown instanceof IdentifierConstraintError ? thrown.constraint.toLowerCase() : undefined,
    refused: (answer) =>
      'constraint' in answer ? { constraint: answer.constraint.toLowerCase() } : syntax(answer),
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
  const bounds = {
    parse: thrown instanceof IdentifierConstraintError ? thrown.bound : undefined,
    refusal: (parser.refusal(text) as { readonly bound?: number } | undefined)?.bound,
  };
  return Object.entries(bounds)
    .filter(([, bound]) => bound !== expected)
    .map(([way, bound]) => `${way}'s bound is ${String(bound)}, expected ${String(expected)}`);
}
