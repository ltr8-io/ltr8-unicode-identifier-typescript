#!/usr/bin/env node
/**
 * Checks the generated tables of src/ against what they are generated from.
 *
 * `src/version-tables.ts`, `src/joining-tables.ts` and `src/script-tables.ts` hold what no host
 * answers, and are generated from the Unicode data files of `.references/`. The files are the
 * same everywhere, so the tables are regenerated on every host and must come out as committed:
 * this catches a table edited by hand and a table left stale after the generator changed.
 *
 * Exits non-zero on a difference, and when the data files are absent: a check that passed
 * without them would say nothing.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['src/version-tables.ts', 'src/joining-tables.ts', 'src/script-tables.ts'];
const GENERATOR = 'scripts/gen-identifier-tables.mjs';
const READS = '.references/hubs/ltr8-unicode-identifier/ucd';

if (!existsSync(join(REPO_ROOT, READS))) {
  console.error(`${READS} is absent. Run ./scripts/fetch-references.sh first.`);
  process.exit(1);
}

const committed = FILES.map((file) => readFileSync(join(REPO_ROOT, file), 'utf8'));
execFileSync(process.execPath, [join(REPO_ROOT, GENERATOR)], { stdio: 'inherit' });

const stale = FILES.filter(
  (file, i) => readFileSync(join(REPO_ROOT, file), 'utf8') !== committed[i],
);
if (stale.length > 0) {
  // The committed tables are put back, so that a failed check leaves the tree as it found it.
  FILES.forEach((file, i) => {
    writeFileSync(join(REPO_ROOT, file), committed[i] ?? '');
  });
  console.error('These tables are not what the generator writes from the data files:');
  for (const file of stale) console.error(`  ${file}`);
  console.error('\nRegenerate them with `npm run gen:tables` and commit the result.');
  process.exit(1);
}

console.log('Tables are current.');
