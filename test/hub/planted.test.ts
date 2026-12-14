import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import {
  IDENTIFIER_CAPABILITIES,
  IDENTIFIER_FORMATS,
  JOINERS_CAPABILITY,
  judgeIdentifier,
  LACKS,
  LACKS_HERE,
  LACKS_ON_15_0,
} from './identifier.judge.js';
import {
  capabilitiesOf,
  type Declarations,
  type Failure,
  fileText,
  type HubCase,
  hubCases,
  judgeFile,
  type Json,
  readSuite,
  type Refusal,
  type Report,
  runSuite,
} from './suite.js';

/**
 * The reader can fail. A judge that passed a wrong answer would pass a wrong library, so each case
 * is judged with its answer altered, and each is refused; a wrong answer planted in a copy of the
 * suite fails its case and no other; and a suite that is not there, or not the pin's, is an error.
 */

const HUB = 'ltr8-unicode-identifier';
const directories: string[] = [];

function temporary(): string {
  const directory = mkdtempSync(join(tmpdir(), 'ltr8-identifier-planted-'));
  directories.push(directory);
  return directory;
}

afterAll(() => {
  for (const directory of directories) rmSync(directory, { recursive: true, force: true });
});

function run(directory: string, lacks: Declarations = LACKS_HERE): Report {
  return runSuite(directory, IDENTIFIER_FORMATS, judgeIdentifier, lacks, IDENTIFIER_CAPABILITIES);
}

/** An accepted value, which the format has as a text. */
function textOf(accepted: Json | undefined): string {
  if (typeof accepted !== 'string') throw new TypeError('the accepted value is no text');
  return accepted;
}

/** The case with each other answer near its own: every one is wrong, since a case has one answer. */
function altered(c: HubCase): readonly HubCase[] {
  const { refused, accepted, ...asked } = c;
  const refusing = (other: Refusal): HubCase => ({ ...asked, refused: other });
  const accepting = (value: string): HubCase => ({ ...asked, accepted: value });
  const empty = { reason: 'EMPTY', index: 0 };
  if (refused === undefined) {
    return [
      accepting(`${textOf(accepted)}a`),
      refusing(empty),
      refusing({ constraint: 'max_length' }),
      refusing({ options: true }),
    ];
  }
  const text = c.input ?? '';
  if (refused.options === true) return [{ ...asked, input: 'a', accepted: 'a' }];
  if (refused.constraint !== undefined) {
    const constraint = refused.constraint === 'min_length' ? 'max_length' : 'min_length';
    return [refusing({ constraint }), refusing(empty), accepting(text)];
  }
  const { reason = '', index = 0, value } = refused;
  const of = value === undefined ? {} : { value };
  const other =
    reason === 'NOT_IDENTIFIER_CHARACTER' ? 'MEDIAL_AT_END' : 'NOT_IDENTIFIER_CHARACTER';
  return [
    refusing({ reason: other, index, ...of }),
    refusing({ reason, index: index + 1, ...of }),
    refusing({ reason, index, value: `${value ?? text}a` }),
    refusing({ reason, index, ...(value === undefined ? { value: text } : {}) }),
    refusing({ constraint: 'max_length' }),
    accepting(text),
  ];
}

describe('a wrong answer', () => {
  it('fails its case, whichever case it is', () => {
    const held: string[] = [];
    let judged = 0;
    for (const file of readSuite(hubCases(HUB), IDENTIFIER_FORMATS).files) {
      const asked = file.cases.filter(
        (c) => !capabilitiesOf(c, IDENTIFIER_CAPABILITIES).some((mark) => mark in LACKS_HERE),
      );
      const wrong = asked.flatMap(altered);
      const failed = judgeFile({ ...file, cases: wrong }, judgeIdentifier);
      judged += wrong.length;
      if (failed.length < wrong.length) {
        const ids = new Set(failed.map((f) => f.id));
        held.push(
          `${file.name}: ${String(wrong.length - failed.length)} wrong answers hold`,
          ...asked.filter((c) => !ids.has(c.id)).map((c) => `${c.id}: every one holds`),
        );
      }
    }
    expect(held).toEqual([]);
    expect(judged).toBeGreaterThan(3 * 1318);
  });

  it('is one that takes a name that is none for a refusal of the options', () => {
    const named = (options: Readonly<Record<string, Json>>): readonly Failure[] =>
      judgeFile(
        {
          name: 'x.json',
          cases: [{ id: 'x.1', format: 'identifier', options, refused: { options: true } }],
          faults: [],
        },
        judgeIdentifier,
      );
    expect(named({ start_base: 'NONE', continue_base: 'NONE' })).toEqual([]);
    for (const option of ['start_base', 'continue_base', 'normalization']) {
      expect(named({ [option]: 'FOO' }), option).toHaveLength(1);
    }
  });

  it('planted in a copy of the suite fails its case and no other', () => {
    const directory = temporary();
    cpSync(hubCases(HUB), directory, { recursive: true });
    const whole = run(directory);
    const path = join(directory, 'shapes.json');
    const file = JSON.parse(readFileSync(path, 'utf8')) as {
      readonly family: string;
      readonly about: string;
      readonly cases: readonly { readonly id: string; readonly [key: string]: Json }[];
    };
    const planted = file.cases.find((c) => 'accepted' in c);
    const cases = file.cases.map((c) =>
      c === planted ? { ...c, accepted: `${textOf(c.accepted)}a` } : c,
    );
    writeFileSync(path, fileText(file.family, file.about, cases));
    const report = run(directory);
    expect(report.faults).toEqual([]);
    expect(report.failures.map((f) => f.id)).toEqual([planted?.id]);
    expect(report.run).toBe(whole.run);
    expect(report.passed).toBe(whole.passed - 1);
  });
});

describe('a suite that is not the one pinned', () => {
  it('is an error where it is absent, and where it is of another commit', () => {
    const root = temporary();
    const pin = 'a'.repeat(40);
    mkdirSync(join(root, 'scripts'));
    writeFileSync(join(root, 'scripts', 'fetch-references.sh'), `UCD_PIN="${pin}"\n`);
    expect(() => hubCases(HUB, root)).toThrow(/is not at .*: run scripts\/fetch-references\.sh/u);
    const checkout = join(root, '.references', HUB);
    mkdirSync(join(checkout, 'conformance', 'cases'), { recursive: true });
    mkdirSync(join(checkout, '.git'));
    writeFileSync(join(checkout, '.git', 'HEAD'), `${'b'.repeat(40)}\n`);
    expect(() => hubCases(HUB, root)).toThrow(/is of b{40}, and the pin is a{40}: run/u);
    writeFileSync(join(checkout, '.git', 'HEAD'), `${pin}\n`);
    expect(hubCases(HUB, root)).toBe(join(checkout, 'conformance', 'cases'));
  });
});

describe('the capabilities', () => {
  // No Node that runs the tests carries Unicode 15.0, so what is declared there is asked here.
  it('mark 113 cases of octets, and 107 more of joiners on a host of Unicode 15.0', () => {
    const suite = hubCases(HUB);
    const later = run(suite, LACKS);
    expect([later.run, later.skipped, later.idle]).toEqual([1425, 113, []]);
    const oldest = run(suite, LACKS_ON_15_0);
    expect([oldest.run, oldest.skipped, oldest.idle]).toEqual([1318, 220, []]);
    expect(oldest.failures).toEqual([]);
    const joiners = run(suite, { [JOINERS_CAPABILITY]: 'alone' });
    expect(joiners.skipped).toBe(107);
  });
});
