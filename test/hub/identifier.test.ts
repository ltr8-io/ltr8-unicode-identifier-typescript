import { describe, expect, it } from 'vitest';

import * as PACKAGE from '../../src/index.js';

import {
  IdentifierConstraintError,
  identifierFormat,
  identifierProfile,
  type IdentifierLimit,
  IdentifierLimitError,
  IdentifierSyntaxError,
  STANDARD_IDENTIFIER_FORMAT,
} from '../../src/index.js';
import {
  CALLER_READ,
  CALLER_WRITE,
  CallerRefusal,
  COUNTS,
  COUNTS_ON_15_0,
  HAS_JOINERS,
  HUB as HUB_NAME,
  identifierAdapter,
  IDENTIFIER,
  JOINERS,
  LACKS,
  LACKS_ON_15_0,
  optionsOf,
  OWN,
} from './identifier.js';
import {
  type Adapter,
  describeHubSuite,
  describeReaderProofs,
  type Hub,
  hubCases,
  type HubCase,
  judgeCase,
  openHub,
  plantedAdapter,
  tally,
  withMember,
} from './suite.js';

/**
 * ltr8-unicode-identifier's stated cases, judged by the shared reader through this port's adapter;
 * the reader's proofs over them; and the answers of this library planted wrong, each failing a
 * case.
 */

describeHubSuite(identifierAdapter());
describeHubSuite({ ...identifierAdapter(), counts: { ...COUNTS, run: COUNTS.run - 1 } }, true);
// What a host of Unicode 15.0 declares, run on this one: its figures are the suite's less the
// cases of joiners.
describeHubSuite(identifierAdapter(LACKS_ON_15_0, COUNTS_ON_15_0));
describeReaderProofs(identifierAdapter());

const SUITE = hubCases(HUB_NAME);
const OPENED = 'directory' in SUITE ? openHub(identifierAdapter(), SUITE.directory) : undefined;
const HUB: Hub | undefined = OPENED === undefined || 'faults' in OPENED ? undefined : OPENED;
const ALL: readonly HubCase[] = HUB?.suite.files.flatMap((file) => file.cases) ?? [];

/** The first case of the suite that `fits`, which the reader passes as the library answers. */
function first(fits: (c: HubCase) => boolean): HubCase {
  // A case that holds octets is skipped: this port declares it lacks them.
  const found = ALL.find((c) => c.octets === undefined && fits(c));
  if (found === undefined || HUB === undefined) throw new Error('the suite holds no such case');
  expect(judgeCase(HUB, found), found.id).toEqual([]);
  return found;
}

type Member = (...args: unknown[]) => unknown;

/** What the reader finds in `c` where `member` of its format answers as `planted`. */
function planted(
  c: HubCase,
  member: string,
  plant: (original: Member, caller: boolean) => Member,
): readonly string[] {
  if (HUB === undefined) return [];
  const adapter = plantedAdapter(HUB.adapter, c.format, (made, caller) =>
    withMember(made, member, (original) => plant(original, caller)),
  );
  return judgeCase({ ...HUB, adapter }, c);
}

/** What the reader finds in `c` through `adapter`, the hub's own otherwise. */
function judgedBy(adapter: Adapter, c: HubCase): readonly string[] {
  return HUB === undefined ? [] : judgeCase({ ...HUB, adapter }, c);
}

/**
 * A member of a format with the library's refusals that throws what `thrown` makes of the
 * library's refusal where the library refuses, and answers as it does elsewhere; of a format with
 * the reader's, the library's own.
 */
function refusing(
  thrown: (caught: unknown) => unknown,
): (original: Member, caller?: boolean) => Member {
  return (original, caller = false) =>
    (...args) => {
      if (caller) return original(...args);
      try {
        return original(...args);
      } catch (caught) {
        throw thrown(caught);
      }
    };
}

/** The index of the library's refusal, in the text it was given, moved on by `by`. */
const indexOf = (caught: unknown, by: number): number =>
  (caught as { readonly index: number }).index + by;

/** What the reader found, as one text. */
const said = (found: readonly string[]): string => found.join('\n');

const accepted = (c: HubCase) =>
  c.input !== undefined && c.refused === undefined && c.accepted !== undefined;
const ofLength = (c: HubCase) =>
  c.refused?.constraint === 'max_length' && c.refused.count !== undefined;
const syntax =
  (rule: string, by = 0) =>
  (caught: unknown) =>
    new IdentifierSyntaxError('planted', { rule: rule as never, index: indexOf(caught, by) });

describe.skipIf(HUB === undefined)(
  'the reader of ltr8-unicode-identifier, given a wrong answer',
  () => {
    it('fails a read refused for another reason, at another index, or of another kind', () => {
      // A text of ASCII alone, so that an index moved by one lands on a character, and the plant
      // fails on the index compared, not on an index at no place.
      const c = first(
        (o) =>
          o.refused?.reason === 'NOT_IDENTIFIER_CHARACTER' &&
          o.input !== undefined &&
          /^[\x21-\x7e]+$/u.test(o.input) &&
          (o.refused.index ?? 0) + 1 < o.input.length,
      );
      expect(planted(c, 'read', refusing(syntax('NOT_IDENTIFIER_CHARACTER')))).toEqual([]);
      expect(said(planted(c, 'read', refusing(syntax('NOT_START_CHARACTER'))))).toContain(
        'refused with syntax NOT_START_CHARACTER',
      );
      expect(said(planted(c, 'read', refusing(syntax('NOT_IDENTIFIER_CHARACTER', 1))))).toContain(
        `: the index ${String((c.refused?.index ?? 0) + 1)}, expected`,
      );
      expect(said(planted(c, 'read', refusing(syntax('NOT_IDENTIFIER_CHARACTER', -1))))).toContain(
        `: the index ${String((c.refused?.index ?? 0) - 1)}, expected`,
      );
      // A syntax refusal with no index.
      const unplaced = () =>
        Object.assign(
          new IdentifierSyntaxError('planted', { rule: 'NOT_IDENTIFIER_CHARACTER', index: 0 }),
          {
            index: undefined,
          },
        );
      expect(said(planted(c, 'read', refusing(unplaced)))).toContain(': no index, expected');
      // A syntax refusal holding a count, where none is due.
      const counted = (caught: unknown) =>
        Object.assign(syntax('NOT_IDENTIFIER_CHARACTER')(caught), { count: 7 });
      expect(said(planted(c, 'read', refusing(counted)))).toContain(
        ': a count, where the refusal holds none',
      );
      const limit = first((o) => o.refused?.reason === 'MARKS_IN_A_ROW');
      const asLimit =
        (bound: number, by = 0) =>
        (caught: unknown) =>
          new IdentifierLimitError('planted', {
            limit: 'MARKS_IN_A_ROW',
            bound,
            index: indexOf(caught, by),
          });
      expect(planted(limit, 'read', refusing(asLimit(30)))).toEqual([]);
      expect(said(planted(limit, 'read', refusing(syntax('MARKS_IN_A_ROW'))))).toContain(
        'refused with syntax MARKS_IN_A_ROW',
      );
      expect(said(planted(limit, 'read', refusing(asLimit(31))))).toContain(': the bound 31');
      expect(planted(limit, 'read', refusing(asLimit(30, 1)))).not.toEqual([]);
    });

    it('fails a refusal for a length of another count or bound, and a caller refusal of another', () => {
      const c = first((o) => o.input !== undefined && ofLength(o));
      const count = c.refused?.count ?? 0;
      const set = c.options?.max_length;
      const bound = typeof set === 'number' ? set : 256;
      const error = (b: number, n: number) => () =>
        new IdentifierConstraintError('planted', { constraint: 'MAX_LENGTH', bound: b, count: n });
      expect(planted(c, 'read', refusing(error(bound, count)))).toEqual([]);
      expect(said(planted(c, 'read', refusing(error(bound, count + 1))))).toContain(
        `: the count ${String(count + 1)}, expected`,
      );
      expect(said(planted(c, 'read', refusing(error(bound + 1, count))))).toContain(
        `: the bound ${String(bound + 1)}, expected`,
      );
      const other = (original: Member, caller: boolean): Member =>
        caller
          ? refusing(
              () =>
                new CallerRefusal({
                  kind: 'constraint',
                  name: 'MAX_LENGTH',
                  count: count + 1,
                  caller: true,
                }),
            )(original)
          : original;
      expect(said(planted(c, 'read', other))).toContain(
        `: the count ${String(count + 1)}, expected`,
      );
      expect(said(planted(c, 'write', other))).toContain(
        `: the count ${String(count + 1)}, expected`,
      );
    });

    it('fails a value read, a text written and a check, each of one entry point alone', () => {
      const c = first((o) => accepted(o) && o.input !== o.accepted);
      expect(planted(c, 'read', () => () => 'x')).not.toEqual([]);
      expect(planted(c, 'tryRead', () => () => 'x')).not.toEqual([]);
      expect(planted(c, 'readString', () => () => 'x')).not.toEqual([]);
      expect(planted(c, 'tryReadString', () => () => 'x')).not.toEqual([]);
      expect(planted(c, 'readValue', () => () => ({ given: 'x', identifier: 'x' }))).not.toEqual(
        [],
      );
      expect(planted(c, 'tryReadValue', () => () => undefined)).not.toEqual([]);
      expect(planted(c, 'isValid', () => () => false)).not.toEqual([]);
      expect(planted(c, 'isWritable', () => () => false)).not.toEqual([]);
      expect(planted(c, 'write', () => (text) => `${String(text)}x`)).not.toEqual([]);
      // The write of an accepted case is of its input: a write of its identifier differs where they
      // do.
      expect(planted(c, 'write', () => () => c.accepted)).not.toEqual([]);
    });

    it('fails a value function handed what the library did not read', () => {
      const c = first((o) => accepted(o));
      type Value = (text: string, from: number, to: number, identifier: string) => unknown;
      const handed =
        (change: (from: number, to: number, identifier: string) => [number, number, string]) =>
        (original: Member): Member =>
        (text, value, ...range) =>
          original(
            text,
            ((t: string, f: number, e: number, i: string) =>
              (value as Value)(t, ...change(f, e, i))) satisfies Value,
            ...range,
          );
      expect(
        planted(
          c,
          'readValue',
          handed((f, e, i) => [f, e, i]),
        ),
      ).toEqual([]);
      expect(
        planted(
          c,
          'readValue',
          handed((f, e, i) => [f, e, `${i}x`]),
        ),
      ).not.toEqual([]);
      expect(
        planted(
          c,
          'readValue',
          handed((f, e, i) => [f + 1, e, i]),
        ),
      ).not.toEqual([]);
      expect(
        planted(
          c,
          'tryReadValue',
          handed((f, e, i) => [f, e - 1, i]),
        ),
      ).not.toEqual([]);
    });

    it('reads again with the greatest max_length, which the tally of a read again holds', () => {
      const c = first(
        (o) =>
          o.input !== undefined &&
          o.options === undefined &&
          o.refused?.constraint === 'max_length' &&
          Array.from(o.input).length > 256 &&
          Array.from(o.input).length <= 2048,
      );
      const nothing = () => tally().asked.get('read again, nothing read') ?? 0;
      expect(nothing()).toBe(0);
      expect(tally().asked.get('write again')).toBeGreaterThan(0);
      // Read again with the default `max_length`, 256, the value is refused again, and the run's
      // figures differ from those stated.
      const lower: Adapter = {
        ...identifierAdapter(),
        formats: { identifier: { ...IDENTIFIER, readAgain: (options) => options } },
      };
      expect(judgedBy(lower, c)).toEqual([]);
      expect(nothing()).toBe(1);
      expect(tally().asked.get('write again')).toBeUndefined();
    });
  },
);

/** The limits of the library: a `Record`, so that a limit added is listed. */
const LIMITS: Readonly<Record<IdentifierLimit, true>> = {
  INPUT_LENGTH: true,
  MARKS_IN_A_ROW: true,
};

describe.skipIf(HUB === undefined)("the README's list of limits", () => {
  it('is the limits of this port', () => {
    const limits = HUB?.readme.limits ?? [];
    for (const { refusal, reads } of limits) {
      expect(reads, refusal).toEqual(['identifier']);
    }
    expect(limits.map((l) => l.refusal).sort()).toEqual(Object.keys(LIMITS).sort());
  });
});

describe.skipIf(HUB === undefined)("the hub's own capability of joiners", () => {
  it('marks a case of a joiner the full bases read, and no other', () => {
    const marked = ALL.filter((c) => OWN[JOINERS]?.(c) === true);
    expect(marked.length).toBe(COUNTS_ON_15_0.skipped[JOINERS]);
    const base = first((c) => OWN[JOINERS]?.(c) === true);
    expect(OWN[JOINERS]?.({ ...base, options: { ...base.options, continue_base: 'ASCII' } })).toBe(
      false,
    );
    expect(
      OWN[JOINERS]?.({ ...base, options: { ...base.options, normalization: 'NFKC_CASEFOLD' } }),
    ).toBe(false);
    expect(OWN[JOINERS]?.({ ...base, input: 'a' })).toBe(false);
    expect(OWN[JOINERS]?.({ ...base, options: { ...base.options, continue_base: 'ID' } })).toBe(
      true,
    );
  });

  it('is declared on a host that has no joiner in XID_Continue, and only there', () => {
    // The host's own word for its version, apart from the property the adapter asks.
    const fifteen = process.versions.unicode === '15.0';
    expect(HAS_JOINERS).toBe(!fifteen);
    expect(identifierAdapter().declared).toEqual(fifteen ? LACKS_ON_15_0 : LACKS);
    expect(Object.keys(LACKS)).toEqual(['octets']);
    expect(Object.keys(LACKS_ON_15_0).sort()).toEqual(['joiners', 'octets']);
  });
});

/** The cases this port is asked, those of no octets. */
const ASKED_CASES = ALL.filter((c) => c.octets === undefined);

describe.skipIf(HUB === undefined)('a ranged read, planted to read past its range', () => {
  // The reader's own proof of a range counts the cases of octets, which this port lacks and which
  // fail whatever is planted, so the proof is held here over the cases it is asked.
  const ranged: readonly (readonly [string, number])[] = [
    ['read', 1],
    ['tryRead', 1],
    ['isValid', 1],
    ['isWritable', 1],
    ['readString', 1],
    ['tryReadString', 1],
    ['readValue', 2],
    ['tryReadValue', 2],
  ];
  for (const [member, at] of ranged) {
    for (const side of ['start', 'end'] as const) {
      it(`fails a case where ${member} reads from its text's ${side}`, () => {
        const moved =
          (original: Member): Member =>
          (...args) => {
            if (args[at] === undefined) return original(...args);
            const out = [...args];
            if (side === 'start') out[at] = 0;
            else out[at + 1] = (args[0] as string).length;
            return original(...out);
          };
        expect(ASKED_CASES.some((c) => planted(c, member, moved).length > 0)).toBe(true);
      });
    }
  }
});

describe.skipIf(HUB === undefined)('a refusal for a constraint', () => {
  // The contract: "The port refuses with its constraint refusal, naming that option or rule, and
  // no index." The shared reader compares no index of a constraint's refusal, so this port's own
  // test holds it, of every case refused for a constraint, read and written, by the library's
  // refusal and the caller's.
  it('names no index, of a read and of a write', () => {
    const refused = ASKED_CASES.filter((c) => c.refused?.constraint !== undefined);
    expect(refused.length).toBe(68);
    for (const c of refused) {
      for (const caller of [false, true]) {
        const format = IDENTIFIER.make(c.options, caller) as {
          read: (text: string) => unknown;
          write: (text: string) => unknown;
        };
        for (const entry of ['read', 'write'] as const) {
          let port: unknown;
          try {
            format[entry](c.input ?? '');
          } catch (thrown) {
            port = IDENTIFIER.refusal(thrown);
          }
          expect(port, `${c.id} ${entry}`).toMatchObject({ kind: 'constraint', caller });
          expect(port, `${c.id} ${entry}`).not.toHaveProperty('index');
        }
      }
    }
  });

  it('with an index planted, is caught by this test and not by the reader', () => {
    const c = first((o) => o.input !== undefined && ofLength(o));
    const count = c.refused?.count ?? 0;
    const set = c.options?.max_length;
    const bound = typeof set === 'number' ? set : 256;
    const placed = () =>
      Object.assign(
        new IdentifierConstraintError('planted', { constraint: 'MAX_LENGTH', bound, count }),
        { index: 0 },
      );
    expect(IDENTIFIER.refusal(placed())).toHaveProperty('index', 0);
    expect(planted(c, 'read', refusing(placed))).toEqual([]);
  });
});

/** The package's exports the adapter asks, each with how. */
const ASKED_EXPORTS: Readonly<Record<string, string>> = {
  identifierFormat: 'the factory, which the reader asks and tallies',
  identifierProfile: "the profile of a case's options, through the adapter's recorder, tallied",
  STANDARD_IDENTIFIER_FORMAT: 'the standard format, asked of a case of no options',
  IdentifierSyntaxError: 'the syntax refusal, told apart by refusalOf',
  IdentifierConstraintError: 'the constraint refusal, told apart by refusalOf',
  IdentifierLimitError: 'the limit refusal, told apart by refusalOf',
  isXidContinue: 'whether the host has the joiners, held to process.versions.unicode below',
};

/**
 * The package's other exports, set aside by name: none is a question of the case format, which
 * states the reads and the write of a text alone (the README of the cases, What is left out). Each
 * names the test of this port's own that asks it.
 */
const SET_ASIDE: Readonly<Record<string, string>> = {
  IDENTIFIER_READ_REFUSAL: "the format's default read refusal: format.test.ts",
  IDENTIFIER_WRITE_REFUSAL: "the format's default write refusal: format.test.ts",
  identifierProfileOf: 'a profile built unchecked: format.test.ts',
  RESTRICTION_LEVELS:
    'a constant of UTS #39 levels: invalid-input.test.ts, restriction-level.test.ts',
  restrictsCharacters: 'UTS #39 levels: invalid-input.test.ts, restriction-level.test.ts',
  restrictsScripts: 'UTS #39 levels: invalid-input.test.ts, restriction-level.test.ts',
  UNICODE_VERSIONS: 'a constant of the versions carried: confusable-scope.test.ts, version.test.ts',
  unicodeOf: 'a version named: confusable-scope.test.ts, version.test.ts',
  unicodeLatest: 'the newest version carried: invalid-input.test.ts, version.test.ts',
  unicodeRuntime: "the host's version: restriction-level.test.ts, version.test.ts",
  unicodeVersionOf: "a character's version: invalid-input.test.ts",
  detectUnicodeVersion: "the host's version: version.test.ts",
  hostUnicodeVersion: "the host's version: identifier-profile.test.ts",
  describeHostUnicode: "the host's version in words, for a message: surface.test.ts names it",
  hostJudgement: "the host's words in a refusal's message: surface.test.ts names it",
  ZWJ: 'a constant, U+200D: identifier-profile.test.ts, joining-controls.test.ts',
  ZWNJ: 'a constant, U+200C: confusable-scope.test.ts, joining-controls.test.ts',
  joinerPermitted: "UTS #39's contexts of a joiner: joining-controls.test.ts",
  joiningType: "a character's joining type: joining-tables.test.ts, ucd-tables.test.ts",
  isVirama: 'a virama: joining-tables.test.ts',
  asciiCasefold: 'a form: normalization.test.ts',
  normalize: 'a form by name: format.test.ts, normalization.test.ts',
  isNormalized: 'whether a text is in a form: identifier-format.test.ts, normalization.test.ts',
  nfc: 'a form: identifier-format.test.ts, normalization-forms.test.ts',
  isNfc: 'whether a text is in NFC: identifier-properties.test.ts',
  nfd: 'a form: normalization-forms.test.ts',
  nfkc: 'a form: normalization-forms.test.ts',
  nfkd: 'a form: normalization-forms.test.ts',
  nfkcCasefold: 'a form: normalization-forms.test.ts',
  identifierEnd: 'the end of an identifier in a text: identifier-profile.test.ts',
  identifierViolation: "a profile's first violation: identifier-format.test.ts",
  isIdentifierParserError: "a guard of the library's refusals: parser-error.test.ts",
  profileAdds: "a profile's additions: identifier-profile.test.ts",
  profileAdmits: "a profile's admission of a character: identifier-profile.test.ts",
  profileContinue: "a profile's Continue: identifier-profile.test.ts",
  profileIncoherence: "a profile's incoherence: identifier-profile.test.ts",
  profileMedial: "a profile's medial characters: identifier-profile.test.ts",
  profileStart: "a profile's Start: identifier-profile.test.ts",
  isIdStart: 'a property: identifier-profile.test.ts, invalid-input.test.ts',
  isIdContinue: 'a property: identifier-profile.test.ts, identifier-properties.test.ts',
  isXidStart: 'a property: identifier-profile.test.ts, identifier-properties.test.ts',
  isDefaultIgnorable: 'a property: invalid-input.test.ts, ucd-tables.test.ts',
  isPatternWhitespace: 'a property: invalid-input.test.ts, ucd-tables.test.ts',
  isWhitespace: 'a property: invalid-input.test.ts, ucd-tables.test.ts',
  scriptNamed: 'a script by name: script.test.ts',
  scriptOf: "a character's script: script.test.ts",
};

describe("the package's exports", () => {
  it('are those the adapter asks and those set aside, both ways and once each', () => {
    const exported = Object.keys(PACKAGE).sort();
    const named = [...Object.keys(ASKED_EXPORTS), ...Object.keys(SET_ASIDE)].sort();
    expect(named).toEqual(exported);
    expect(new Set(named).size).toBe(named.length);
  });

  it('that the adapter calls are each tallied over the suite, to an exact figure', () => {
    for (const name of ['identifierFormat', 'identifierProfile']) {
      expect(COUNTS.asked[name], name).toBeGreaterThan(0);
      expect(COUNTS_ON_15_0.asked[name], name).toBeGreaterThan(0);
    }
  });
});

describe("the adapter's own parts", () => {
  it('asks the standard format the library exports', () => {
    expect(IDENTIFIER.standard?.format).toBe(STANDARD_IDENTIFIER_FORMAT);
  });

  it("hands on all a caller's refusal is given, of a read and of a write", () => {
    const refusal = (make: () => unknown) => {
      try {
        make();
      } catch (thrown) {
        return thrown instanceof CallerRefusal ? thrown.refusal : thrown;
      }
      return undefined;
    };
    const format = identifierFormat({
      maxLength: 2,
      readRefusal: CALLER_READ,
      writeRefusal: CALLER_WRITE,
    });
    const marks = `a${'\u0301'.repeat(31)}`;
    const long = 'a'.repeat(8193);
    for (const entry of ['read', 'write'] as const) {
      const ask = (text: string) => () => format[entry](text);
      expect(refusal(ask('1'))).toEqual({
        kind: 'syntax',
        name: 'NOT_START_CHARACTER',
        index: 0,
        caller: true,
      });
      expect(refusal(ask('abc'))).toEqual({
        kind: 'constraint',
        name: 'MAX_LENGTH',
        count: 3,
        bound: 2,
        caller: true,
      });
      expect(refusal(ask(marks))).toEqual({
        kind: 'limit',
        name: 'MARKS_IN_A_ROW',
        bound: 30,
        index: 1,
        caller: true,
      });
      expect(refusal(ask(long))).toEqual({
        kind: 'limit',
        name: 'INPUT_LENGTH',
        bound: 8192,
        index: 8192,
        caller: true,
      });
    }
  });

  it('takes a RangeError of the options for their refusal, and no refusal of a text', () => {
    const thrown = (make: () => unknown): unknown => {
      try {
        make();
      } catch (caught) {
        return caught;
      }
      return undefined;
    };
    expect(IDENTIFIER.refusesOptions(thrown(() => identifierProfile({ start: 'NONE' })))).toBe(
      true,
    );
    expect(IDENTIFIER.refusesOptions(new TypeError('a fault of the case'))).toBe(false);
    expect(
      IDENTIFIER.refusesOptions(thrown(() => STANDARD_IDENTIFIER_FORMAT.read('a'.repeat(257)))),
    ).toBe(false);
    expect(
      IDENTIFIER.refusesOptions(thrown(() => STANDARD_IDENTIFIER_FORMAT.read('a'.repeat(8193)))),
    ).toBe(false);
  });

  it("holds an option's name and value to the README's, as a fault of the case", () => {
    expect(() => optionsOf({ start_base: 'NFC' })).toThrow(TypeError);
    expect(() => optionsOf({ normalization: 'XID' })).toThrow(TypeError);
    expect(() => optionsOf({ medial: 1 })).toThrow(TypeError);
    expect(() => optionsOf({ min_length: '1' })).toThrow(TypeError);
    expect(() => optionsOf({ width: 1 })).toThrow(TypeError);
    expect(optionsOf({ min_length: 1, max_length: 3 })).toMatchObject({
      minLength: 1,
      maxLength: 3,
    });
  });
});
