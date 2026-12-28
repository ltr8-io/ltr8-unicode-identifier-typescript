import { describe, expect, it } from 'vitest';

import {
  IdentifierConstraintError,
  type IdentifierFormat,
  identifierFormat,
  identifierProfile,
  type IdentifierLimit,
  IdentifierLimitError,
  type IdentifierReadRefusal,
  IdentifierSyntaxError,
  type IdentifierWriteRefusal,
  STANDARD_IDENTIFIER_FORMAT,
} from '../../src/index.js';
import {
  AROUND,
  CALLER_READ,
  CALLER_WRITE,
  CallerRefusal,
  COUNTS,
  COUNTS_ON_15_0,
  HAS_JOINERS,
  handedBy,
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
// The capabilities this port declares: `octets`, and `joiners` too on a host of Unicode 15.0.
const DECLARED: readonly string[] =
  process.versions.unicode === '15.0' ? ['joiners', 'octets'] : ['octets'];

describeReaderProofs(identifierAdapter(), DECLARED);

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

/**
 * What the reader finds in `c` where `member` of its format answers as `planted`, through `by`,
 * the hub's adapter otherwise.
 */
function planted(
  c: HubCase,
  member: string,
  plant: (original: Member, caller: boolean) => Member,
  by?: Adapter,
): readonly string[] {
  if (HUB === undefined) return [];
  const adapter = plantedAdapter(by ?? HUB.adapter, c.format, (made, caller) =>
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

    it('fails a length refused with another count or bound, or by another caller refusal', () => {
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
                new CallerRefusal(
                  { kind: 'constraint', name: 'MAX_LENGTH', count: count + 1, caller: true },
                  { format: STANDARD_IDENTIFIER_FORMAT },
                ),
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

describe.skipIf(HUB === undefined)('a range read after a character beyond U+FFFF', () => {
  // The range starts two string indexes in and one code point in, so a start counted in code
  // points moves every index the read refuses at. With a character of one unit before it, the two
  // counts agree, and nothing the reader asks tells them apart.
  it("is the reader's, one code point of two string indexes", () => {
    expect(IDENTIFIER.around).toBe(AROUND);
    expect(AROUND.before.length).toBe(2);
    expect(Array.from(AROUND.before)).toHaveLength(1);
    expect(AROUND.before.codePointAt(0)).toBeGreaterThan(0xffff);
  });

  it("fails a library that counts a range's start in code points, and only so", () => {
    const c = first((o) => o.refused?.reason === 'NOT_START_CHARACTER');
    // The library's refusal of a range, at the index a start counted in code points gives.
    const inCodePoints =
      (original: Member, caller: boolean): Member =>
      (...args) => {
        const [text, from] = args as [string, number | undefined];
        if (caller || from === undefined) return original(...args);
        try {
          return original(...args);
        } catch (caught) {
          if (!(caught instanceof IdentifierSyntaxError)) throw caught;
          const index = caught.index - from + Array.from(text.slice(0, from)).length;
          throw new IdentifierSyntaxError('planted', { rule: caught.rule, index });
        }
      };
    expect(said(planted(c, 'read', inCodePoints))).toContain('read(a range of a string)');
    const ascii: Adapter = {
      ...identifierAdapter(),
      formats: { identifier: { ...IDENTIFIER, around: { ...AROUND, before: 'x' } } },
    };
    expect(planted(c, 'read', inCodePoints, ascii)).toEqual([]);
  });
});

describe.skipIf(HUB === undefined)('a refusal for a constraint', () => {
  // The contract: "The port refuses with its constraint refusal, naming that option or rule, and
  // no index." The reader holds it of a read; a write's index it compares of no refusal, so this
  // port's own test holds it too, of every case refused for a constraint, read and written, by the
  // library's refusal and the caller's.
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

  it('with an index planted, fails the reader', () => {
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
    expect(said(planted(c, 'read', refusing(placed)))).toContain(
      ': an index, where the refusal names no position',
    );
  });
});

/** The caller's refusal a read of all of `c`'s input throws, where it throws one. */
function handedOn(c: HubCase): CallerRefusal | undefined {
  if (c.input === undefined || c.octets !== undefined) return undefined;
  try {
    identifierFormat({
      ...optionsOf(c.options),
      readRefusal: CALLER_READ,
      writeRefusal: CALLER_WRITE,
    }).read(c.input);
  } catch (thrown) {
    return thrown instanceof CallerRefusal ? thrown : undefined;
  }
  return undefined;
}

/** What the reader finds in `c` where its caller's refusals are handed as `read` and `write` hand. */
function handedAs(
  c: HubCase,
  read: IdentifierReadRefusal,
  write: IdentifierWriteRefusal,
): readonly string[] {
  return judgedBy(
    {
      ...identifierAdapter(),
      formats: { identifier: { ...IDENTIFIER, more: handedBy(read, write) } },
    },
    c,
  );
}

/** A case refused for a syntax of a value the form made, of `EMPTY` or of another reason. */
const formed = (empty: boolean) => (c: HubCase) => {
  const handed = handedOn(c);
  return (
    handed?.handed.value !== undefined &&
    handed.refusal.kind === 'syntax' &&
    (handed.refusal.name === 'EMPTY') === empty
  );
};
/** A case refused for a syntax where the form left the text. */
const unformed = (c: HubCase) => {
  const handed = handedOn(c);
  return handed?.refusal.kind === 'syntax' && handed.handed.value === undefined;
};
const kindOf = (kind: string) => (c: HubCase) => handedOn(c)?.refusal.kind === kind;

type Read = IdentifierReadRefusal;
type Write = IdentifierWriteRefusal;
const syntaxRead = (
  hand: (...args: Parameters<Read['syntax']>) => Parameters<Read['syntax']>,
): Read => ({ ...CALLER_READ, syntax: (...args) => CALLER_READ.syntax(...hand(...args)) });
const syntaxWrite = (
  hand: (...args: Parameters<Write['syntax']>) => Parameters<Write['syntax']>,
): Write => ({ ...CALLER_WRITE, syntax: (...args) => CALLER_WRITE.syntax(...hand(...args)) });

describe.skipIf(HUB === undefined)("a caller's refusal handed other than the library hands", () => {
  // Each is a case the reader passes as the library answers. The caller's refusals are then
  // handed something else, and the case fails on it.
  it('fails a read handed no value where the form changed the text', () => {
    const c = first(formed(false));
    const read = syntaxRead((t, f, to, fm, r, i) => [t, f, to, fm, r, i, undefined, undefined]);
    expect(said(handedAs(c, read, CALLER_WRITE))).toContain(
      "read(a range of a string): a caller's syntax was handed the value none where the form changed",
    );
  });

  it('fails a write handed no value where the form changed the text', () => {
    const c = first(formed(false));
    const write = syntaxWrite((t, fm, r, i) => [t, fm, r, i, undefined, undefined]);
    const found = said(handedAs(c, CALLER_READ, write));
    expect(found).toContain("write: a caller's syntax was handed the value none where the form");
    expect(found).not.toContain('read(');
  });

  it('fails an EMPTY handed another index into the value the form emptied', () => {
    const c = first(formed(true));
    const read = syntaxRead((t, f, to, fm, r, i, v) => [t, f, to, fm, r, i, v, 1]);
    expect(said(handedAs(c, read, CALLER_WRITE))).toContain(
      "a caller's syntax was handed the index 1 into the value, not 0",
    );
  });

  it('fails a syntax handed another index into the value, or another value', () => {
    const c = first(formed(false));
    const moved = syntaxRead((t, f, to, fm, r, i, v, vi) => [t, f, to, fm, r, i, v, (vi ?? 0) + 1]);
    expect(said(handedAs(c, moved, CALLER_WRITE))).toMatch(
      /a caller's syntax was handed the index \d+ into the value, not \d+/u,
    );
    const other = syntaxWrite((t, fm, r, i, v, vi) => [t, fm, r, i, `${v ?? ''}x`, vi]);
    expect(said(handedAs(c, CALLER_READ, other))).toContain(", not the form's");
  });

  it('fails a syntax handed a value where the form left the text, or an index into none', () => {
    const c = first(unformed);
    const value = syntaxRead((t, f, to, fm, r, i) => [t, f, to, fm, r, i, t.slice(f, to), 0]);
    expect(said(handedAs(c, value, CALLER_WRITE))).toContain('where the form left the text');
    const index = syntaxWrite((t, fm, r, i) => [t, fm, r, i, undefined, 0]);
    expect(said(handedAs(c, CALLER_READ, index))).toContain('the index 0 into no value');
  });

  it('fails a syntax handed another text, another range or another format', () => {
    const c = first(unformed);
    const slice = syntaxRead((t, f, to, ...rest) => [t.slice(f, to), 0, to - f, ...rest]);
    expect(said(handedAs(c, slice, CALLER_WRITE))).toContain(
      "read(a range of a string): a caller's refusal was handed the text",
    );
    const range = syntaxRead((t, f, to, ...rest) => [t, f + 1, to, ...rest]);
    expect(said(handedAs(c, range, CALLER_WRITE))).toMatch(
      /a caller's refusal was handed \[\d+, \d+\), not \[\d+, \d+\)/u,
    );
    const standard = syntaxWrite((t, _fm, ...rest) => [t, STANDARD_IDENTIFIER_FORMAT, ...rest]);
    expect(said(handedAs(c, CALLER_READ, standard))).toContain(
      "write: a caller's refusal was handed another format than the one that refused",
    );
  });

  it('fails a length or a limit handed another text, another range or another format', () => {
    const other: IdentifierFormat = STANDARD_IDENTIFIER_FORMAT;
    const read: Read = {
      ...CALLER_READ,
      length: (t, f, to, _fm, ...rest) => CALLER_READ.length(`${t}x`, f, to, other, ...rest),
      limit: (t, f, to, fm, ...rest) => CALLER_READ.limit(t, f, to + 1, fm, ...rest),
    };
    const write: Write = {
      ...CALLER_WRITE,
      length: (_fm, ...rest) => CALLER_WRITE.length(other, ...rest),
      limit: (t, fm, ...rest) => CALLER_WRITE.limit(`${t}x`, fm, ...rest),
    };
    const length = said(handedAs(first(kindOf('constraint')), read, write));
    expect(length).toContain("read(string): a caller's refusal was handed the text");
    expect(length).toContain("read(string): a caller's refusal was handed another format");
    expect(length).toContain("write: a caller's refusal was handed another format");
    const limit = said(handedAs(first(kindOf('limit')), read, write));
    expect(limit).toMatch(/read\(string\): a caller's refusal was handed \[0, \d+\), not/u);
    expect(limit).toContain("write: a caller's refusal was handed the text");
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
