import { isLongerThanCodePoints, isShorterThanCodePoints, utf16Index } from '@ltr8/unicode-units';
import {
  loneSurrogateViolation,
  profileIncoherence,
  shapeViolation,
  type IdentifierProfile,
  type Violation,
  type ViolationRule,
} from './identifier-profile.js';
import { normalize } from './normalization.js';

/** A parser of one profile's identifiers: a text in, the identifier it is in the profile's form out. */

/**
 * The option of a parser that refused a text: `MIN_LENGTH` where its value, what the profile's
 * form makes of it, is fewer code points than `minLength`, `MAX_LENGTH` where it is more than
 * `maxLength`.
 *
 * A minor version may add a constraint, or a kind of refusal ({@link IdentifierParserError}); a
 * caller that matches every constraint keeps a default case.
 */
export type IdentifierConstraint = 'MIN_LENGTH' | 'MAX_LENGTH';

/**
 * Why and where a text is no identifier of a parser's profile. The character refused is at `index`
 * of `value`, where there is a value, and of the text otherwise.
 */
export interface IdentifierSyntaxRefusal {
  /**
   * The rule broken: `EMPTY`, `NOT_START_CHARACTER`, `JOINER_OUT_OF_CONTEXT`, `MEDIAL_AFTER_MEDIAL`,
   * `NOT_IDENTIFIER_CHARACTER` or `MEDIAL_AT_END`, and no other.
   */
  readonly rule: ViolationRule;
  /** A string index, what `codePointAt` takes. 0 for an empty text, where a `Violation` has none. */
  readonly index: number;
  /**
   * What the profile's form made of the text, where that is not the text: normalizing can move a
   * character, and make one that the text does not hold. Absent where the text was in the form, and
   * where it holds a lone surrogate, which is refused before the form is applied. It is the one
   * member of a refusal made of the text, which the hub's stated cases compare in every port.
   */
  readonly value?: string;
}

/**
 * The option that refused a text for the length of its value. The text is well formed, and nothing
 * else of the value was judged.
 */
export interface IdentifierConstraintRefusal {
  readonly constraint: IdentifierConstraint;
  /**
   * The length in code points the value was held to: the parser's `minLength` for `MIN_LENGTH`,
   * its `maxLength` for `MAX_LENGTH`. Every constraint of this library is a length and has one; a
   * constraint that is no length would have none, and the member would be absent.
   */
  readonly bound?: number;
}

/**
 * The limit a text passed: `INPUT_LENGTH` where it is more than 8,192 code points, the most a
 * parser puts in a form, whatever its options. No option moves a limit.
 *
 * A minor version may add a limit; a caller that matches every limit keeps a default case.
 */
export type IdentifierLimit = 'INPUT_LENGTH';

/** The limit that refused a text. Nothing else of the text was judged. */
export interface IdentifierLimitRefusal {
  readonly limit: IdentifierLimit;
  /** The figure the text passed: 8,192 code points for `INPUT_LENGTH`. */
  readonly bound: number;
  /**
   * Where the text passes the bound, a string index, what `codePointAt` takes: where its 8,193rd
   * code point starts, which is 8,192 code points in.
   */
  readonly index: number;
}

/**
 * Why a parser refused a text, as data: `'rule' in refusal` where the text is no identifier of the
 * profile, `'constraint' in refusal` where the parser declined the length of its value, and
 * `'limit' in refusal` where the text is more than a parser reads.
 */
export type IdentifierRefusal =
  IdentifierSyntaxRefusal | IdentifierConstraintRefusal | IdentifierLimitRefusal;

/**
 * Thrown by a parser's `parse` for a text that is no identifier of its profile. `rule`, `index` and
 * `value` are those of an {@link IdentifierSyntaxRefusal} and the contract a caller routes on; the
 * message is for a person to read, and may change. The message states the rule and the index and
 * holds nothing of the text, and the error has no cause: a caller that shows the text quotes it
 * itself, with `@ltr8/unicode-units`' `quote`. `value` is the one member made of the text.
 */
export class IdentifierSyntaxError extends SyntaxError {
  override readonly name = 'IdentifierSyntaxError';
  readonly rule: ViolationRule;
  readonly index: number;
  /** `undefined` where the text was in the profile's form, and the index is into the text. */
  readonly value: string | undefined;

  constructor(message: string, refusal: IdentifierSyntaxRefusal) {
    super(message);
    this.rule = refusal.rule;
    this.index = refusal.index;
    this.value = refusal.value;
  }
}

/**
 * Thrown by a parser's `parse` for a text the length of whose value it declines. It says nothing of
 * what the value holds, which was not judged, and so is no {@link IdentifierSyntaxError}, nor one
 * of these. `constraint` and `bound` are those of an {@link IdentifierConstraintRefusal}. Its
 * message states the option and the bound, and the error has no cause.
 */
export class IdentifierConstraintError extends RangeError {
  override readonly name = 'IdentifierConstraintError';
  readonly constraint: IdentifierConstraint;
  /**
   * As an {@link IdentifierConstraintRefusal}'s: the length in code points the value was held to.
   */
  declare readonly bound?: number;

  constructor(message: string, refusal: IdentifierConstraintRefusal) {
    super(message);
    this.constraint = refusal.constraint;
    if (refusal.bound !== undefined) this.bound = refusal.bound;
  }
}

/**
 * Thrown by a parser's `parse` for a text of more than it reads, which no option moves: the
 * receiver stores the text another way, or reads it with another reader. It says nothing of what
 * the text holds, which was not judged, and is neither of the other kinds. `limit`, `bound` and
 * `index` are those of an {@link IdentifierLimitRefusal}. Its message states the bound and the
 * index, and the error has no cause.
 */
export class IdentifierLimitError extends RangeError {
  override readonly name = 'IdentifierLimitError';
  readonly limit: IdentifierLimit;
  readonly bound: number;
  readonly index: number;

  constructor(message: string, refusal: IdentifierLimitRefusal) {
    super(message);
    this.limit = refusal.limit;
    this.bound = refusal.bound;
    this.index = refusal.index;
  }
}

/**
 * Every refusal of a text by a parser's `parse`: an {@link IdentifierSyntaxError} where the text is
 * no identifier of the profile, an {@link IdentifierConstraintError} where the parser declines the
 * length of its value, an {@link IdentifierLimitError} where the text is more than a parser reads.
 * Each keeps its own host class, so the union has no class of its own;
 * {@link isIdentifierParserError} stands for catching it, and `instanceof` narrows over it. A minor
 * version may add a kind of refusal, as it may a rule, a constraint or a limit; a caller that
 * matches every kind keeps a default case.
 */
export type IdentifierParserError =
  IdentifierSyntaxError | IdentifierConstraintError | IdentifierLimitError;

/**
 * Whether `e` is an {@link IdentifierParserError}: one of its kinds, and not any other
 * `SyntaxError` or `RangeError`, such as the `RangeError` of options no parser can be made with. It
 * throws nothing, whatever it is given.
 */
export function isIdentifierParserError(e: unknown): e is IdentifierParserError {
  return (
    e instanceof IdentifierSyntaxError ||
    e instanceof IdentifierConstraintError ||
    e instanceof IdentifierLimitError
  );
}

/**
 * What {@link identifierParser} makes a parser of. Each length is in code points, of the value,
 * what the profile's form makes of a text.
 */
export interface IdentifierParserOptions {
  /** A coherent profile, whose `normalization` is the form a text is put in. */
  readonly profile: IdentifierProfile;
  /** The fewest code points a value may be, 0 or more: 0 where it is left out. */
  readonly minLength?: number;
  /** The most code points a value may be, 1 to 2,048: 256 where it is left out. */
  readonly maxLength?: number;
}

/**
 * Reads a text as an identifier of one profile. A text is judged in this order, and is refused for
 * the first that refuses it:
 *
 * 1. its length against the input ceiling of 8,192 code points, a limit, before anything else is
 *    asked of it;
 * 2. a lone surrogate, at the first;
 * 3. it is put in the profile's form, which refuses nothing;
 * 4. the length of that value against `minLength`, then against `maxLength`;
 * 5. the value, as `identifierViolation` judges a text.
 *
 * The input ceiling guards the form, whose cost grows with the text, so it is of the text as it is
 * given. A text with a lone surrogate is not well formed, and is refused whatever the profile and
 * its form would make of it: where `NFKC_CASEFOLD` removes a character from between two halves,
 * they would become a pair that the text does not hold. It is refused in the text as it is given,
 * as `NOT_START_CHARACTER` where it comes first and `NOT_IDENTIFIER_CHARACTER` after that, and has
 * no value whose length could be judged. A well-formed text's value is in the form, so nothing is
 * refused as `NOT_NORMALIZED`.
 *
 * A length is in code points, which every port of this library counts alike: a character beyond
 * U+FFFF counts one, and so does a lone surrogate. `minLength` and `maxLength` count the value,
 * which may be longer or shorter than its text: `e` and U+0301 are one code point in `NFC`, and a
 * soft hyphen none in `NFKC_CASEFOLD`.
 *
 * The four members agree on every text. A parser is frozen and keeps nothing of what it read, and
 * its members may be called apart from it.
 */
export interface IdentifierParser {
  /** What the parser was made with, each length left out as its default. */
  readonly options: Required<IdentifierParserOptions>;
  /**
   * The identifier `text` is, in the profile's form: `text` itself where it is in the form already.
   * Compare and keep it, and never the text.
   *
   * @throws IdentifierSyntaxError if `text` is no identifier of the profile
   * @throws IdentifierConstraintError if the parser declines the length of its value
   * @throws IdentifierLimitError if `text` is more than 8,192 code points
   * @throws TypeError if `text` is not a string
   */
  readonly parse: (text: string) => string;
  /** The identifier `text` is, or `undefined` where it is refused, as what is not a string is. */
  readonly tryParse: (text: string) => string | undefined;
  /**
   * Whether `text` reads. That one does is not that it is an identifier as it stands: a parser of a
   * profile in `NFC` reads `e` and U+0301, which `identifierViolation` refuses.
   */
  readonly isValid: (text: string) => boolean;
  /**
   * Why `parse` would refuse `text`, frozen and with no error made, or `undefined` where it would
   * not: for a caller that words its own diagnostics.
   *
   * @throws TypeError if `text` is not a string
   */
  readonly refusal: (text: string) => IdentifierRefusal | undefined;
}

const DEFAULT_MAX_LENGTH = 256;
const MAX_LENGTH_CEILING = 2048;
/** The most code points of a text a parser puts in a form, whatever its options. */
const INPUT_CEILING = 8192;

/** A refusal and the message `parse` gives it. */
interface Refused {
  readonly refusal: IdentifierRefusal;
  readonly message: string;
}

/** The refusal of a text over the input ceiling, at the code point that passes it. */
function overCeiling(text: string): Refused {
  const index = utf16Index(text, INPUT_CEILING);
  return {
    refusal: { limit: 'INPUT_LENGTH', bound: INPUT_CEILING, index },
    message:
      `the text passes ${String(INPUT_CEILING)} code points, the most a parser reads, ` +
      `at index ${String(index)}`,
  };
}

/** The refusal of the first lone surrogate of `text`, or `undefined` where it holds none. */
function loneSurrogate(text: string): Refused | undefined {
  const lone = loneSurrogateViolation(text);
  if (lone === undefined) return undefined;
  const { rule, index = 0, message } = lone;
  return { refusal: { rule, index }, message };
}

/**
 * What a parser answers for `text`, which the profile's form made `value` and `violation` refuses.
 * It is apart from the read of an ordinary name, which is faster without it.
 */
function judged(text: string, value: string, violation: Violation | undefined): string | Refused {
  const lone = loneSurrogate(text);
  if (lone !== undefined) return lone;
  if (violation === undefined) return value;
  const { rule, index = 0, message } = violation;
  return value === text
    ? { refusal: { rule, index }, message }
    : { refusal: { rule, index, value }, message: `once normalized, ${message}` };
}

/**
 * The parser of `options.profile`'s identifiers. Make one once, and not for each read: what makes a
 * profile incoherent is asked here.
 *
 * @throws RangeError if the profile is incoherent (`profileIncoherence`), or if a length is no
 *   integer, `minLength` is below 0, `maxLength` is below 1 or above 2,048, or `minLength` is above
 *   `maxLength`, given or by default
 * @throws TypeError if a length is given and is no number
 */
export function identifierParser(options: IdentifierParserOptions): IdentifierParser {
  const { profile } = options;
  const minLength = lengthOption('minLength', options.minLength, 0, 0);
  const maxLength = lengthOption('maxLength', options.maxLength, DEFAULT_MAX_LENGTH, 1);
  if (minLength > maxLength) {
    throw new RangeError(
      `minLength ${String(minLength)} is above maxLength ${String(maxLength)}, in code points`,
    );
  }
  const problems = profileIncoherence(profile);
  if (problems.length > 0) {
    throw new RangeError(
      `an incoherent identifier profile: ${problems.map((each) => each.message).join('; ')}`,
    );
  }
  // Whether the profile admits a lone surrogate, which only one that adds it does.
  const surrogateAdded = [profile.startAdd, profile.continueAdd, profile.medial].some((set) =>
    set.some((each) => each >= 0xd800 && each <= 0xdfff),
  );
  const tooShort: Refused = {
    refusal: { constraint: 'MIN_LENGTH', bound: minLength },
    message: `the value is shorter than minLength, ${String(minLength)} code points`,
  };
  const tooLong: Refused = {
    refusal: { constraint: 'MAX_LENGTH', bound: maxLength },
    message: `the value is longer than maxLength, ${String(maxLength)} code points`,
  };
  const read = (text: string): string | Refused => {
    if (isLongerThanCodePoints(text, INPUT_CEILING)) return overCeiling(text);
    const value = normalize(profile.normalization, text);
    // A lone surrogate is refused before the value's length and the profile, and is looked for
    // only where it could change the answer: where either refuses, where the form changed the
    // text, or where the profile adds a surrogate.
    const length = isShorterThanCodePoints(value, minLength)
      ? tooShort
      : isLongerThanCodePoints(value, maxLength)
        ? tooLong
        : undefined;
    if (length !== undefined) return loneSurrogate(text) ?? length;
    const violation = shapeViolation(profile, value);
    if (value === text && violation === undefined && !surrogateAdded) return value;
    return judged(text, value, violation);
  };
  return Object.freeze<IdentifierParser>({
    options: Object.freeze({ profile, minLength, maxLength }),
    parse: (text) => {
      const answer = read(string(text));
      if (typeof answer === 'string') return answer;
      const { refusal, message } = answer;
      if ('rule' in refusal) throw new IdentifierSyntaxError(message, refusal);
      if ('limit' in refusal) throw new IdentifierLimitError(message, refusal);
      throw new IdentifierConstraintError(message, refusal);
    },
    tryParse: (text) => {
      const answer = typeof text === 'string' ? read(text) : undefined;
      return typeof answer === 'string' ? answer : undefined;
    },
    isValid: (text) => typeof text === 'string' && typeof read(text) === 'string',
    refusal: (text) => {
      const answer = read(string(text));
      return typeof answer === 'string' ? undefined : Object.freeze(answer.refusal);
    },
  });
}

function string(text: unknown): string {
  if (typeof text !== 'string') throw new TypeError('text must be a string');
  return text;
}

function lengthOption(name: string, given: unknown, otherwise: number, least: number): number {
  if (given === undefined) return otherwise;
  if (typeof given !== 'number') throw new TypeError(`${name} must be a number`);
  // `minLength` is held to `maxLength` as well, so the one ceiling serves both.
  if (!Number.isInteger(given) || given < least || given > MAX_LENGTH_CEILING) {
    throw new RangeError(
      `${name} ${String(given)} is no whole number of code points from ${String(least)} to ${String(MAX_LENGTH_CEILING)}`,
    );
  }
  return given;
}
