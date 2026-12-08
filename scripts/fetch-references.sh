#!/usr/bin/env bash
#
# Fetches the Java library this one is written against into the gitignored .references/
# directory, for the Unicode data files it carries: byte for byte as unicode.org serves them, one
# directory for each Unicode version. scripts/gen-identifier-tables.mjs generates the tables of
# src/ from them, and test/ucd-tables.test.ts holds the tables to them.
#
# It is pinned to a commit, never a branch: the data a table is generated from changes with a
# deliberate commit here and with nothing else.
#
# Idempotent: re-running fetches only what changed. Pass --force to fetch from scratch.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REF_DIR="$REPO_ROOT/.references"

IDENTIFIER_REPO="https://github.com/ltr8-io/ltr8-unicode-identifier-java"
# v1.0.0.
IDENTIFIER_PIN="97aa38941dfb0418c31bb6faafe413df1a64e4e5"

if [ "${1:-}" = "--force" ]; then
  echo "==> --force: removing $REF_DIR"
  rm -rf "$REF_DIR"
fi

mkdir -p "$REF_DIR"

# fetch_pinned <dir> <url> <commit>
# Shallow-fetches exactly one commit into a checkout at <dir>.
fetch_pinned() {
  local dir="$1" url="$2" ref="$3"
  local path="$REF_DIR/$dir"

  if [ ! -d "$path/.git" ]; then
    echo "==> cloning $dir"
    rm -rf "$path"
    git init --quiet "$path"
    git -C "$path" remote add origin "$url"
  fi

  local head
  head="$(git -C "$path" rev-parse --verify --quiet HEAD || true)"
  if [ -n "$head" ] && [ "$head" = "$(git -C "$path" rev-parse --verify --quiet "$ref^{commit}" || true)" ]; then
    echo "==> $dir already at $ref"
    return
  fi

  echo "==> fetching $dir @ $ref"
  git -C "$path" fetch --depth 1 --quiet origin "$ref"
  git -C "$path" checkout --quiet --detach FETCH_HEAD
  echo "    $dir -> $(git -C "$path" rev-parse --short HEAD)"
}

fetch_pinned ltr8-unicode-identifier-java "$IDENTIFIER_REPO" "$IDENTIFIER_PIN"

echo
echo "References ready in .references/"
