#!/usr/bin/env bash
# Packs the library, installs the archive into a throwaway project, and loads it as an ES module
# and as CommonJS. The tests run against src/, so nothing else finds an exports map wired wrong or
# a file the archive leaves out.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cd "$ROOT"
# Packing builds first, and what the build prints shares stdout with the name npm prints, so the
# archive is found in the directory and not read from the output.
npm pack --silent --pack-destination "$WORK" >/dev/null

cd "$WORK"
npm init --yes >/dev/null
npm install --silent --no-audit --no-fund ./*.tgz

echo "==> the family alone"
# The archive installs itself and @ltr8/unicode-units, its one dependency, and nothing else.
test "$(ls node_modules | grep -v '^\.' | tr '\n' ' ')" = "@ltr8 " &&
  test "$(ls node_modules/@ltr8 | tr '\n' ' ')" = "unicode-identifier unicode-units " || {
  echo "smoke: the archive installed more than itself and @ltr8/unicode-units" >&2
  ls -R node_modules | head -20 >&2
  exit 1
}

cat > check.mjs <<'EOF'
import {
  UNICODE_VERSIONS,
  STANDARD_IDENTIFIER_FORMAT,
  identifierFormat,
  identifierProfile,
  identifierViolation,
  normalize,
  unicodeOf,
  unicodeRuntime,
} from '@ltr8/unicode-identifier';
import { createRequire } from 'node:module';

const names = identifierProfile({ startAdd: '_', normalization: 'NFKC_CASEFOLD' });
if (identifierViolation(names, 'total_count') !== undefined) throw new Error('ESM: a name refused');
const refused = identifierViolation(names, '2nd_place');
if (refused?.rule !== 'NOT_START_CHARACTER' || refused.index !== 0 || refused.codePoint !== 0x32) {
  throw new Error('ESM: wrong refusal');
}
if (identifierFormat({ profile: names }).read('Total') !== 'total') throw new Error('ESM: wrong value');
if (STANDARD_IDENTIFIER_FORMAT.read('[caf\u0065\u0301]', 1, 6) !== 'caf\u00e9') throw new Error('ESM: wrong range');
if (normalize('NFKC_CASEFOLD', 'Total') !== 'total') throw new Error('ESM: wrong fold');
if (!UNICODE_VERSIONS.includes(unicodeRuntime().version)) throw new Error('ESM: no host version');
// Every carried version's tables decode: a Latin word and its Cyrillic look-alike collide.
for (const version of UNICODE_VERSIONS) {
  if (!unicodeOf(version).confusable('admin', 'аdmin')) {
    throw new Error(`ESM: ${version} tells admin from its look-alike`);
  }
}

const cjs = createRequire(import.meta.url)('@ltr8/unicode-identifier');
if (cjs.unicodeLatest().restrictionLevel('café') !== 'SINGLE_SCRIPT') {
  throw new Error('CommonJS: wrong level');
}
if (!cjs.isXidStart(0x61) || cjs.isXidStart(0x31)) throw new Error('CommonJS: wrong property');
if (cjs.STANDARD_IDENTIFIER_FORMAT.write('total') !== 'total') throw new Error('CommonJS: wrong write');
EOF
echo "==> loads as an ES module and as CommonJS"
node check.mjs

echo "==> carries its licence and notices"
test -f node_modules/@ltr8/unicode-identifier/LICENSE
test -f node_modules/@ltr8/unicode-identifier/NOTICE
test -f node_modules/@ltr8/unicode-identifier/LICENSE-unicode.txt

echo "smoke: OK"
