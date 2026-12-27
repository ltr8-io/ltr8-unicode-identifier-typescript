import { describe, expect, it } from 'vitest';
import {
  IdentifierConstraintError,
  IdentifierLimitError,
  identifierFormat,
  identifierProfile,
  IdentifierSyntaxError,
  isIdentifierParserError,
  type IdentifierParserError,
} from '../src/index.js';
import { refusalOf } from './refusal-of.js';

/**
 * `IdentifierParserError` is every kind of refusal a parser's `parse` throws, and
 * `isIdentifierParserError` tells it from anything else thrown. A constraint's `bound` is the
 * length the value was held to, and a limit's the figure the text passed.
 */

const parser = identifierFormat({
  profile: identifierProfile({ medial: '-', normalization: 'NFC' }),
  minLength: 2,
  maxLength: 5,
});

/** What `read` threw, or a failure where it threw nothing. */
function thrownBy(read: () => unknown): unknown {
  try {
    read();
  } catch (e) {
    return e;
  }
  throw new Error('the read threw nothing');
}

/** The kind of a refusal, by a switch over the union that names each kind. */
function kindOf(e: IdentifierParserError): string {
  if (e instanceof IdentifierSyntaxError) return `syntax ${e.rule}`;
  if (e instanceof IdentifierConstraintError) return `constraint ${e.constraint}`;
  if (e instanceof IdentifierLimitError) return `limit ${e.limit}`;
  // A minor version may add a kind, so a caller keeps this arm.
  return 'another kind';
}

describe('isIdentifierParserError', () => {
  it('is true of what parse throws, of each kind', () => {
    const kinds = ['2nd', 'a', 'abcdef', 'a'.repeat(8193), `a${'\u0301'.repeat(31)}`].map(
      (text) => {
        const e = thrownBy(() => parser.read(text));
        return isIdentifierParserError(e) ? kindOf(e) : 'no IdentifierParserError';
      },
    );
    expect(kinds).toEqual([
      'syntax NOT_START_CHARACTER',
      'constraint MIN_LENGTH',
      'constraint MAX_LENGTH',
      'limit INPUT_LENGTH',
      'limit MARKS_IN_A_ROW',
    ]);
  });

  it('is true of each kind made directly, and each keeps its host class', () => {
    const syntax = new IdentifierSyntaxError('m', { rule: 'EMPTY', index: 0 });
    const constraint = new IdentifierConstraintError('m', { constraint: 'MAX_LENGTH', bound: 1 });
    const limit = new IdentifierLimitError('m', {
      limit: 'INPUT_LENGTH',
      bound: 8192,
      index: 8192,
    });
    expect([syntax, constraint, limit].map((e) => isIdentifierParserError(e))).toEqual([
      true,
      true,
      true,
    ]);
    expect(syntax).toBeInstanceOf(SyntaxError);
    expect(constraint).toBeInstanceOf(RangeError);
    expect(limit).toBeInstanceOf(RangeError);
  });

  it('is false of every other error and of what is no error', () => {
    const others: readonly unknown[] = [
      new Error('x'),
      new SyntaxError('x'),
      new RangeError('x'),
      new TypeError('x'),
      thrownBy(() => identifierFormat({ profile: identifierProfile(), maxLength: 0 })),
      thrownBy(() => parser.read(1 as unknown as string)),
      Object.assign(new RangeError('x'), { name: 'IdentifierConstraintError' }),
      Object.assign(new RangeError('x'), { name: 'IdentifierLimitError', limit: 'INPUT_LENGTH' }),
      { name: 'IdentifierSyntaxError', rule: 'EMPTY', index: 0 },
      undefined,
      null,
      0,
      'IdentifierSyntaxError',
      IdentifierSyntaxError,
    ];
    expect(others.filter((e) => isIdentifierParserError(e))).toEqual([]);
  });
});

describe('the bound of a refusal', () => {
  it('is the length a text was held to, thrown and answered as data', () => {
    const answers = ['a', 'abcdef'].map((text) => {
      const e = thrownBy(() => parser.read(text));
      const refusal = refusalOf(parser, text);
      return [
        e instanceof IdentifierConstraintError ? [e.constraint, e.bound] : e,
        refusal,
        parser.tryRead(text),
        parser.isValid(text),
      ];
    });
    expect(answers).toEqual([
      [['MIN_LENGTH', 2], { constraint: 'MIN_LENGTH', bound: 2 }, undefined, false],
      [['MAX_LENGTH', 5], { constraint: 'MAX_LENGTH', bound: 5 }, undefined, false],
    ]);
  });

  it('is of the default where maxLength is left out', () => {
    const by = identifierFormat({ profile: identifierProfile() });
    expect(refusalOf(by, 'a'.repeat(257))).toEqual({ constraint: 'MAX_LENGTH', bound: 256 });
    expect(thrownBy(() => by.read('a'.repeat(257)))).toMatchObject({ bound: 256 });
  });

  it('is the input ceiling of a limit, thrown and answered as data', () => {
    const text = 'a'.repeat(8193);
    const e = thrownBy(() => parser.read(text));
    expect(e instanceof IdentifierLimitError ? [e.limit, e.bound, e.index] : e).toEqual([
      'INPUT_LENGTH',
      8192,
      8192,
    ]);
    expect(refusalOf(parser, text)).toEqual({ limit: 'INPUT_LENGTH', bound: 8192, index: 8192 });
    expect([parser.tryRead(text), parser.isValid(text)]).toEqual([undefined, false]);
  });

  it('is the most marks in a row of a limit, thrown and answered as data', () => {
    const text = `ab${'\u0301'.repeat(31)}`;
    const e = thrownBy(() => parser.read(text));
    expect(e instanceof IdentifierLimitError ? [e.limit, e.bound, e.index] : e).toEqual([
      'MARKS_IN_A_ROW',
      30,
      2,
    ]);
    expect(refusalOf(parser, text)).toEqual({ limit: 'MARKS_IN_A_ROW', bound: 30, index: 2 });
    expect([parser.tryRead(text), parser.isValid(text)]).toEqual([undefined, false]);
  });

  it('is absent, and no member, where a refusal has none', () => {
    const error = new IdentifierConstraintError('m', { constraint: 'MAX_LENGTH' });
    expect('bound' in error).toBe(false);
    expect(Object.keys(error).sort()).toEqual(['constraint', 'name']);
    expect('bound' in (thrownBy(() => parser.read('2nd')) as object)).toBe(false);
  });
});
