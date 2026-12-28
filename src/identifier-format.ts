import {
  codePointLength,
  isLongerThanCodePoints,
  isShorterThanCodePoints,
  utf16Index,
} from '@ltr8/unicode-units';
import {
  identifierProfile,
  loneSurrogateViolation,
  profileIncoherence,
  shapeViolation,
  type IdentifierBase,
  type IdentifierProfile,
  type Violation,
  type ViolationRule,
} from './identifier-profile.js';
import { knownForm, normalize, type Normalization } from './normalization.js';
import { writtenIndex } from './written-index.js';

/** A format of one profile's identifiers: a text in, the identifier it is in the profile's form out. */

/**
 * The option of a format that refused a text: `MIN_LENGTH` where its value, what the profile's
 * form makes of it, is fewer code points than `minLength`, `MAX_LENGTH` where it is more than
 * `maxLength`.
 *
 * A minor version may add a constraint, or a kind of refusal ({@link IdentifierParserError}); a
 * caller that matches every constraint keeps a default case.
 */
export type IdentifierConstraint = 'MIN_LENGTH' | 'MAX_LENGTH';

/**
 * Why and where a text is no identifier of a format's profile, as an error states it inside the
 * library. The character refused is at `index` of the text, as the caller wrote it, and holds nothing
 * else of it.
 */
interface IdentifierSyntaxRefusal {
  /**
   * The rule broken: `EMPTY`, `NOT_START_CHARACTER`, `JOINER_OUT_OF_CONTEXT`, `MEDIAL_AFTER_MEDIAL`,
   * `NOT_IDENTIFIER_CHARACTER` or `MEDIAL_AT_END`, and no other.
   */
  readonly rule: ViolationRule;
  /**
   * A string index into the text, what `codePointAt` takes: where the profile's form changed the
   * text, the start of the character written whose form holds the character refused, and the
   * start of the run the form composes or reorders as one, where it holds it. 0 for an empty
   * value, where a `Violation` has none.
   */
  readonly index: number;
}

/**
 * The option that refused a text for the length of its value. The text is well formed, and nothing
 * else of the value was judged.
 */
interface IdentifierConstraintRefusal {
  readonly constraint: IdentifierConstraint;
  /**
   * The length in code points the value was held to: the format's `minLength` for `MIN_LENGTH`,
   * its `maxLength` for `MAX_LENGTH`. Every constraint of this library is a length and has one; a
   * constraint that is no length would have none, and the member would be absent.
   */
  readonly bound?: number;
  /**
   * The value's length in code points, which the bound refused: the figure a caller's `length`
   * refusal is handed. Absent on a constraint that is no length.
   */
  readonly count?: number;
}

/**
 * The limit a text passed: `INPUT_LENGTH` where it is more than 8,192 code points, the most a
 * format puts in a form, and `MARKS_IN_A_ROW` where it has more than 30 marks in a row as it is
 * written, the most of a run a format puts in a form, whatever its options. No option moves a
 * limit.
 *
 * A minor version may add a limit; a caller that matches every limit keeps a default case.
 */
export type IdentifierLimit = 'INPUT_LENGTH' | 'MARKS_IN_A_ROW';

/**
 * The limit that refused a text. Nothing else of the text was judged, but that a text with more
 * than 30 marks in a row was first searched whole for a lone surrogate, and has none.
 */
interface IdentifierLimitRefusal {
  readonly limit: IdentifierLimit;
  /**
   * The figure the text passed: 8,192 code points for `INPUT_LENGTH`, 30 marks for
   * `MARKS_IN_A_ROW`.
   */
  readonly bound: number;
  /**
   * Where in the text, a string index, what `codePointAt` takes: for `INPUT_LENGTH` where its
   * 8,193rd code point starts, which is 8,192 code points in; for `MARKS_IN_A_ROW` where the run's
   * first mark starts.
   */
  readonly index: number;
}

/**
 * Thrown by the library's refusal of a read or a write of a format, for a text that is no identifier
 * of its profile. `rule` and `index` are those the refusal was handed, and the contract a caller
 * routes on; the message is for a person to read, and may change. The error holds nothing of the text, and has no cause:
 * a caller that shows the text quotes it itself, with `@ltr8/unicode-units`' `quote`.
 */
export class IdentifierSyntaxError extends SyntaxError {
  override readonly name = 'IdentifierSyntaxError';
  readonly rule: ViolationRule;
  readonly index: number;

  constructor(message: string, refusal: IdentifierSyntaxRefusal) {
    super(message);
    this.rule = refusal.rule;
    this.index = refusal.index;
  }
}

/**
 * Thrown by the library's refusal of a read or a write, for a text the length of whose value the
 * format declines. It says nothing of what the value holds, which was not judged, and so is no
 * {@link IdentifierSyntaxError}, nor one of these. `constraint` and `bound` are those the refusal
 * was handed. Its message states the option and the bound, and the error has no cause.
 */
export class IdentifierConstraintError extends RangeError {
  override readonly name = 'IdentifierConstraintError';
  readonly constraint: IdentifierConstraint;
  /**
   * The length in code points the value was held to: the format's `minLength` for `MIN_LENGTH`,
   * its `maxLength` for `MAX_LENGTH`.
   */
  declare readonly bound?: number;
  /**
   * The value's length in code points, which the {@link bound} refused: of a read, the range's in
   * the profile's form; of a write, the text's. It is the `count` a caller's `length` refusal is
   * handed, and is absent only from an error made without one.
   */
  declare readonly count?: number;

  constructor(message: string, refusal: IdentifierConstraintRefusal) {
    super(message);
    this.constraint = refusal.constraint;
    if (refusal.bound !== undefined) this.bound = refusal.bound;
    if (refusal.count !== undefined) this.count = refusal.count;
  }
}

/**
 * Thrown by the library's refusal of a read or a write, for a text of more than a format reads,
 * which no option moves: the receiver stores the text another way, or reads it with another reader.
 * It says nothing of what the text holds, which was not judged, but that a text refused for its
 * marks in a row was first searched for a lone surrogate and has none; and it is neither of the
 * other kinds. `limit`, `bound` and `index` are those the refusal was handed. Its message states the
 * bound and the index, and the error has no cause.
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
 * Every refusal of a text by the library's refusals: an {@link IdentifierSyntaxError} where the text
 * is no identifier of the profile, an {@link IdentifierConstraintError} where the format declines the
 * length of its value, an {@link IdentifierLimitError} where the text is more than a format reads.
 * Each keeps its own host class, so the union has no class of its own;
 * {@link isIdentifierParserError} stands for catching it, and `instanceof` narrows over it. A minor
 * version may add a kind of refusal, as it may a rule, a constraint or a limit; a caller that
 * matches every kind keeps a default case.
 */
export type IdentifierParserError =
  IdentifierSyntaxError | IdentifierConstraintError | IdentifierLimitError;

/**
 * Whether `e` is an {@link IdentifierParserError}: one of its kinds, and not any other
 * `SyntaxError` or `RangeError`, such as the `RangeError` of options no format can be made with. It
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
 * What {@link identifierFormat} makes a format of. Each length is in code points, of the value,
 * what the profile's form makes of a text. An option left out is its default.
 */
export interface IdentifierFormatOptions {
  /**
   * A coherent profile, whose `normalization` is the form a text is put in: `identifierProfile()`,
   * UAX #31's default identifier in NFC, where it is left out.
   */
  readonly profile?: IdentifierProfile;
  /** The fewest code points a value may be, 0 to 2,048: 0 where it is left out. */
  readonly minLength?: number;
  /** The most code points a value may be, 1 to 2,048: 256 where it is left out. */
  readonly maxLength?: number;
  /** What a read throws in place of a value: {@link IDENTIFIER_READ_REFUSAL} where left out. */
  readonly readRefusal?: IdentifierReadRefusal;
  /** What a write throws in place of a text: {@link IDENTIFIER_WRITE_REFUSAL} where left out. */
  readonly writeRefusal?: IdentifierWriteRefusal;
}

/** The options a format reads by, each in force, given or by default; its refusals are not here. */
export interface ResolvedIdentifierFormatOptions {
  readonly profile: IdentifierProfile;
  readonly minLength: number;
  readonly maxLength: number;
}

/**
 * What a read of a format makes of a text it reads, the caller's own: handed the very string the
 * read was given, the range read, and the identifier, the range in the profile's form. It is called
 * once, after the whole range is judged, and only where the range is read. It may not answer `null`
 * or `undefined`, which no read answers.
 */
export type IdentifierValue<T> = (text: string, from: number, to: number, value: string) => T;

/**
 * What a read of a format throws in place of a value it refuses: an object of three functions, each
 * of which answers the error to throw. Each is handed the very string the read was given, the range
 * read and the format that refused it; each index is into the whole string, not into the range. It
 * is called only where a read that throws refuses: a quiet read and a check call none of it. A caller
 * that words one kind spreads {@link IDENTIFIER_READ_REFUSAL} for the rest.
 */
export interface IdentifierReadRefusal {
  /**
   * The range is no identifier of the format's profile.
   *
   * @param rule the rule broken: `EMPTY`, `NOT_START_CHARACTER`, `JOINER_OUT_OF_CONTEXT`,
   *   `MEDIAL_AFTER_MEDIAL`, `NOT_IDENTIFIER_CHARACTER` or `MEDIAL_AT_END`
   * @param index where the character refused starts in `text`, a string index. Where the form
   *   changed the range, the start of the character written whose form holds the one refused, and
   *   of a run the form composes or reorders as one, the run's first; an empty value has none, and
   *   is refused at `from`
   * @param value what the profile's form made of the range, where that is not the text the range
   *   holds; otherwise `undefined`, and so wherever the range holds a lone surrogate, which is
   *   refused before any form
   * @param valueIndex the string index of the character refused in `value`: 0 for an `EMPTY` of a
   *   range the form emptied, and `undefined` where `value` is
   */
  syntax(
    text: string,
    from: number,
    to: number,
    format: IdentifierFormat,
    rule: ViolationRule,
    index: number,
    value: string | undefined,
    valueIndex: number | undefined,
  ): Error;
  /**
   * The value, the range in the profile's form, has a length the format declines. Nothing else of
   * the value was judged.
   *
   * @param count the value's length, in code points
   * @param bound the format's `minLength` or `maxLength`, the one `constraint` names
   */
  length(
    text: string,
    from: number,
    to: number,
    format: IdentifierFormat,
    constraint: IdentifierConstraint,
    count: number,
    bound: number,
  ): Error;
  /**
   * The range passes a limit no option moves. It was put in no form and judged by no profile.
   *
   * @param bound 8,192 code points for `INPUT_LENGTH`, 30 marks for `MARKS_IN_A_ROW`
   * @param index for `INPUT_LENGTH` where the 8,193rd code point of the range starts, for
   *   `MARKS_IN_A_ROW` where the run's first mark starts: into `text`
   */
  limit(
    text: string,
    from: number,
    to: number,
    format: IdentifierFormat,
    limit: IdentifierLimit,
    bound: number,
    index: number,
  ): Error;
}

/**
 * What a write of a format throws in place of a text it refuses: as {@link IdentifierReadRefusal},
 * for the same reasons at the same indexes. `syntax` and `limit` are handed the caller's own
 * string, each index into it from its start; `length` is handed no text. It is called only where a
 * write refuses; a check calls none of it.
 */
export interface IdentifierWriteRefusal {
  syntax(
    text: string,
    format: IdentifierFormat,
    rule: ViolationRule,
    index: number,
    value: string | undefined,
    valueIndex: number | undefined,
  ): Error;
  length(
    format: IdentifierFormat,
    constraint: IdentifierConstraint,
    count: number,
    bound: number,
  ): Error;
  limit(
    text: string,
    format: IdentifierFormat,
    limit: IdentifierLimit,
    bound: number,
    index: number,
  ): Error;
}

/**
 * Reads a text as an identifier of one profile, and writes one. A text is judged in this order, and
 * is refused for the first that refuses it:
 *
 * 1. its length against the input ceiling of 8,192 code points, a limit, before anything else is
 *    asked of it;
 * 2. a lone surrogate, at the first;
 * 3. more than 30 marks in a row as it is written, a limit, at the run's first mark;
 * 4. it is put in the profile's form, which refuses nothing;
 * 5. the length of that value against `minLength`, then against `maxLength`;
 * 6. the value, as `identifierViolation` judges a text.
 *
 * The input ceiling guards the form, whose cost grows with the text, so it is of the text as it is
 * given. The marks in a row guard the form's reordering of a run, whose cost grows with the square
 * of the run, and are judged under every form, `NONE` and `ASCII_CASEFOLD` among them, so that a
 * text is refused alike whatever the profile. A mark is a character of `General_Category` `Mn`,
 * `Mc` or `Me`, or U+FF9E or U+FF9F, which NFKC makes marks; a `Default_Ignorable_Code_Point` that
 * is no mark neither counts nor ends a run, since `NFKC_CASEFOLD` removes it; anything else ends
 * one. A text with a lone surrogate is not well formed, and is refused whatever the profile and
 * its form would make of it: where `NFKC_CASEFOLD` removes a character from between two halves,
 * they would become a pair that the text does not hold. It is refused in the text as it is given,
 * as `NOT_START_CHARACTER` where it comes first and `NOT_IDENTIFIER_CHARACTER` after that, and has
 * no value whose length could be judged. A well-formed text's value is in the form, so nothing is
 * refused as `NOT_NORMALIZED`.
 *
 * A length is in code points, which every port of this library counts alike: a character beyond
 * U+FFFF counts one, and so does a lone surrogate. `minLength` and `maxLength` count the value,
 * which may be longer or shorter than its text: `e` and U+0301 are one code point in `NFC`, and a
 * soft hyphen none in `NFKC_CASEFOLD`. An index is a string index, what `codePointAt` takes.
 *
 * Every read takes a whole string or a range of one, `from` to `to`, and judges the range as it
 * would the string it holds; each index it gives is into the whole string. A range that is not one
 * throws `RangeError`, from a quiet read too. The reads agree on every text. A format is frozen and
 * keeps nothing of what it read, and its members may be called apart from it.
 */
export interface IdentifierFormat {
  /** What the format was made with, each option left out as its default. */
  readonly options: ResolvedIdentifierFormatOptions;
  /**
   * The identifier the range is, in the profile's form: the text itself where it is in the form
   * already. Compare and keep it, and never the text.
   *
   * @throws what the read refusal answers, where the range is no identifier, the format declines the
   *   length of its value, or it passes a limit
   * @throws TypeError if `text` is not a string
   * @throws RangeError if `from` and `to` are no range of `text`
   */
  readonly read: (text: string, from?: number, to?: number) => string;
  /** The identifier the range is, or `undefined` where it is refused, as what is not a string is. */
  readonly tryRead: (text: string, from?: number, to?: number) => string | undefined;
  /** The text of the range as it is given, where `read` reads it. */
  readonly readString: (text: string, from?: number, to?: number) => string;
  /** The text of the range as it is given, or `undefined` where `read` refuses it. */
  readonly tryReadString: (text: string, from?: number, to?: number) => string | undefined;
  /**
   * What `value` makes of the range, where `read` reads it.
   *
   * @throws TypeError if `value` is not a function, or answers `null` or `undefined`
   */
  readonly readValue: <T>(text: string, value: IdentifierValue<T>, from?: number, to?: number) => T;
  /** What `value` makes of the range, or `undefined` where `read` refuses it. */
  readonly tryReadValue: <T>(
    text: string,
    value: IdentifierValue<T>,
    from?: number,
    to?: number,
  ) => T | undefined;
  /**
   * Whether the range reads. That one does is not that it is an identifier as it stands: a format
   * of a profile in `NFC` reads `e` and U+0301, which `identifierViolation` refuses.
   */
  readonly isValid: (text: string, from?: number, to?: number) => boolean;
  /**
   * `text` as it is given, where `readString` reads it, so that a read of what is written gives back
   * the same text, and the same identifier. An identifier is a text already, so this is the write
   * of the value and of the text both.
   *
   * @throws what the write refusal answers, where the read would refuse the text, for the same
   *   reason at the same index
   * @throws TypeError if `text` is not a string
   */
  readonly write: (text: string) => string;
  /** Whether `write` of the range would answer it: as {@link isValid} answers. */
  readonly isWritable: (text: string, from?: number, to?: number) => boolean;
}

/** The most code points of a text a format puts in a form, whatever its options. */
const INPUT_CEILING = 8192;

/** The most marks in a row a format reads, UAX #15's Stream-Safe Text Format's figure. */
const MARKS_BOUND = 30;

/**
 * A run of marks, the host's: one or more, each followed by the default ignorable code points that
 * are no mark, which neither count nor end it. Matched greedily and never backtracked, so a scan of
 * a text is linear in it, where asking for 31 marks at each mark would be quadratic in a run.
 */
const MARK_RUN = /(?:[\p{M}\uFF9E\uFF9F](?:(?!\p{M})\p{Default_Ignorable_Code_Point})*)+/gu;
const MARK = /[\p{M}\uFF9E\uFF9F]/gu;

/** The string index of the first mark of the first run of more than 30, or `undefined`. */
function longRun(text: string): number | undefined {
  if (text.length <= MARKS_BOUND) return undefined;
  MARK_RUN.lastIndex = 0;
  for (let run = MARK_RUN.exec(text); run !== null; run = MARK_RUN.exec(text)) {
    const marks = run[0];
    if (marks.length <= MARKS_BOUND) continue;
    MARK.lastIndex = 0;
    let count = 0;
    while (MARK.exec(marks) !== null) if (++count > MARKS_BOUND) return run.index;
  }
  return undefined;
}

const DEFAULT_MAX_LENGTH = 256;
const MAX_LENGTH_CEILING = 2048;

/** The message of a syntax refusal, by its rule and index alone, where no violation states one. */
function detail(rule: ViolationRule, index: number): string {
  if (rule === 'EMPTY') return 'an identifier may not be empty';
  return `the character at index ${String(index)} breaks the rule ${rule}`;
}

/**
 * The message the library's refusal gives a text refused for `rule` at `index`, which states the
 * rule, the index and the profile's own terms, and nothing of the text: the violation the profile
 * finds in what was judged, with its index into the text the caller gave.
 */
function syntaxMessage(
  profile: IdentifierProfile,
  text: string,
  from: number,
  to: number,
  rule: ViolationRule,
  index: number,
  value: string | undefined,
  valueIndex: number | undefined,
): string {
  const judged = value ?? text.slice(from, to);
  const violation =
    value === undefined
      ? (loneSurrogateViolation(judged) ?? shapeViolation(profile, judged))
      : shapeViolation(profile, judged);
  const at = value === undefined ? index - from : (valueIndex ?? 0);
  if (violation?.rule !== rule || (violation.index ?? 0) !== (rule === 'EMPTY' ? 0 : at)) {
    return detail(rule, index);
  }
  const stated = `the character at index ${String(violation.index ?? 0)}`;
  return violation.message.startsWith(stated)
    ? `the character at index ${String(index)}${violation.message.slice(stated.length)}`
    : violation.message;
}

function constraintMessage(constraint: IdentifierConstraint, bound: number): string {
  return constraint === 'MIN_LENGTH'
    ? `the value is shorter than the format's minLength, ${String(bound)} code points`
    : `the value is longer than the format's maxLength, ${String(bound)} code points`;
}

function limitMessage(limit: IdentifierLimit, bound: number, index: number): string {
  return limit === 'INPUT_LENGTH'
    ? `the text passes ${String(bound)} code points, the most a format reads, ` +
        `at index ${String(index)}`
    : `the text has more than ${String(bound)} marks in a row, the most a format reads, ` +
        `in a run from index ${String(index)}`;
}

/**
 * The refusal a format reads with where it is given none: an {@link IdentifierSyntaxError}, an
 * {@link IdentifierConstraintError} or an {@link IdentifierLimitError}, each holding nothing of the
 * text. Frozen; a caller spreads it to word one kind and keep the others.
 */
export const IDENTIFIER_READ_REFUSAL: IdentifierReadRefusal = Object.freeze({
  syntax: (
    text: string,
    from: number,
    to: number,
    format: IdentifierFormat,
    rule: ViolationRule,
    index: number,
    value: string | undefined,
    valueIndex: number | undefined,
  ) =>
    new IdentifierSyntaxError(
      syntaxMessage(format.options.profile, text, from, to, rule, index, value, valueIndex),
      { rule, index },
    ),
  length: (
    _text: string,
    _from: number,
    _to: number,
    _format: IdentifierFormat,
    constraint: IdentifierConstraint,
    count: number,
    bound: number,
  ) =>
    new IdentifierConstraintError(constraintMessage(constraint, bound), {
      constraint,
      count,
      bound,
    }),
  limit: (
    _text: string,
    _from: number,
    _to: number,
    _format: IdentifierFormat,
    limit: IdentifierLimit,
    bound: number,
    index: number,
  ) => new IdentifierLimitError(limitMessage(limit, bound, index), { limit, bound, index }),
});

/** The refusal a format writes with where it is given none: what a read's throws for the same text. */
export const IDENTIFIER_WRITE_REFUSAL: IdentifierWriteRefusal = Object.freeze({
  syntax: (
    text: string,
    format: IdentifierFormat,
    rule: ViolationRule,
    index: number,
    value: string | undefined,
    valueIndex: number | undefined,
  ) =>
    new IdentifierSyntaxError(
      syntaxMessage(format.options.profile, text, 0, text.length, rule, index, value, valueIndex),
      { rule, index },
    ),
  length: (
    _format: IdentifierFormat,
    constraint: IdentifierConstraint,
    count: number,
    bound: number,
  ) =>
    new IdentifierConstraintError(constraintMessage(constraint, bound), {
      constraint,
      count,
      bound,
    }),
  limit: (
    _text: string,
    _format: IdentifierFormat,
    limit: IdentifierLimit,
    bound: number,
    index: number,
  ) => new IdentifierLimitError(limitMessage(limit, bound, index), { limit, bound, index }),
});

/** What a read judged a range to be: its value, or why it is refused. */
type Judged =
  | { readonly value: string }
  | { readonly limit: IdentifierLimit; readonly bound: number; readonly index: number }
  | { readonly constraint: IdentifierConstraint; readonly count: number; readonly bound: number }
  | {
      readonly rule: ViolationRule;
      readonly index: number;
      readonly formed: string | undefined;
      readonly valueIndex: number | undefined;
    };

/** A refusal found by a quiet read, which looks no further for where it is. */
const REFUSED = Object.freeze({ refused: true as const });

/**
 * A format of one profile's identifiers, frozen.
 *
 * @throws TypeError if `options` is not an object, an option is not of its type, or a refusal lacks
 *   a function
 * @throws RangeError if a length is out of its range, `minLength` is above `maxLength`, or the
 *   profile is incoherent
 */
export function identifierFormat(options: IdentifierFormatOptions = {}): IdentifierFormat {
  const given: unknown = options;
  if (typeof given !== 'object' || given === null) {
    throw new TypeError('options must be an object');
  }
  const profile = settledProfile(options.profile);
  const minLength = lengthOption('minLength', options.minLength, 0, 0);
  const maxLength = lengthOption('maxLength', options.maxLength, DEFAULT_MAX_LENGTH, 1);
  if (minLength > maxLength) {
    throw new RangeError(
      `minLength ${String(minLength)} is above maxLength ${String(maxLength)}, in code points`,
    );
  }
  const readRefusal = settledRefusal(options.readRefusal, IDENTIFIER_READ_REFUSAL, 'readRefusal');
  const writeRefusal = settledRefusal(
    options.writeRefusal,
    IDENTIFIER_WRITE_REFUSAL,
    'writeRefusal',
  );
  // Whether the profile admits a lone surrogate, which only one that adds it does.
  const surrogateAdded = [profile.startAdd, profile.continueAdd, profile.medial].some((set) =>
    set.some((each) => each >= 0xd800 && each <= 0xdfff),
  );

  const brokenLength = (value: string): IdentifierConstraint | undefined =>
    isShorterThanCodePoints(value, minLength)
      ? 'MIN_LENGTH'
      : isLongerThanCodePoints(value, maxLength)
        ? 'MAX_LENGTH'
        : undefined;

  const loneSurrogate = (given: string, from: number): Judged | undefined => {
    const lone = loneSurrogateViolation(given);
    if (lone === undefined) return undefined;
    const index = (lone.index ?? 0) + from;
    return { rule: lone.rule, index, formed: undefined, valueIndex: undefined };
  };

  /**
   * The one judgement behind every read and write: of `given`, the range `from` to `to` of a text,
   * with each index into the whole text. A quiet judgement answers {@link REFUSED} where it would
   * refuse, and looks no further.
   */
  const judge = (given: string, from: number, quiet: boolean): Judged | typeof REFUSED => {
    if (isLongerThanCodePoints(given, INPUT_CEILING)) {
      if (quiet) return REFUSED;
      return {
        limit: 'INPUT_LENGTH',
        bound: INPUT_CEILING,
        index: utf16Index(given, INPUT_CEILING) + from,
      };
    }
    // A lone surrogate anywhere in the text is refused before the run, so the whole text is looked
    // over for one here, where a text with no long run is not.
    const run = longRun(given);
    if (run !== undefined) {
      if (quiet) return REFUSED;
      return (
        loneSurrogate(given, from) ?? {
          limit: 'MARKS_IN_A_ROW',
          bound: MARKS_BOUND,
          index: run + from,
        }
      );
    }
    const value = normalize(profile.normalization, given);
    // A lone surrogate is refused before the value's length and the profile, and is looked for
    // only where it could change the answer: where either refuses, where the form changed the
    // text, or where the profile adds a surrogate.
    const broken = brokenLength(value);
    if (broken !== undefined) {
      if (quiet) return REFUSED;
      return (
        loneSurrogate(given, from) ?? {
          constraint: broken,
          count: codePointLength(value),
          bound: broken === 'MIN_LENGTH' ? minLength : maxLength,
        }
      );
    }
    const violation = shapeViolation(profile, value);
    if (value === given && violation === undefined && !surrogateAdded) return { value };
    const lone = loneSurrogateViolation(given);
    if (lone !== undefined) {
      if (quiet) return REFUSED;
      return {
        rule: lone.rule,
        index: (lone.index ?? 0) + from,
        formed: undefined,
        valueIndex: undefined,
      };
    }
    if (violation === undefined) return { value };
    if (quiet) return REFUSED;
    return refusalOf(given, from, value, violation);
  };

  const refusalOf = (given: string, from: number, value: string, violation: Violation): Judged => {
    const { rule } = violation;
    const valueIndex = violation.index ?? 0;
    if (value === given)
      return { rule, index: valueIndex + from, formed: undefined, valueIndex: undefined };
    if (rule === 'EMPTY') return { rule, index: from, formed: value, valueIndex: 0 };
    const index = writtenIndex(given, profile.normalization, value, valueIndex) + from;
    return { rule, index, formed: value, valueIndex };
  };

  /** The value of the range, or what the read refusal answers thrown. */
  const read = (text: unknown, from: number | undefined, to: number | undefined): string => {
    const whole = checkedText(text);
    const [start, end] = rangeOf(whole, from, to);
    const judged = judge(slice(whole, start, end), start, false) as Judged;
    if ('rule' in judged) {
      throw readRefusal.syntax(
        whole,
        start,
        end,
        format,
        judged.rule,
        judged.index,
        judged.formed,
        judged.valueIndex,
      );
    }
    if ('constraint' in judged) {
      throw readRefusal.length(
        whole,
        start,
        end,
        format,
        judged.constraint,
        judged.count,
        judged.bound,
      );
    }
    if ('limit' in judged) {
      throw readRefusal.limit(whole, start, end, format, judged.limit, judged.bound, judged.index);
    }
    return judged.value;
  };

  /** The value of the range, or `undefined` where it is refused or no text. */
  const quiet = (text: unknown, from: number | undefined, to: number | undefined) => {
    if (typeof text !== 'string') {
      rangeOfAny(from, to);
      return undefined;
    }
    const [start, end] = rangeOf(text, from, to);
    const judged = judge(slice(text, start, end), start, true);
    return 'value' in judged ? { text, start, end, value: judged.value } : undefined;
  };

  const format: IdentifierFormat = Object.freeze<IdentifierFormat>({
    options: Object.freeze({ profile, minLength, maxLength }),
    read: (text, from, to) => read(text, from, to),
    tryRead: (text, from, to) => quiet(text, from, to)?.value,
    readString: (text, from, to) => {
      read(text, from, to);
      const [start, end] = rangeOf(text, from, to);
      return slice(text, start, end);
    },
    tryReadString: (text, from, to) => {
      const answer = quiet(text, from, to);
      return answer === undefined ? undefined : slice(answer.text, answer.start, answer.end);
    },
    readValue: <T>(text: string, value: IdentifierValue<T>, from?: number, to?: number): T => {
      checkedValue(value);
      const made = read(text, from, to);
      const [start, end] = rangeOf(text, from, to);
      return answered(value(text, start, end, made));
    },
    tryReadValue: <T>(
      text: string,
      value: IdentifierValue<T>,
      from?: number,
      to?: number,
    ): T | undefined => {
      checkedValue(value);
      const answer = quiet(text, from, to);
      return answer === undefined
        ? undefined
        : answered(value(answer.text, answer.start, answer.end, answer.value));
    },
    isValid: (text, from, to) => quiet(text, from, to) !== undefined,
    write: (text) => {
      const given = checkedText(text);
      const judged = judge(given, 0, false) as Judged;
      if ('rule' in judged) {
        throw writeRefusal.syntax(
          given,
          format,
          judged.rule,
          judged.index,
          judged.formed,
          judged.valueIndex,
        );
      }
      if ('constraint' in judged) {
        throw writeRefusal.length(format, judged.constraint, judged.count, judged.bound);
      }
      if ('limit' in judged) {
        throw writeRefusal.limit(given, format, judged.limit, judged.bound, judged.index);
      }
      return given;
    },
    isWritable: (text, from, to) => quiet(text, from, to) !== undefined,
  });
  return format;
}

/**
 * The format of no option: UAX #31's default identifier in NFC, of a value of any length to 256
 * code points, with the library's refusals.
 */
export const STANDARD_IDENTIFIER_FORMAT: IdentifierFormat = identifierFormat();

function settledProfile(profile: unknown): IdentifierProfile {
  if (profile === undefined) return identifierProfile();
  if (typeof profile !== 'object' || profile === null) {
    throw new TypeError('profile must be an identifier profile');
  }
  const settled = checkedProfile(profile as Record<string, unknown>);
  const problems = profileIncoherence(settled);
  if (problems.length > 0) {
    throw new RangeError(
      `an incoherent identifier profile: ${problems.map((each) => each.message).join('; ')}`,
    );
  }
  return settled;
}

const PROFILE_BASES: readonly unknown[] = ['XID', 'ID', 'ASCII', 'NONE'];
const PROFILE_SETS = ['startAdd', 'continueAdd', 'medial', 'exclude'] as const;

/**
 * A profile given to the factory, each member read once and checked where the format is made, so
 * that no read meets a bad one: a base or a form none this library has is a `RangeError`, and a
 * set that is no array of code points a `TypeError`, or a `RangeError` where one is out of
 * Unicode's range. The format keeps no object of the caller's: what was read is copied into a
 * fresh frozen profile, each set a fresh frozen array, sorted and distinct, so that nothing the
 * caller does after changes the format. A frozen object, a frozen array or a proxy is no proof
 * that what it answers is data.
 */
function checkedProfile(given: Record<string, unknown>): IdentifierProfile {
  const startBase = given.startBase;
  const continueBase = given.continueBase;
  for (const [name, base] of [
    ['startBase', startBase],
    ['continueBase', continueBase],
  ] as const) {
    if (!PROFILE_BASES.includes(base)) {
      throw new RangeError(`profile.${name} is no identifier base: [${PROFILE_BASES.join(', ')}]`);
    }
  }
  const normalization = given.normalization;
  if (typeof normalization !== 'string') {
    throw new RangeError('profile.normalization is no normalization form');
  }
  knownForm(normalization as Normalization);
  const sets: Record<(typeof PROFILE_SETS)[number], readonly number[]> = {
    startAdd: [],
    continueAdd: [],
    medial: [],
    exclude: [],
  };
  for (const name of PROFILE_SETS) {
    const set = given[name];
    if (!Array.isArray(set)) {
      throw new TypeError(`profile.${name} must be an array of code points`);
    }
    const members = set as readonly unknown[];
    const length = members.length;
    const read: number[] = [];
    for (let i = 0; i < length; i++) {
      const codePoint = members[i];
      if (typeof codePoint !== 'number' || !Number.isInteger(codePoint)) {
        throw new TypeError(`profile.${name} must be an array of code points`);
      }
      if (codePoint < 0 || codePoint > 0x10ffff) {
        throw new RangeError(`profile.${name} holds a number that is no code point`);
      }
      read.push(codePoint);
    }
    sets[name] = Object.freeze([...new Set(read)].sort((a, b) => a - b));
  }
  return Object.freeze({
    startBase: startBase as IdentifierBase,
    continueBase: continueBase as IdentifierBase,
    startAdd: sets.startAdd,
    continueAdd: sets.continueAdd,
    medial: sets.medial,
    exclude: sets.exclude,
    normalization: normalization as Normalization,
  });
}

/**
 * A refusal as the format keeps it: each method read once from the caller's object, where the
 * format is made, checked to be a function, and held in a frozen record that calls it with the
 * caller's object as `this`. A getter of a method, or a method changed after, changes nothing.
 */
function settledRefusal<R extends object>(given: R | undefined, library: R, name: string): R {
  // Only `undefined` is an absent refusal: `null` is no object, and is refused below.
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const refusal: unknown = given === undefined ? library : given;
  if (typeof refusal !== 'object' || refusal === null) {
    throw new TypeError(`${name} must be an object`);
  }
  const record: Record<string, (...args: readonly unknown[]) => unknown> = {};
  for (const method of ['syntax', 'length', 'limit']) {
    const fn: unknown = Reflect.get(refusal, method);
    if (typeof fn !== 'function') {
      throw new TypeError(`${name}.${method} must be a function`);
    }
    record[method] = (...args: readonly unknown[]): unknown =>
      Reflect.apply(fn as (...args: readonly unknown[]) => unknown, refusal, args);
  }
  return Object.freeze(record) as R;
}

function checkedText(text: unknown): string {
  if (typeof text !== 'string') throw new TypeError('text must be a string');
  return text;
}

/** A range given with what is no text, checked as a range of a text of any length. */
function rangeOfAny(from: number | undefined, to: number | undefined): void {
  // Only `undefined` is an absent bound: `null` is no integer, and is refused below.
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const start = from === undefined ? 0 : from;
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const end = to === undefined ? start : to;
  if (!(Number.isInteger(start) && Number.isInteger(end) && 0 <= start && start <= end)) {
    throw new RangeError('from and to must be integers with 0 <= from <= to');
  }
}

/** The range `from` to `to` of `text`, the whole of it where they are not given. */
function rangeOf(
  text: string,
  from: number | undefined,
  to: number | undefined,
): readonly [number, number] {
  // Only `undefined` is an absent bound: `null` is no integer, and is refused below.
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const start = from === undefined ? 0 : from;
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
  const end = to === undefined ? text.length : to;
  if (!(Number.isInteger(start) && Number.isInteger(end) && 0 <= start && start <= end)) {
    throw new RangeError('from and to must be integers with 0 <= from <= to');
  }
  if (end > text.length) {
    throw new RangeError('to must be at most the length of the text');
  }
  // Adding 0 makes an index written -0 the zero every other is.
  return [start + 0, end + 0];
}

function slice(text: string, from: number, to: number): string {
  return from === 0 && to === text.length ? text : text.slice(from, to);
}

function checkedValue(value: unknown): void {
  if (typeof value !== 'function') throw new TypeError('value must be a function');
}

function answered<T>(value: T): T {
  if (value === null || value === undefined) {
    throw new TypeError('the value function answered no value');
  }
  return value;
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
