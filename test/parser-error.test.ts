import { describe, expect, it } from 'vitest';
import {
  IdentifierConstraintError,
  identifierParser,
  identifierProfile,
  IdentifierSyntaxError,
  isIdentifierParserError,
  type IdentifierParserError,
} from '../src/index.js';

/**
 * `IdentifierParserError` is every kind of refusal a parser's `parse` throws, and
 * `isIdentifierParserError` tells it from anything else thrown. A constraint's `bound` is the
 * length the text was held to.
 */

const parser = identifierParser({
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
  // A minor version may add a kind, so a caller keeps this arm.
  return 'another kind';
}

describe('isIdentifierParserError', () => {
  it('is true of what parse throws, of each kind', () => {
    const kinds = ['2nd', 'a', 'abcdef'].map((text) => {
      const e = thrownBy(() => parser.parse(text));
      return isIdentifierParserError(e) ? kindOf(e) : 'no IdentifierParserError';
    });
    expect(kinds).toEqual([
      'syntax NOT_START_CHARACTER',
      'constraint MIN_LENGTH',
      'constraint MAX_LENGTH',
    ]);
  });

  it('is true of each kind made directly, and each keeps its host class', () => {
    const syntax = new IdentifierSyntaxError('m', { rule: 'EMPTY', index: 0 });
    const constraint = new IdentifierConstraintError('m', { constraint: 'MAX_LENGTH', bound: 1 });
    expect([isIdentifierParserError(syntax), isIdentifierParserError(constraint)]).toEqual([
      true,
      true,
    ]);
    expect(syntax).toBeInstanceOf(SyntaxError);
    expect(constraint).toBeInstanceOf(RangeError);
  });

  it('is false of every other error and of what is no error', () => {
    const others: readonly unknown[] = [
      new Error('x'),
      new SyntaxError('x'),
      new RangeError('x'),
      new TypeError('x'),
      thrownBy(() => identifierParser({ profile: identifierProfile(), maxLength: 0 })),
      thrownBy(() => parser.parse(1 as unknown as string)),
      Object.assign(new RangeError('x'), { name: 'IdentifierConstraintError' }),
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
      const e = thrownBy(() => parser.parse(text));
      const refusal = parser.refusal(text);
      return [
        e instanceof IdentifierConstraintError ? [e.constraint, e.bound] : e,
        refusal,
        parser.tryParse(text),
        parser.isValid(text),
      ];
    });
    expect(answers).toEqual([
      [['MIN_LENGTH', 2], { constraint: 'MIN_LENGTH', bound: 2 }, undefined, false],
      [['MAX_LENGTH', 5], { constraint: 'MAX_LENGTH', bound: 5 }, undefined, false],
    ]);
  });

  it('is of the default where maxLength is left out', () => {
    const by = identifierParser({ profile: identifierProfile() });
    expect(by.refusal('a'.repeat(257))).toEqual({ constraint: 'MAX_LENGTH', bound: 256 });
    expect(thrownBy(() => by.parse('a'.repeat(257)))).toMatchObject({ bound: 256 });
  });

  it('is absent, and no member, where a refusal has none', () => {
    const error = new IdentifierConstraintError('m', { constraint: 'MAX_LENGTH' });
    expect('bound' in error).toBe(false);
    expect(Object.keys(error).sort()).toEqual(['constraint', 'name']);
    expect('bound' in (thrownBy(() => parser.parse('2nd')) as object)).toBe(false);
  });
});
