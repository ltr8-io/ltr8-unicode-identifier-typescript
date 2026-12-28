#!/usr/bin/env bash
#
# Fetches what this port reads of ltr8-unicode-identifier, the repository the ports of this library
# share, into the gitignored .references/hubs/ltr8-unicode-identifier/:
#
# - ucd/, the Unicode data files, byte for byte as unicode.org serves them, one directory for each
#   Unicode version. scripts/gen-identifier-tables.mjs generates the tables of src/ from them, and
#   test/ucd-tables.test.ts holds the tables to them.
# - conformance/cases/, the stated cases of the format of identifiers, written to version 3 of the
#   case format, which test/hub/identifier.test.ts asks this library through the shared reader,
#   test/hub/suite.ts. The reader looks for them at .references/hubs/<hub>/, as every TypeScript
#   port's does.
#
# It is pinned to a commit by its full SHA, never a branch or a tag: the data a table is generated
# from, and the cases this library is held to, change with a deliberate commit here and with nothing
# else.
#
# Idempotent: re-running fetches only what changed. Pass --force to fetch from scratch.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REF_DIR="$REPO_ROOT/.references"

HUB_REPO="https://github.com/ltr8-io/ltr8-unicode-identifier"
HUB_PIN="9e30c08eeffe4cefadcd5f778cd83600b3198955"

if [ "${1:-}" = "--force" ]; then
  echo "==> --force: removing $REF_DIR"
  rm -rf "$REF_DIR"
fi

mkdir -p "$REF_DIR"

# fetch_pinned <dir> <url> <commit> <subdirectory>...
# Shallow-fetches exactly one commit into a checkout at <dir> that holds each <subdirectory> alone:
# what else the repository holds is its own instructions, skills and tools, and a copy of them
# inside this tree would be read as this repository's.
fetch_pinned() {
  local dir="$1" url="$2" ref="$3"
  shift 3
  local path="$REF_DIR/$dir"
  mkdir -p "$(dirname "$path")"

  if [ ! -d "$path/.git" ]; then
    echo "==> cloning $dir"
    rm -rf "$path"
    git init --quiet "$path"
    git -C "$path" remote add origin "$url"
  fi
  # Set on every run: a checkout made when the list was shorter takes what it lacks.
  git -C "$path" sparse-checkout set --no-cone "$@"

  local head
  head="$(git -C "$path" rev-parse --verify --quiet HEAD || true)"
  if [ -n "$head" ] && [ "$head" = "$(git -C "$path" rev-parse --verify --quiet "$ref^{commit}" || true)" ]; then
    echo "==> $dir already at $ref"
  else
    echo "==> fetching $dir @ $ref"
    git -C "$path" fetch --depth 1 --quiet origin "$ref"
    git -C "$path" checkout --quiet --detach FETCH_HEAD
    echo "    $dir -> $(git -C "$path" rev-parse --short HEAD)"
  fi
  # The commit checked out, beside the cases, which test/hub/ holds to the pin its adapter states.
  git -C "$path" rev-parse HEAD >"$path/PIN"
}

fetch_pinned hubs/ltr8-unicode-identifier "$HUB_REPO" "$HUB_PIN" /ucd/ /conformance/cases/

echo
echo "References ready in .references/"
