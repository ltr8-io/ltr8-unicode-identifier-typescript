import { describe, expect, it } from 'vitest';
import {
  isEnclosingMark,
  isFormatControl,
  isLetter,
  isNonSpacingMark,
} from '../src/general-category.js';
import { hostAssigns } from '../src/host.js';
import { joinerPermitted, joiningType } from '../src/joining-controls.js';
import {
  JOINING_TABLES_UNICODE_VERSION,
  isExplicitlyNotTransparent,
  isExplicitlyTransparent,
  isJoinCausing,
  isLeftJoining,
  isNonzeroCombiningClass,
  isRightJoining,
  isVirama,
  isVowelDependent,
} from '../src/joining-tables.js';
import { UNICODE_VERSIONS } from '../src/version.js';

// The properties of UTS #39 §3.1.1.1's contexts for the joining controls: three no host answers,
// carried at the newest Unicode version, and General_Category, which the host answers.

describe('the joining tables', () => {
  it('are of the newest Unicode version carried', () => {
    expect(JOINING_TABLES_UNICODE_VERSION).toBe(UNICODE_VERSIONS[UNICODE_VERSIONS.length - 1]);
  });

  it('give Joining_Type for Arabic letters', () => {
    expect(isLeftJoining(0x0628)).toBe(true); // BEH, dual joining
    expect(isRightJoining(0x0628)).toBe(true);
    expect(isLeftJoining(0x0627)).toBe(false); // ALEF, right joining
    expect(isRightJoining(0x0627)).toBe(true);
    expect(isLeftJoining(0x61)).toBe(false);
    expect(isRightJoining(0x61)).toBe(false);
  });

  it('carry Transparent as the exceptions to the General_Category default', () => {
    // U+180E MONGOLIAN VOWEL SEPARATOR is Cf and not Transparent.
    expect(isFormatControl(0x180e)).toBe(true);
    expect(isExplicitlyNotTransparent(0x180e)).toBe(true);
    // U+0301 is Mn, Transparent by the default, and needs no entry.
    expect(isNonSpacingMark(0x0301)).toBe(true);
    expect(isExplicitlyTransparent(0x0301)).toBe(false);
    expect(isExplicitlyNotTransparent(0x0301)).toBe(false);
  });

  it('give the combining classes and the dependent vowels of the conjunct contexts', () => {
    expect(isVirama(0x094d)).toBe(true); // DEVANAGARI SIGN VIRAMA
    expect(isVirama(0x0301)).toBe(false);
    expect(isNonzeroCombiningClass(0x094d)).toBe(true);
    expect(isNonzeroCombiningClass(0x0301)).toBe(true);
    expect(isNonzeroCombiningClass(0x61)).toBe(false);
    expect(isVowelDependent(0x093e)).toBe(true); // DEVANAGARI VOWEL SIGN AA
    expect(isVowelDependent(0x0915)).toBe(false); // DEVANAGARI LETTER KA
  });

  it('hold nothing outside the code points', () => {
    for (const holds of [isLeftJoining, isRightJoining, isVirama, isVowelDependent]) {
      expect(holds(-1)).toBe(false);
      expect(holds(0x110000)).toBe(false);
    }
  });

  it('hold nothing at a code point the host does not assign', () => {
    // The tables are of the newest version carried, so on a host of an earlier one they list
    // characters it lacks.
    const tables = [
      isLeftJoining,
      isRightJoining,
      isJoinCausing,
      isExplicitlyTransparent,
      isExplicitlyNotTransparent,
      isVirama,
      isNonzeroCombiningClass,
      isVowelDependent,
    ];
    const wrong: string[] = [];
    for (let codePoint = 0; codePoint <= 0x10ffff && wrong.length < 10; codePoint++) {
      if (hostAssigns(codePoint)) continue;
      if (tables.some((holds) => holds(codePoint)) || joiningType(codePoint) !== 'NON_JOINING') {
        wrong.push(codePoint.toString(16));
      }
    }
    expect(wrong).toEqual([]);
  });

  it('permit a joiner between two letters only where the host assigns them', () => {
    // U+088F ARABIC LETTER NOON WITH RING ABOVE is Dual_Joining, and new in Unicode 17.0.
    const text = String.fromCodePoint(0x088f, 0x200c, 0x088f);
    expect(joiningType(0x088f)).toBe(hostAssigns(0x088f) ? 'DUAL_JOINING' : 'NON_JOINING');
    expect(joinerPermitted(text, 1)).toBe(hostAssigns(0x088f));
  });
});

describe("General_Category, over the host's character data", () => {
  it('tells a letter, a mark and a format control', () => {
    expect(isLetter(0x61)).toBe(true);
    expect(isLetter(0x0915)).toBe(true);
    expect(isLetter(0x30)).toBe(false);
    expect(isNonSpacingMark(0x0301)).toBe(true);
    expect(isNonSpacingMark(0x61)).toBe(false);
    expect(isEnclosingMark(0x20dd)).toBe(true);
    expect(isFormatControl(0x200d)).toBe(true);
    expect(isFormatControl(0x61)).toBe(false);
  });

  it('holds nothing for a number that is no code point', () => {
    for (const holds of [isLetter, isNonSpacingMark, isEnclosingMark, isFormatControl]) {
      expect(holds(-1)).toBe(false);
      expect(holds(0x110000)).toBe(false);
      expect(holds(0.5)).toBe(false);
    }
  });
});
