import { describe, expect, it } from 'vitest';

import {
  IdentifierConstraintError,
  type IdentifierLimit,
  IdentifierLimitError,
  IdentifierSyntaxError,
} from '../../src/index.js';
import {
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
      const c = first((o) => o.refused?.reason === 'NOT_START_CHARACTER');
      expect(planted(c, 'read', refusing(syntax('NOT_START_CHARACTER')))).toEqual([]);
      expect(planted(c, 'read', refusing(syntax('NOT_IDENTIFIER_CHARACTER')))).not.toEqual([]);
      expect(planted(c, 'read', refusing(syntax('NOT_START_CHARACTER', 1)))).not.toEqual([]);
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
      expect(planted(limit, 'read', refusing(syntax('MARKS_IN_A_ROW')))).not.toEqual([]);
      expect(planted(limit, 'read', refusing(asLimit(31)))).not.toEqual([]);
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
      expect(planted(c, 'read', refusing(error(bound, count + 1)))).not.toEqual([]);
      expect(planted(c, 'read', refusing(error(bound + 1, count)))).not.toEqual([]);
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
      expect(planted(c, 'read', other)).not.toEqual([]);
      expect(planted(c, 'write', other)).not.toEqual([]);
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
    expect(identifierAdapter().declared).toEqual(HAS_JOINERS ? LACKS : LACKS_ON_15_0);
    expect(Object.keys(LACKS)).toEqual(['octets']);
    expect(Object.keys(LACKS_ON_15_0).sort()).toEqual(['joiners', 'octets']);
  });
});
