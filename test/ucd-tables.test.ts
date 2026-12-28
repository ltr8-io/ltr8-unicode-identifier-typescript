import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hostProperty } from '../src/host.js';
import { joiningType, type JoiningType } from '../src/joining-controls.js';
import { isNonzeroCombiningClass, isVirama, isVowelDependent } from '../src/joining-tables.js';
import { isPatternWhitespace, isWhitespace } from '../src/properties.js';
import { SCRIPT_NAMES } from '../src/script-tables.js';
import { newlyAssignedRanges } from '../src/version-tables.js';
import { UNICODE_VERSIONS, unicodeOf, type UnicodeVersion } from '../src/version.js';

// Every carried table against the Unicode data file it is generated from: over every code
// point but the surrogates, and for the scripts over every name. The files are fetched and not
// checked in, so each case skips without them.

const UCD = fileURLToPath(
  new URL('../.references/hubs/ltr8-unicode-identifier/ucd/', import.meta.url),
);

const NEWEST = UNICODE_VERSIONS[UNICODE_VERSIONS.length - 1] ?? '18.0';

function path(version: UnicodeVersion, name: string): string {
  return `${UCD}${version}.0/${name}`;
}

/** Each data line of a file as its fields, comments and blank lines left out. */
function fields(version: UnicodeVersion, name: string): string[][] {
  const rows: string[][] = [];
  for (const line of readFileSync(path(version, name), 'utf8').split('\n')) {
    const data = line.replace(/^\u{feff}/u, '').replace(/#.*/, '');
    if (data.trim() === '') continue;
    rows.push(data.split(';').map((field) => field.trim()));
  }
  return rows;
}

function rangeOf(field: string | undefined): [number, number] {
  const [low, high] = (field ?? '').split('..').map((hex) => parseInt(hex, 16));
  return [low ?? 0, high ?? low ?? 0];
}

/** The code points of the rows `keep` takes. */
function codePointsWhere(rows: string[][], keep: (row: string[]) => boolean): Set<number> {
  const set = new Set<number>();
  for (const row of rows) {
    if (!keep(row)) continue;
    const [low, high] = rangeOf(row[0]);
    for (let codePoint = low; codePoint <= high; codePoint++) set.add(codePoint);
  }
  return set;
}

function isSurrogate(codePoint: number): boolean {
  return codePoint >= 0xd800 && codePoint <= 0xdfff;
}

/** The first few code points, in hexadecimal, on which `carried` and `expected` differ. */
function differences(
  expected: ReadonlySet<number>,
  carried: (codePoint: number) => boolean,
  over: (codePoint: number) => boolean = () => true,
): string[] {
  const found: string[] = [];
  for (let codePoint = 0; codePoint <= 0x10ffff && found.length < 10; codePoint++) {
    if (isSurrogate(codePoint) || !over(codePoint)) continue;
    if (carried(codePoint) !== expected.has(codePoint)) found.push(codePoint.toString(16));
  }
  return found;
}

const present = existsSync(path(NEWEST, 'IdentifierStatus.txt'));
const hostAssigns = (
  (unassigned) => (codePoint: number) =>
    !unassigned(codePoint)
)(hostProperty('Cn'));
const isDefaultIgnorable = hostProperty('Default_Ignorable_Code_Point');

describe.skipIf(!present)('the tables of each version', () => {
  it.each(UNICODE_VERSIONS)("Identifier_Status=Allowed is %s's file", (version) => {
    const allowed = codePointsWhere(
      fields(version, 'IdentifierStatus.txt'),
      (row) => row[1] === 'Allowed',
    );
    // Unicode 17.0 restricts most of the CJK ideographs 16.0 allows.
    expect(allowed.size).toBeGreaterThan(30000);
    expect(differences(allowed, unicodeOf(version).isIdentifierAllowed)).toEqual([]);
  });

  it.each(UNICODE_VERSIONS)("the skeleton of each code point is %s's file", (version) => {
    // UTS #39 §4's skeleton, computed from the file's mapping, of each code point alone: the
    // default ignorable code points removed before the mapping from 15.1 (Revision 28) and not
    // at 15.0 (Revision 26), and NFD on either side of it.
    const mapping = new Map<number, string>();
    for (const row of fields(version, 'confusables.txt')) {
      const target = (row[1] ?? '')
        .split(/\s+/)
        .map((hex) => String.fromCodePoint(parseInt(hex, 16)))
        .join('');
      mapping.set(parseInt(row[0] ?? '', 16), target);
    }
    expect(mapping.size).toBeGreaterThan(6000);

    const { skeleton } = unicodeOf(version);
    const wrong: string[] = [];
    for (let codePoint = 0; codePoint <= 0x10ffff && wrong.length < 10; codePoint++) {
      // A character the host leaves unassigned has no decomposition there for NFD to apply.
      if (isSurrogate(codePoint) || !hostAssigns(codePoint)) continue;
      let expected = '';
      for (const character of String.fromCodePoint(codePoint).normalize('NFD')) {
        const each = character.codePointAt(0) ?? 0;
        if (version !== '15.0' && isDefaultIgnorable(each)) continue;
        expected += mapping.get(each) ?? character;
      }
      if (skeleton(String.fromCodePoint(codePoint)) !== expected.normalize('NFD')) {
        wrong.push(codePoint.toString(16));
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each(UNICODE_VERSIONS)("the code points assigned by %s are the file's", (version) => {
    const assigned = new Set<number>();
    for (const each of UNICODE_VERSIONS) {
      const ranges = newlyAssignedRanges(each);
      for (let i = 0; i + 1 < ranges.length; i += 2) {
        for (let cp = ranges[i] ?? 0; cp <= (ranges[i + 1] ?? 0); cp++) assigned.add(cp);
      }
      if (each === version) break;
    }
    const stated = codePointsWhere(
      fields(version, 'DerivedGeneralCategory.txt'),
      (row) => row[1] !== 'Cn',
    );
    expect(stated.size).toBeGreaterThan(280000);
    expect(differences(stated, (codePoint) => assigned.has(codePoint))).toEqual([]);
  });
});

describe.skipIf(!present)('the joining tables', () => {
  it("give Joining_Type as the newest version's file states it", () => {
    // A code point the file does not list is Transparent or Non_Joining by its general
    // category, which is the host's: held for every code point the host assigns.
    const named: Record<string, JoiningType> = {
      C: 'JOIN_CAUSING',
      D: 'DUAL_JOINING',
      L: 'LEFT_JOINING',
      R: 'RIGHT_JOINING',
      T: 'TRANSPARENT',
      U: 'NON_JOINING',
    };
    const stated = new Map<number, JoiningType>();
    for (const row of fields(NEWEST, 'ArabicShaping.txt')) {
      const type = named[row[2] ?? ''];
      if (type === undefined) throw new Error(`an unknown Joining_Type: ${row[2] ?? ''}`);
      stated.set(parseInt(row[0] ?? '', 16), type);
    }
    expect(stated.size).toBeGreaterThan(800);

    const isTransparentByDefault = (
      (mn, me, cf) => (codePoint: number) =>
        mn(codePoint) || me(codePoint) || cf(codePoint)
    )(hostProperty('Mn'), hostProperty('Me'), hostProperty('Cf'));
    const wrong: string[] = [];
    for (let codePoint = 0; codePoint <= 0x10ffff && wrong.length < 10; codePoint++) {
      if (isSurrogate(codePoint) || !hostAssigns(codePoint)) continue;
      const expected =
        stated.get(codePoint) ??
        (isTransparentByDefault(codePoint) ? 'TRANSPARENT' : 'NON_JOINING');
      if (joiningType(codePoint) !== expected) wrong.push(codePoint.toString(16));
    }
    expect(wrong).toEqual([]);
  });

  it("give the conjunct properties as the newest version's files state them", () => {
    // Held where the host assigns: a table is read nowhere else, the files being of a version
    // that may be newer than the host's.
    const combining = fields(NEWEST, 'DerivedCombiningClass.txt');
    expect(
      differences(
        codePointsWhere(combining, (row) => row[1] === '9'),
        isVirama,
        hostAssigns,
      ),
    ).toEqual([]);
    expect(
      differences(
        codePointsWhere(combining, (row) => row[1] !== '0'),
        isNonzeroCombiningClass,
        hostAssigns,
      ),
    ).toEqual([]);
    expect(
      differences(
        codePointsWhere(
          fields(NEWEST, 'IndicSyllabicCategory.txt'),
          (row) => row[1] === 'Vowel_Dependent',
        ),
        isVowelDependent,
        hostAssigns,
      ),
    ).toEqual([]);
  });
});

describe.skipIf(!present)('the space properties', () => {
  const propList = present ? fields(NEWEST, 'PropList.txt') : [];

  it('White_Space is the file', () => {
    const whiteSpace = codePointsWhere(propList, (row) => row[1] === 'White_Space');
    expect(whiteSpace.size).toBe(25);
    expect(differences(whiteSpace, isWhitespace)).toEqual([]);
  });

  it('Pattern_White_Space is the file', () => {
    const pattern = codePointsWhere(propList, (row) => row[1] === 'Pattern_White_Space');
    expect(pattern.size).toBe(11);
    expect(differences(pattern, isPatternWhitespace)).toEqual([]);
  });
});

describe.skipIf(!present)('the script names', () => {
  it("are the values of Script in the newest version's file, but the one no code point has", () => {
    const stated = fields(NEWEST, 'PropertyValueAliases.txt')
      .filter((row) => row[0] === 'sc')
      .map((row) => row[2] ?? '');
    expect(stated.length).toBeGreaterThan(170);
    // UAX #31 §2.4: "Katakana_Or_Hiragana \p{script=Hrkt} is empty."
    expect(stated).toContain('Katakana_Or_Hiragana');
    expect(SCRIPT_NAMES).toEqual(stated.filter((name) => name !== 'Katakana_Or_Hiragana').sort());
  });
});
