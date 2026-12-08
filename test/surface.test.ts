import { describe, expect, it } from 'vitest';
import * as library from '../src/index.js';

/**
 * What the library publishes. The tables, their encoding, the host's property escapes and the
 * resolution of scripts are its own, so that none of them is a promise to a caller.
 */
describe('the surface of the library', () => {
  it('is these functions and constants', () => {
    expect(Object.keys(library).sort()).toEqual(
      [
        // The Unicode versions carried, and the host's.
        'UNICODE_VERSIONS',
        'unicodeLatest',
        'unicodeOf',
        'unicodeRuntime',
        'unicodeVersionOf',
        'describeHostUnicode',
        'detectUnicodeVersion',
        'hostJudgement',
        'hostUnicodeVersion',
        // Identifier profiles.
        'identifierEnd',
        'identifierProfile',
        'identifierProfileOf',
        'identifierViolation',
        'profileAdds',
        'profileAdmits',
        'profileContinue',
        'profileIncoherence',
        'profileMedial',
        'profileStart',
        // Restriction levels.
        'RESTRICTION_LEVELS',
        'restrictsCharacters',
        'restrictsScripts',
        // Normalization forms.
        'asciiCasefold',
        'isNfc',
        'isNormalized',
        'nfc',
        'nfd',
        'nfkc',
        'nfkcCasefold',
        'nfkd',
        'normalize',
        // Character properties.
        'ZWJ',
        'ZWNJ',
        'isDefaultIgnorable',
        'isIdContinue',
        'isIdStart',
        'isPatternWhitespace',
        'isVirama',
        'isWhitespace',
        'isXidContinue',
        'isXidStart',
        'joinerPermitted',
        'joiningType',
        'scriptNamed',
        'scriptOf',
      ].sort(),
    );
  });

  it('gives a Unicode of one version these members', () => {
    expect(Object.keys(library.unicodeLatest()).sort()).toEqual([
      'admits',
      'confusable',
      'confusableScope',
      'firstCollision',
      'isIdentifierAllowed',
      'restrictedCharacter',
      'restrictionLevel',
      'scriptExtensions',
      'scripts',
      'skeleton',
      'version',
    ]);
  });

  it('gives a scope of names its three members', () => {
    expect(Object.keys(library.unicodeLatest().confusableScope()).sort()).toEqual([
      'add',
      'lookAlike',
      'size',
    ]);
  });

  it('throws nothing of its own: a wrong argument is a RangeError', () => {
    expect(() => library.unicodeVersionOf('14.0')).toThrow(RangeError);
    expect(() => library.identifierProfile({ start: 'NONE' })).toThrow(RangeError);
    expect(() => library.joinerPermitted('ab', 5)).toThrow(RangeError);
  });
});
