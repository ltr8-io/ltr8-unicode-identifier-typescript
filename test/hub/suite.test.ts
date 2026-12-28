import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  answerText,
  breaks,
  capabilitiesOf,
  capabilityFaults,
  codePointIndex,
  codePointOfOctet,
  countsFaults,
  fileText,
  type Format,
  formatsOf,
  type HubCase,
  type Json,
  lengthBound,
  limitsOf,
  namesConstraint,
  octetCodePoints,
  type Readme,
  readSuite,
  tableOf,
  unaskedFaults,
  unrequiredFaults,
  utf8Index,
  versionOf,
} from './suite.js';

/** The shared reader's functions of the contract, by cases of no library's. */

const FORMAT: Format = {
  options: ['max_length', 'min_length', 'max_items', 'strict'],
  reasons: { END: true, EMPTY: false, RANGE: true },
  constraints: ['max_length', 'min_length', 'max_items'],
  textConstraints: ['min_length'],
  twoUnitLengths: ['max_length'],
  writes: false,
  writerReasons: ['YEAR', 'RANGE'],
  writerOptions: ['strict'],
};

const README: Readme = {
  version: 3,
  limits: [],
  lengthDefaults: [
    { formats: ['x'], with: [], default: 4, ceiling: 32 },
    { formats: ['x'], with: ['strict'], default: 8, ceiling: 64 },
  ],
  writerReasons: [],
  writerOptions: [],
  digitBounds: [],
  exactBounds: [],
  unbroken: [{ name: 'max_items', formats: ['x'] }],
  capabilities: new Map(),
};

/** A directory holding `files`, each a name and its text. */
function directoryOf(files: Readonly<Record<string, string>>): string {
  const directory = mkdtempSync(join(tmpdir(), 'ltr8-suite-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(directory, name), text);
  return directory;
}

/** The case as the reader reads it, or the fault it finds in it. */
function read(raw: Readonly<Record<string, Json>>, format: Format = FORMAT): HubCase | string {
  const directory = directoryOf({
    'f.json': fileText('f', 'It is a family.', [{ id: 'f.1', format: 'x', ...raw }]),
  });
  const file = readSuite(directory, { x: format }, README).files[0];
  return file?.cases[0] ?? file?.faults[0]?.fault.replace(/^f\.1: /u, '') ?? 'no case and no fault';
}

function refusalOf(raw: Readonly<Record<string, Json>>, format: Format = FORMAT): unknown {
  const c = read(raw, format);
  return typeof c === 'string' ? c : c.refused;
}

describe('the version of a suite', () => {
  it('is version 3, stated before the contract, and no other', () => {
    const line = 'The cases are written to version 3 of the case format.';
    expect(versionOf(`${line}\n`)).toBe(3);
    expect(versionOf(`<!-- common: begin -->\n${line}\n`)).toEqual({
      file: 'README.md',
      fault: 'states no version of the case format, and this reader reads version 3',
    });
    expect(versionOf(line.replace('3', '2'))).toEqual({
      file: 'README.md',
      fault: 'states version 2, and this reader reads version 3',
    });
    expect(versionOf(undefined)).toEqual({
      file: 'README.md',
      fault: 'there is none, and this reader reads version 3',
    });
  });
});

describe('a refusal of a case', () => {
  it('holds a count beside a constraint that bounds a length, and beside no other', () => {
    expect(refusalOf({ input: 'abcd', refused: { constraint: 'min_length', count: 4 } })).toEqual({
      constraint: 'min_length',
      count: 4,
    });
    expect(refusalOf({ input: 'abcd', refused: { constraint: 'min_length' } })).toBe(
      'its constraint min_length bounds a length, and the refusal holds no count',
    );
    expect(refusalOf({ input: 'a', refused: { constraint: 'max_items', count: 1 } })).toBe(
      'its refusal holds a count beside no constraint that bounds a length',
    );
    expect(refusalOf({ input: 'a', refused: { reason: 'END', index: 1, count: 1 } })).toBe(
      'its refusal holds a count beside no constraint that bounds a length',
    );
  });

  it('of a length that counts the value holds its count whatever the text', () => {
    // Here `max_length` counts the value, and its text of 2 is within the default of 4.
    const ofValue: Format = { ...FORMAT, twoUnitLengths: [] };
    expect(
      refusalOf({ input: 'ab', refused: { constraint: 'max_length', count: 5 } }, ofValue),
    ).toEqual({ constraint: 'max_length', count: 5 });
  });

  it('of a length of two units holds a count exactly where the text breaks its bound', () => {
    // The default `max_length` is 4, and 8 where the case sets `strict`.
    expect(refusalOf({ input: 'abcde', refused: { constraint: 'max_length', count: 5 } })).toEqual({
      constraint: 'max_length',
      count: 5,
    });
    expect(refusalOf({ input: 'abc', refused: { constraint: 'max_length' } })).toEqual({
      constraint: 'max_length',
    });
    expect(refusalOf({ input: 'abc', refused: { constraint: 'max_length', count: 3 } })).toBe(
      'its max_length is of two units, its text within the bound, and it holds a count',
    );
    expect(refusalOf({ input: 'abcde', refused: { constraint: 'max_length' } })).toBe(
      'its constraint max_length bounds a length, and the refusal holds no count',
    );
    expect(
      refusalOf({
        options: { strict: true },
        input: 'abcde',
        refused: { constraint: 'max_length' },
      }),
    ).toEqual({ constraint: 'max_length' });
    // Of octets, each maximal subpart of an ill-formed sequence counts one: `ed a0 80` is three.
    expect(refusalOf({ octets: 'eda080', refused: { constraint: 'max_length' } })).toEqual({
      constraint: 'max_length',
    });
    expect(refusalOf({ octets: 'eda080eda080', refused: { constraint: 'max_length' } })).toBe(
      'its constraint max_length bounds a length, and the refusal holds no count',
    );
    // A write's refusal for such a length always holds one.
    expect(refusalOf({ value: 'a', refused: { constraint: 'max_length' } })).toBe(
      'its constraint max_length bounds a length, and the refusal holds no count',
    );
  });

  it("of a value is a constraint, a read's reason or a writer's, with no index", () => {
    expect(refusalOf({ value: 'a', refused: { reason: 'YEAR' } })).toEqual({ reason: 'YEAR' });
    expect(refusalOf({ value: 'a', refused: { reason: 'END' } })).toEqual({ reason: 'END' });
    expect(refusalOf({ value: 'a', refused: { reason: 'END', index: 0 } })).toBe(
      'refuses a value at an index, and a value has no position',
    );
    expect(refusalOf({ input: 'a', refused: { reason: 'YEAR' } })).toBe(
      "its reason YEAR is a writer's alone, beside a text read",
    );
    expect(refusalOf({ value: 'a', refused: { constraint: 'max_items' } })).toBe(
      'holds a value refused for max_items, which the README says no write breaks',
    );
  });

  it('names a position exactly where its reason does, within its text', () => {
    expect(refusalOf({ input: '', refused: { reason: 'EMPTY' } })).toEqual({ reason: 'EMPTY' });
    expect(refusalOf({ input: '', refused: { reason: 'EMPTY', index: 0 } })).toBe(
      'its reason EMPTY names no position, and it states an index',
    );
    expect(refusalOf({ input: 'a', refused: { reason: 'END' } })).toBe(
      'its reason END names a position, and it states no index',
    );
    expect(refusalOf({ input: 'a\u{1F600}', refused: { reason: 'END', index: 2 } })).toEqual({
      reason: 'END',
      index: 2,
    });
    expect(refusalOf({ input: 'a\u{1F600}', refused: { reason: 'END', index: 3 } })).toBe(
      'its index 3 is past the end of its text, of length 2',
    );
    expect(refusalOf({ octets: 'ff', refused: { reason: 'END', index: 1 } })).toEqual({
      reason: 'END',
      index: 1,
    });
    expect(refusalOf({ octets: 'ff', refused: { reason: 'END', index: 2 } })).toBe(
      'its index 2 is past the end of its text, of length 1',
    );
  });
});

describe('a format answered by its text alone, or only whether', () => {
  it('holds no written and no value, and answers a boolean', () => {
    const byText: Format = { ...FORMAT, writesByText: true };
    expect(read({ input: 'a', accepted: 'a', written: 'a' }, byText)).toBe(
      'holds written, and x is written by its text alone',
    );
    expect(read({ value: 'a', written: 'a' }, byText)).toBe(
      'holds a value, and x is written by its text alone',
    );
    const whether: Format = { ...FORMAT, answersWhether: true };
    expect(read({ input: 'a', accepted: 'a' }, whether)).toBe(
      'its accepted is no boolean, and x answers only whether',
    );
    expect(read({ input: 'a', refused: { reason: 'END', index: 0 } }, whether)).toBe(
      'holds a text refused, and x answers only whether a text is of it',
    );
  });
});

describe('a file of a suite', () => {
  const lines = fileText('f', 'It is a family.', [
    { id: 'f.1', format: 'x', input: 'a', accepted: 'a' },
  ]);
  const faults = (text: string): readonly string[] =>
    readSuite(directoryOf({ 'f.json': text }), { x: FORMAT }, README).files[0]?.faults.map(
      (f) => f.fault,
    ) ?? [];

  it('is laid out as the contract fixes, and no other way', () => {
    expect(faults(lines)).toEqual([]);
    expect(faults(lines.replace('"input": "a"', '"input":  "a"'))[0]).toMatch(/^is not laid out/u);
    expect(
      faults(lines.replace('"format": "x", "input": "a"', '"input": "a", "format": "x"'))[0],
    ).toMatch(/^is not laid out/u);
    expect(faults(lines.replace('"a"}', '"\u00e9"}'))[0]).toEqual(
      expect.stringMatching(/^byte [0-9]+ is 0xc3, neither printable ASCII nor a line feed$/u),
    );
  });

  it('holds each id once in the whole suite, and of its own family', () => {
    const twice = fileText('f', 'It is a family.', [
      { id: 'f.1', format: 'x', input: 'a', accepted: 'a' },
      { id: 'f.1', format: 'x', input: 'b', accepted: 'b' },
      { id: 'g.1', format: 'x', input: 'c', accepted: 'c' },
    ]);
    expect(faults(twice)).toEqual([
      'f.1: the id is also in f.json',
      'g.1: its id "g.1" is not f.NAME',
    ]);
  });

  it('is a regular file, and a suite holds at least one with a case', () => {
    const directory = directoryOf({ 'f.json': lines });
    mkdirSync(join(directory, 'd.json'));
    symlinkSync(join(directory, 'f.json'), join(directory, 'l.json'));
    const suite = readSuite(directory, { x: FORMAT }, README);
    expect(suite.files.map((f) => f.name)).toEqual(['f.json']);
    expect(suite.faults.map((f) => f.fault)).toEqual([
      'is named as a file of the suite and is no regular file',
      'is named as a file of the suite and is no regular file',
    ]);
    expect(readSuite(directoryOf({}), { x: FORMAT }, README).faults[0]?.fault).toBe(
      'the suite holds no .json file',
    );
    const empty = directoryOf({ 'f.json': fileText('f', 'It is a family.', []) });
    expect(readSuite(empty, { x: FORMAT }, README).faults[0]?.fault).toBe(
      'no file of the suite holds a case',
    );
  });
});

describe('the README outside the contract', () => {
  const readme = [
    "## The writer's reasons",
    '',
    '| Reason | Of | What is wrong |',
    '|---|---|---|',
    '| `YEAR` | `x`, `y` | a year past `9999` |',
    '',
    '## The limits',
    '',
    'No refusal of this library is a limit.',
    '',
    '| `max_length` of | Default | Ceiling |',
    '|---|---:|---:|',
    '| `x` | 64 | 512 |',
    '| `x` with `strict` | 1,024 | 8,192 |',
    '',
  ].join('\n');

  it('is its tables, each cell its names, or none where it says so', () => {
    expect(tableOf(readme, "The writer's reasons")).toEqual([[['YEAR'], ['x', 'y'], ['9999']]]);
    expect(tableOf('## A\n\nNone.\n', 'A', 'None.')).toEqual([]);
    expect(tableOf('## B\n', 'A', undefined, true)).toEqual([]);
    expect(tableOf('## B\n', 'A')).toEqual({ file: 'README.md', fault: 'has no section A' });
  });

  it("holds each `max_length`'s default, with the options of its row, and its ceiling eight times", () => {
    expect(limitsOf(readme)).toEqual({
      limits: [],
      lengthDefaults: [
        { formats: ['x'], with: [], default: 64, ceiling: 512 },
        { formats: ['x'], with: ['strict'], default: 1024, ceiling: 8192 },
      ],
    });
    expect(limitsOf(readme.replace('8,192', '8,000'))).toEqual({
      file: 'README.md',
      fault: 'a ceiling of max_length is not eight times | `x` with `strict` | 1,024 | 8,000 |',
    });
  });

  it('gives a length its default by the row whose options the case sets', () => {
    expect(lengthBound(README, 'x', undefined, 'max_length')).toBe(4);
    expect(lengthBound(README, 'x', { strict: true }, 'max_length')).toBe(8);
    expect(lengthBound(README, 'x', { max_length: 2 }, 'max_length')).toBe(2);
    expect(lengthBound(README, 'x', undefined, 'min_length')).toBeUndefined();
    expect(breaks('min_length', 2, 1)).toBe(true);
    expect(breaks('max_length', 2, 2)).toBe(false);
    expect(breaks('length', 2, 3)).toBe(true);
    expect(breaks('length', 2, 1)).toBe(true);
    expect(breaks('length', 2, 2)).toBe(false);
  });

  it("gives each format the writer's reasons and options its rows name", () => {
    const formats = formatsOf(
      { x: FORMAT },
      { ...README, writerReasons: [{ name: 'YEAR', formats: ['x'] }], writerOptions: [] },
    );
    expect(formats.x?.writerReasons).toEqual(['YEAR']);
    expect(formats.x?.writerOptions).toEqual([]);
  });
});

describe('the capabilities a case marks', () => {
  const marks = (raw: Readonly<Record<string, Json>>) => {
    const c = read(raw);
    return typeof c === 'string' ? [c] : capabilitiesOf(c, FORMAT, { own: (o) => o.id === 'f.1' });
  };

  it("are a writer's reason of a value alone, and not a read's", () => {
    expect(marks({ value: 'a', refused: { reason: 'YEAR' } })).toEqual([
      'YEAR',
      'write_reasons',
      'own',
    ]);
    expect(marks({ value: 'a', refused: { reason: 'END' } })).toEqual(['write_reasons', 'own']);
    expect(marks({ input: 'a', refused: { reason: 'RANGE', index: 0 } })).toEqual(['own']);
  });

  it("are write_options of a value holding an option no writer's, octets and lone surrogates", () => {
    expect(marks({ options: { strict: true }, value: 'a', written: 'a' })).toEqual(['own']);
    expect(marks({ options: { max_items: 1 }, value: 'a', written: 'a' })).toEqual([
      'write_options',
      'own',
    ]);
    expect(marks({ octets: 'ff', refused: { reason: 'END', index: 0 } })).toEqual([
      'octets',
      'own',
    ]);
    expect(marks({ input: [0xd800], refused: { reason: 'END', index: 0 } })).toEqual([
      'lone_surrogates',
      'own',
    ]);
    expect(marks({ input: 'abcde', refused: { constraint: 'max_length', count: 5 } })).toEqual([
      'count',
      'own',
    ]);
    // A read's refusal for a length of two units that holds no count marks nothing.
    expect(marks({ input: 'abc', refused: { constraint: 'max_length' } })).toEqual(['own']);
  });

  it("are the README's table of them, both ways", () => {
    const listed = new Map([
      ['count', 2],
      ['write_reasons', 0],
    ]);
    expect(capabilityFaults(listed, new Map([['count', 2]]))).toEqual([]);
    expect(capabilityFaults(listed, new Map([['count', 1]]))).toEqual([
      {
        file: 'README.md',
        fault: 'its capabilities say count marks 2 cases, and the reader marks 1',
      },
    ]);
    expect(capabilityFaults(listed, new Map([['octets', 1]]))).toContainEqual({
      file: 'README.md',
      fault: 'its capabilities have no row of octets, and the reader marks 1',
    });
  });
});

describe('the figures of a run', () => {
  const counts = { run: 2, skipped: { octets: 1 }, asked: { read: 3 } };
  it('are no fault where each is the one stated', () => {
    expect(
      countsFaults(counts, { run: 2, skipped: { octets: 1 }, asked: new Map([['read', 3]]) }),
    ).toEqual([]);
  });
  it('fault a case more run, a skip more, and an entry point asked more or not stated', () => {
    expect(
      countsFaults(counts, {
        run: 3,
        skipped: { octets: 2 },
        asked: new Map([
          ['read', 4],
          ['write', 1],
        ]),
      }),
    ).toEqual([
      '3 cases run, where the adapter states 2',
      'octets took 2 cases, where the adapter states 1',
      'read asked 4 times, where the adapter states 3',
      'write asked 1 times, where the adapter states 0',
    ]);
  });
});

describe('an index and a length', () => {
  it('count code points, and octets of UTF-8, exactly', () => {
    const text = 'a\u{1F600}b';
    expect(codePointIndex(text, 3)).toBe(2);
    expect(() => codePointIndex(text, 2)).toThrow(RangeError);
    expect(() => codePointIndex(text, 5)).toThrow(RangeError);
    expect(() => codePointIndex(text, -1)).toThrow(RangeError);
    expect(utf8Index(text, 2)).toBe(5);
    expect(codePointOfOctet(text, 5)).toBe(2);
    expect(() => codePointOfOctet(text, 3)).toThrow(RangeError);
    expect(octetCodePoints(new Uint8Array([0xe2, 0x82]))).toBe(1);
    expect(octetCodePoints(new Uint8Array([0xed, 0xa0, 0x80]))).toBe(3);
  });
  it('and a constraint, are named in the port casing', () => {
    expect(namesConstraint('ALLOW_IDN', 'allow_idn')).toBe(true);
    expect(namesConstraint('allowIdn', 'allow_idn')).toBe(true);
    expect(namesConstraint('Allow_Idn', 'allow_idn')).toBe(false);
  });
  it('are stated, with a bigint, as its digits and n', () => {
    expect(answerText({ bound: 2n ** 64n })).toBe('{"bound":"18446744073709551616n"}');
    expect(answerText(undefined)).toBe('undefined');
  });
});

describe('the tally of a case', () => {
  it('faults an entry point the shape asks and the judge did not, and one it asked and the shape does not', () => {
    const asked = new Map([
      ['read', 1],
      ['write', 2],
      ['read again, nothing read', 1],
    ]);
    expect(unaskedFaults(['read', 'isValid'], asked)).toEqual([
      'fault of the judge: it asked no isValid',
    ]);
    expect(unrequiredFaults(['read', 'isValid'], asked)).toEqual([
      "fault of the judge: it asked write, which the case's shape does not ask",
    ]);
  });
});
