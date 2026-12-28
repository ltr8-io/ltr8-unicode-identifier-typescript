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
        // A format of identifiers.
        'IDENTIFIER_READ_REFUSAL',
        'IDENTIFIER_WRITE_REFUSAL',
        'IdentifierConstraintError',
        'IdentifierLimitError',
        'IdentifierSyntaxError',
        'STANDARD_IDENTIFIER_FORMAT',
        'identifierFormat',
        'isIdentifierParserError',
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

  it('gives a format its eleven members, and its options three', () => {
    const format = library.identifierFormat({ profile: library.identifierProfile() });
    expect(Object.keys(format).sort()).toEqual(
      [
        'isValid',
        'isWritable',
        'options',
        'read',
        'readString',
        'readValue',
        'tryRead',
        'tryReadString',
        'tryReadValue',
        'write',
      ].sort(),
    );
    expect(Object.keys(format.options).sort()).toEqual(['maxLength', 'minLength', 'profile']);
    expect(Object.keys(library.IDENTIFIER_READ_REFUSAL).sort()).toEqual([
      'length',
      'limit',
      'syntax',
    ]);
    expect(Object.keys(library.IDENTIFIER_WRITE_REFUSAL).sort()).toEqual([
      'length',
      'limit',
      'syntax',
    ]);
  });

  it('hands out nothing a caller can change', () => {
    // An answer kept is the one array or record every caller is handed.
    const unicode = library.unicodeRuntime();
    const profile = library.identifierProfile({ startAdd: '_$', medial: '-' });
    const format = library.identifierFormat({ profile });
    const comma = unicode.scriptExtensions(0x3001);
    const shared: readonly unknown[] = [
      library.UNICODE_VERSIONS,
      library.RESTRICTION_LEVELS,
      library.hostUnicodeVersion(),
      unicode,
      unicode.confusableScope(),
      comma,
      unicode.scriptExtensions(0x61),
      unicode.scriptExtensions(0x30),
      unicode.scriptExtensions(0x10ffff),
      unicode.scriptExtensions(-1),
      profile,
      profile.startAdd,
      profile.continueAdd,
      profile.medial,
      profile.exclude,
      library.identifierProfile().startAdd,
      format,
      format.options,
      library.STANDARD_IDENTIFIER_FORMAT,
      library.STANDARD_IDENTIFIER_FORMAT.options,
      library.IDENTIFIER_READ_REFUSAL,
      library.IDENTIFIER_WRITE_REFUSAL,
    ];
    shared.forEach((each, index) => {
      expect(Object.isFrozen(each), String(index)).toBe(true);
    });

    // U+3001 IDEOGRAPHIC COMMA is used with Hiragana among others, so it shares a script with it.
    expect(comma.length).toBeGreaterThan(1);
    expect(() => (comma as string[]).reverse()).toThrow(TypeError);
    expect(() => (library.RESTRICTION_LEVELS as string[]).reverse()).toThrow(TypeError);
    expect(unicode.restrictionLevel('\u3042\u3001')).toBe('SINGLE_SCRIPT');
    expect(unicode.admits('MODERATELY_RESTRICTIVE', 'abc\u6771')).toBe(true);
  });

  it('throws a RangeError for a wrong argument', () => {
    expect(() => library.unicodeVersionOf('14.0')).toThrow(RangeError);
    expect(() => library.identifierProfile({ start: 'NONE' })).toThrow(RangeError);
    expect(() => library.joinerPermitted('ab', 5)).toThrow(RangeError);
    expect(() =>
      library.identifierFormat({ profile: library.identifierProfile(), maxLength: 0 }),
    ).toThrow(RangeError);
  });
});
