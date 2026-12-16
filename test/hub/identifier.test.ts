import { describe, expect, it } from 'vitest';

import {
  HUB,
  IDENTIFIER_CAPABILITIES,
  IDENTIFIER_FORMATS,
  judgeIdentifier,
  LACKS,
  LACKS_HERE,
  listedLimits,
  PORT_LIMITS,
} from './identifier.judge.js';
import { hubCases, reportText, runSuite } from './suite.js';

/**
 * The hub's stated cases, every one this port can be asked. A suite that is not fetched, or is of
 * another commit than the pin, fails: {@link hubCases} throws.
 */

describe("the hub's stated cases", () => {
  it('hold, every one that this port does not declare it cannot be asked', () => {
    const report = runSuite(
      hubCases(HUB),
      IDENTIFIER_FORMATS,
      judgeIdentifier,
      LACKS_HERE,
      IDENTIFIER_CAPABILITIES,
    );
    const said = reportText(HUB, report);
    console.log(said);
    expect(report.faults, said).toEqual([]);
    expect(report.idle, said).toEqual([]);
    expect(report.failures, said).toEqual([]);
    // What the suite at the pin comes to, so that a case lost on the way to the judge fails. These
    // change with the pin.
    const [run, skipped] = LACKS_HERE === LACKS ? [1915, 296] : [1805, 406];
    expect({ files: report.files, run: report.run, skipped: report.skipped }, said).toEqual({
      files: 16,
      run,
      skipped,
    });
  });
});

/**
 * The README's list of limits, which the judge maps onto this library's limit kind: every case
 * refused for a listed limit is answered by an `IdentifierLimitError` and an
 * `IdentifierLimitRefusal` of that limit, and by no other kind.
 */
describe("the hub's limits", () => {
  it("are this port's limits, and no other", () => {
    const listed = listedLimits();
    expect(listed).toEqual([
      { refusal: 'INPUT_LENGTH', reads: ['identifier'] },
      { refusal: 'MARKS_IN_A_ROW', reads: ['identifier'] },
    ]);
    expect(listed.map((row) => row.refusal).sort()).toEqual(Object.keys(PORT_LIMITS).sort());
    // Each is a reason or a constraint that a case of each format it reads may state.
    for (const { refusal, reads } of listed) {
      for (const format of reads) {
        const stated = IDENTIFIER_FORMATS[format];
        expect(stated, format).toBeDefined();
        expect(
          refusal in (stated?.reasons ?? {}) || stated?.constraints.includes(refusal) === true,
          `${refusal} of ${format}`,
        ).toBe(true);
      }
    }
  });
});
