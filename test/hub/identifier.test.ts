import { describe, expect, it } from 'vitest';

import {
  IDENTIFIER_CAPABILITIES,
  IDENTIFIER_FORMATS,
  judgeIdentifier,
  LACKS,
  LACKS_HERE,
} from './identifier.judge.js';
import { hubCases, reportText, runSuite, suiteLimits } from './suite.js';

/**
 * The hub's stated cases, every one this port can be asked. A suite that is not fetched, or is of
 * another commit than the pin, fails: {@link hubCases} throws.
 */

const HUB = 'ltr8-unicode-identifier';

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
    const [run, skipped] = LACKS_HERE === LACKS ? [1553, 257] : [1446, 364];
    expect({ files: report.files, run: report.run, skipped: report.skipped }, said).toEqual({
      files: 14,
      run,
      skipped,
    });
  });
});

/**
 * The README's list of limits, mapped onto this library's kinds of refusal: it has no limit kind,
 * so the list is empty, and no case is refused for a limit.
 */
describe("the hub's limits", () => {
  it('are none, so no case is refused for one', () => {
    expect(suiteLimits(hubCases(HUB))).toEqual([]);
  });
});
