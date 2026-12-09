---
name: shipit
description:
  Take finished code work in this repo from working tree to an open, CI-green pull request - the
  pre-PR checklist (the CI job's steps on the local Node, a fix's test shown to fail, comments,
  README, CLAUDE.md), then the hub issue, branch, commit, PR, and a CI result verified against the
  HEAD commit. Use when the user says "ship it", "same flow", "issue, branch, PR", or asks to open
  a PR for a change touching sources, tests, scripts or the build.
---

# Ship a change

The flow for **code work**: anything touching `src/`, `test/`, `scripts/`, the workflows or the
build. A small doc-only tidy (`README.md`, `CLAUDE.md`, `CONTRIBUTING.md`) skips all of it: commit
directly on `main` when asked to commit.

It is the hub's flow (`../ltr8-unicode-identifier/.claude/skills/shipit`), with this repository's
checks and with the issue at the hub.

Two stops are built in, and neither is optional:

- **Stop before each commit.** Report what was verified and wait for the word. An earlier "commit"
  covered the earlier commit.
- **Stop at the open PR.** Green CI is the moment to report and stop, never the signal to merge. A
  merge needs the user's instruction _for that PR_; previous merges, a plan you narrated, or
  "waiting on CI" authorise nothing. Write "ready to merge on your word", not "I'll merge when CI
  passes".

## 1. Before the commit

Run these and report the results; fix what fails.

1. **The CI job, every step and in its order** (`CLAUDE.md`, Build): the fetch script, `npm ci` and
   never a fresh resolve, typecheck, lint, format, `check:tables`, the tests, the build,
   `check:package`, the smoke test. Count the tests that ran from the test run's summary. Say which
   Node ran them and which Unicode version it carries (`node -p process.versions.unicode`): the
   tests judge the host's data, and CI runs the Nodes this machine lacks. `test/ucd-tables.test.ts`
   skips without `.references/`, so a run without the fetch proves no table.
2. **A fix's test fails without the fix.** Undo the source change in the working tree, rerun the new
   test, watch it fail, restore. Say in the report that you did. A test that passes either way
   guards nothing.
3. **Comments in every edited file say why, never what**: the ones the edit made untrue or
   unnecessary are deleted, and none was added to describe the change (`CLAUDE.md`, Conventions). No
   literal invisible character was added.
4. **`README.md` says what the library now does.** A change a caller can see changes the README in
   the same commit: the surface, the refusals, the versions carried, and where this differs from the
   Java.
5. **`CLAUDE.md`'s invariants are updated only if an invariant changed**, and each still names the
   test that holds it.
6. **A change to a table, the generator or the pin regenerates.** `npm run gen:tables` leaves `git
status` clean, the generated files being committed; a generated file is never edited by hand.
7. **A change to the surface is a change for its consumers.** `test/surface.test.ts` lists the
   exports and the members exactly. Until a version is published the names are free to change, and a
   rename is reported with the consumers known to import it, for the owner to have mirrored there.
8. **The answers are still the other ports'**, where the change touches one the ports share. The
   comparison of the ports is the hub's (`conformance/run.sh` there), run by the manager on hosts
   of one Unicode version: ask the manager for it, or say that it was not done. Where matching
   another port would mean answering against the host, the host wins (`CLAUDE.md`, It answers as
   its host does), and the difference is listed in the hub's `docs/differences.md`.

## 2. Issue, branch, commit, PR

1. The issue at the hub that the work starts from
   (`gh issue view <n> -R ltr8-io/ltr8-unicode-identifier`): the defect or the goal, with the
   reproduction. It is the durable record of _why_, and it exists before the work does. No issue
   is opened in this repository; where the work has none at the hub, say so and wait for it.
2. Branch off `main`.
3. One commit (or the cadence the user set); message ends
   `Refs ltr8-io/ltr8-unicode-identifier#N`, then the co-author line. Never a closing keyword
   (`Closes`, `Fixes`, `Resolves`) against a hub issue, in the commit or in the pull request: it
   would close the issue at the merge, and an issue that names ports is closed when its fix is
   released in every port it names.
4. `git push -u origin <branch>`, then `gh pr create --base main`. The pull request names the
   issue as the commit does.

## 3. CI, verified against HEAD

`gh pr checks --watch` can return at once with the _previous_ commit's finished run. Match the run
to the commit:

```
SHA=$(git rev-parse HEAD)
gh run list --branch "$(git branch --show-current)" --json headSha,databaseId,status,conclusion \
  --jq ".[] | select(.headSha == \"$SHA\")"
gh run watch <id> --exit-status        # never piped: a pipe reports the last command's status
gh run view <id> --json headSha,status,conclusion
```

Report the PR link and the conclusion for that SHA, with each Node of the matrix. Then stop.

## 4. On the user's word to merge

`gh pr merge <n> --merge`: a merge commit, which keeps the branch visible in history. The hub issue
stays open, the pull request linked from it: closing it is the hub's, at the release.

A tag is no part of this: pushing `v<version>` starts a release (`CLAUDE.md`, Releasing), which is
the owner's word for that version.
