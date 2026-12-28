# @ltr8/unicode-identifier — Unicode identifiers

A TypeScript library: UAX #31's identifier syntax as profiles a caller declares
(`src/identifier-profile.ts`) and a format of one profile's identifiers
(`src/identifier-format.ts`), UAX #15's normalization forms (`src/nfc.ts`, `src/normalization.ts`),
and UTS #39's security mechanisms over the names a profile admits — identifier status and confusable
skeletons (`src/version.ts`, `src/skeleton.ts`), the joiner contexts (`src/joining-controls.ts`) and
the restriction levels (`src/restriction-level.ts`).

Its runtime dependencies are of the ltr8 family alone: it may depend on another ltr8 library, and on
nothing outside the family. It has one, `@ltr8/unicode-units`, which counts a text in code points
and quotes a profile's added characters where a message names them, and `scripts/smoke.sh` checks
that the archive installs nothing but itself and that. The units library asks the host no Unicode
property: what it answers is no judgement of a character, and nothing here asks it one.

`README.md` is the account a consumer reads.

This repository is the TypeScript port of the ltr8-unicode-identifier project, one library in
several languages, managed from its hub, `../ltr8-unicode-identifier`
([ltr8-io/ltr8-unicode-identifier](https://github.com/ltr8-io/ltr8-unicode-identifier)). The Java
library [ltr8-unicode-identifier-java](https://github.com/ltr8-io/ltr8-unicode-identifier-java) is
another port, and answers the questions this one answers. The hub holds what every port shares:

- the issues, for every port: this repository takes none and keeps no list of outstanding work;
- `ucd/` — the Unicode data files the tables here are generated from, which
  `scripts/fetch-references.sh` fetches at a pinned commit;
- `conformance/` — the comparison of the ports' answers, and in `conformance/cases/` the stated cases
  of a parser, worked out from the standards and never taken from a port, which the same script
  fetches at the same commit;
- `docs/surface.md` — each question's name in each language;
- `docs/differences.md` — the differences that are deliberate;
- `docs/releasing.md` — the rules every release keeps.

Three rules are the project's:

- **No port is the reference.** Where two ports differ is settled by the standards, UAX #31, UAX
  #15 and UTS #39, for the Unicode version asked, and never by what another port answers.
- **A change starts from an issue at the hub**, which a commit and a pull request name as
  `Refs ltr8-io/ltr8-unicode-identifier#N` and never close: an issue that names ports is closed at
  the hub, when its fix is released in every port it names. No issue is opened here, and no pull
  request is taken from outside the project (`CONTRIBUTING.md`): a change is made in every port at
  once.
- **The ports agree on `MAJOR.MINOR`, and the patch is this port's own.** Every port at one
  `MAJOR.MINOR` has the same surface and gives the same answers on hosts of one Unicode version,
  but for the differences `docs/differences.md` lists. A minor or major version changes what a
  caller sees, and is released in every port together, on the owner's word; a port with nothing to
  change still releases the number. A patch is this port's alone: a fix to a defect against the
  suite, to the cost or to the build, or what npm alone needs for the packaging, that breaks no
  dependent. It changes no surface and no answer the suite asks for, and moves no other port's
  number. A prerelease is this port's own, `1.1.1-rc.0`, and claims no alignment.

The library was developed as `src/unicode/` of the TSON TypeScript implementation. A commit
imported from there carries an `Imported-from:` trailer naming the original, and its message speaks
of that repository's layout: `unicode/` is `src/` here, and `test/unicode/` is `test/`. A bare `#N`
in a commit message is this repository's own issue or pull request; a hub issue is named in full.

## It answers as its host does

This is the design, and the one place the library differs from the Java on purpose. A JavaScript
host carries one version of the Unicode Character Database, and two hosts on different versions are
a fact no table checked in here can undo. So:

- **A property the host answers is asked of the host and carried nowhere**: `XID_Start`,
  `XID_Continue`, `ID_Start`, `ID_Continue`, `General_Category`, `Script`, `Script_Extensions`,
  `Default_Ignorable_Code_Point` and `White_Space` through the property escapes of a regular
  expression (`src/host.ts`), and the four normalization forms through
  `String.prototype.normalize`. Both are ECMA-262. Never ask `Intl`, and never call `toLowerCase`
  for a fold: `NFKC_Casefold` is derived from the host's normalization and case mappings
  (`src/normalization.ts`), and `ASCII_CASEFOLD` maps A–Z alone.
- **A refusal the host's data decided names the version that judged**, and says when that version
  does not assign the character (`src/host-version.ts`, `hostJudgement`). That is what tells a
  reader to change the host.
- **A table is carried only for what no host answers.** Do not check in a table of a property the
  host answers.

The tables are generated by `scripts/gen-identifier-tables.mjs` from the Unicode data files of
`.references/hubs/ltr8-unicode-identifier/ucd`, the same on every host, and are never edited by
hand:

- `src/version-tables.ts` — `Identifier_Status` and the confusables map, which UTS #39 changes for
  characters that already existed, so once for each of Unicode 15.0, 15.1, 16.0, 17.0 and 18.0, with
  the code points each version newly assigns. Of the oldest those are all it assigns, so that a
  host older than it is told with no data file of a version not carried. `src/version.ts` reads them
  through a `Unicode` of one version: `unicodeRuntime()` is the host's, told by which versions'
  newly assigned code points the host assigns; `unicodeOf` forces one, and changes these two tables
  and the rules of UTS #39 that changed with the version, and no property the host answers.
- `src/joining-tables.ts` — `Joining_Type`, `Canonical_Combining_Class` and
  `Indic_Syllabic_Category`, at the newest version carried. A later version states them for the
  characters it adds and leaves the ones it had, so one table answers every host, and is read only
  where the host assigns the code point: a character the host lacks has no property.
- `src/script-tables.ts` — the names of the scripts, at the newest version carried, since a host
  says whether a code point is of a script it is asked about and names none. They are the values
  of `Script` in `PropertyValueAliases.txt` but `Katakana_Or_Hiragana`, which no code point has.
  `src/script.ts` asks the host about each, and only about those the host knows: a host of an
  earlier version knows fewer, and `script.test.ts` fails on a host with a script the list lacks.

A restriction level is judged by UTS #39 §5.1's resolved script set: each character's
`Script_Extensions`, the host's, augmented with the writing systems of the version asked. Those
rules are the version's and are stated in code, not tabled: Latin with Han is one writing system
from Unicode 18.0, and Bopomofo is a Recommended script to 16.0. So is the skeleton's: it removes
the default ignorable code points from 15.1. Each is a `switch` that names every version carried and
has no default, so that a version added does not compile until its rule is stated.

## Build

**This list is the CI job, in order** (`.github/workflows/ci.yml`).

```bash
./scripts/fetch-references.sh   # the Unicode data files and the stated cases, at the pinned commit
npm ci
npm run typecheck
npm run lint
npm run format:check
npm run check:tables     # regenerates the tables and requires what is committed
npm test
npm run build            # tsup, ESM + CJS + dts
npm run check:package    # publint + are-the-types-wrong
npm run smoke            # packs, installs into a throwaway project, imports it both ways
```

CI runs the job on Node 24.3.0, which carries Unicode 16.0, on the newest Node 24, and on the
newest released line. A Node major does not pin the character data, so the tests must hold on
each: a test of a host property uses a character whose answer is the same in every version from
15.0 on, or asks the host what it carries.

No Node the library supports carries Unicode 15.0 or 15.1, which browsers do, and the test runner
does not start on the Nodes that do: 20.8.1 carries 15.0 and 21.7.3 carries 15.1. The build does, so
the hub's comparison is what runs the library on hosts of the two.

`test/ucd-tables.test.ts` holds every table to the data file it is generated from and skips
without `.references/`, so run the fetch script before trusting a green run.

`test/hub/` asks the library every case of the hub's conformance suite, through every entry point
its format has, of the text and of a range of a larger one. `test/hub/suite.ts` is the reader: it
reads a suite to the contract in the `README.md` of the cases, at version 3 of the case format, and
judges each case. It holds nothing of this library: it is the TypeScript ports' shared copy, taken
unchanged with its own tests, `test/hub/suite.test.ts` and `test/hub/engine.test.ts`, and its header
says what a library's adapter gives. `test/hub/identifier.ts` is this library's adapter: its
format, its entry points, its refusals, the caller's refusals each read and write is asked through
as well, and the figures a run comes to (`COUNTS`). `test/hub/identifier.test.ts` runs the suite
through it, and proves by planted wrong answers each comparison over this library's cases. It skips
the cases that a capability this port lacks marks, as the hub's `docs/differences.md` declares:
`octets`, and `joiners` on a host of Unicode 15.0, which it asks the host for. Each case's judge
tells a tally every entry point it asks, and is faulted for one the case's shape requires and it did
not ask, and for one it asked that the shape does not require; the totals over the suite are held to
exact figures, which change with the pin. It finds the hub where `LTR8_HUB_UNICODE_IDENTIFIER` names
a checkout, or in the directory `LTR8_HUBS` names, or in `.references/hubs/`, or beside this
repository. **A hub that is not found reads green**: its cases skip unless
`LTR8_REQUIRE_HUB_VECTORS` is set, as CI and the release set it. The commit is pinned in
`scripts/fetch-references.sh`, and moving it is a change like any other. The script writes the
commit it checked out to `PIN` beside the cases; the adapter states the same commit as `pin`, and
the reader faults a checkout at another, and one with no `PIN` where the hub is required. Where a
case and this library differ, the standards say which is right, and the case is never changed here.

The hub's suite has two parts, and the reader reads one. `conformance/cases/` is of the case format,
and the shared reader asks it. `ucd/`, the Unicode data files of each version, is the hub's own:
the tables' generator, `check:tables` and `test/ucd-tables.test.ts` read it, and no reader does.

Packing builds first (`prepack`), so an archive made by `npm pack` or any publish holds the source
at hand, never a `dist/` left from an earlier build.

## Shipping a change

Every change reaches `main` through a pull request, prose included: nothing is committed to `main`
directly. `main` is protected: it takes only a pull request on which the checks `Node 24.3.0`,
`Node 24` and `Node 26` passed. They are the names the CI matrix gives its jobs
(`.github/workflows/ci.yml`), and the checks required move when the matrix does. A commit to a
branch, a push and a pull request wait for nothing. The manager merges, and a worker never does.
Only a release waits for the owner's word ([Releasing](#releasing)).

Code is anything touching `src/`, `test/`, `scripts/`, the workflows or the build. Documentation
is prose that none of them reads: `README.md`, this file, `CONTRIBUTING.md`.

1. **The issue at the hub that the work starts from**
   (`gh issue view <n> -R ltr8-io/ltr8-unicode-identifier`): the defect or the goal, with its
   reduction. It is the durable record of why, and it exists before the work does. No issue is
   opened in this repository; where code work has none at the hub, say so and wait for it. A
   change of prose alone needs none.
2. **A branch off an up-to-date `main`**, named for the change in words.
3. **The checks before the pull request is opened**, [below](#before-the-pull-request-is-opened).
4. **One commit, or the cadence the work was given.** Its message ends
   `Refs ltr8-io/ltr8-unicode-identifier#N`, then the co-author line. Never a closing keyword
   (`Closes`, `Fixes`, `Resolves`) against a hub issue, in a commit or in a pull request: it would
   close the issue at the merge, and an issue that names ports is closed at the hub, when its fix
   is released in every port it names. Another repository's issue or pull request is named in
   words and never as `owner/repo#N`, which GitHub shows on that issue or pull request.
5. **`git push -u origin <branch>`, then `gh pr create --base main`.** The pull request names the
   issue as the commit does, and says what changed, what was verified and what was not.
6. **A CI result is matched to the head commit's SHA before it is believed.**
   `gh pr checks --watch` can return at once with the previous commit's finished run:

   ```
   SHA=$(git rev-parse HEAD)
   gh run list --branch "$(git branch --show-current)" --json headSha,databaseId,status,conclusion \
     --jq ".[] | select(.headSha == \"$SHA\")"
   gh run watch <id> --exit-status        # never piped: a pipe reports the last command's status
   gh run view <id> --json headSha,status,conclusion
   ```

   The pull request's link and the conclusion for that SHA are reported, with each Node of the
   matrix.

7. **A pull request of code is assessed by an agent that did not write it**, given the repository
   and the pull request and nothing else. A finding goes back to the writer, and the pull request
   is assessed again. A pull request of documentation alone needs no assessment.
8. **The merge is the manager's**: `gh pr merge <n> --merge`, a merge commit, which keeps the
   branch visible in history, when the checks passed for the head commit and, for code, the
   assessment is clean. The hub issue stays open, the pull request linked from it: closing it is
   the hub's, at the release.
9. **A merged branch is deleted once its issue is closed**, on GitHub and in the local clone, by
   the manager.

A tag is no part of this: pushing `v<version>` starts a release, which waits for the owner's word
for that version.

### Before the pull request is opened

Run these and report the results; fix what fails. Every change runs the first, one of
documentation alone included: `format:check` reads Markdown, and the archive carries the README.
The others apply where the change touches what they name.

1. **The CI job, every step and in its order** ([Build](#build)), on the oldest Node CI runs,
   24.3.0, and on the newest line of its matrix: the fetch script, `npm ci` and never a fresh
   resolve, typecheck, lint, format, `check:tables`, the tests, the build, `check:package`, the
   smoke test. Count the tests that ran from the test run's summary. Say which Node ran them and
   which Unicode version each carries (`node -p process.versions.unicode`), and which Node of the
   matrix did not run here: the tests judge the host's data, and CI runs every Node of the matrix.
   `test/ucd-tables.test.ts` skips without `.references/`, so a run without the fetch proves no
   table.
2. **A fix's test fails without the fix.** Undo the source change in the working tree, rerun the
   new test, watch it fail, restore. Say in the report that you did. A test that passes either way
   guards nothing.
3. **Comments in every edited file say why, never what**: the ones the edit made untrue or
   unnecessary are deleted, and none was added to describe the change
   ([Conventions](#conventions)). No literal invisible character was added.
4. **`README.md` says what the library now does.** A change a caller can see changes the README in
   the same commit: the surface, the refusals, the versions carried, and where this differs from
   the Java.
5. **The [Invariants](#invariants) are updated only if an invariant changed**, and each still
   names the test that holds it.
6. **A change to a table, the generator or the pin regenerates.** `npm run gen:tables` leaves
   `git status` clean, the generated files being committed; a generated file is never edited by
   hand.
7. **A change to the surface is a change for its consumers.** `test/surface.test.ts` lists the
   exports and the members exactly. A version is published, so the names are fixed: a rename is a
   major version (the hub's `docs/releasing.md`), and is reported with the consumers known to
   import it, for the owner to have mirrored there.
8. **The answers are still the other ports'**, where the change touches one the ports share. The
   comparison of the ports is the hub's (`conformance/run.sh` there), run by the manager on hosts
   of one Unicode version: ask the manager for it, or say that it was not done. Where matching
   another port would mean answering against the host, the host wins
   ([It answers as its host does](#it-answers-as-its-host-does)), and the difference is listed in
   the hub's `docs/differences.md`.
9. **The hub's open issues are swept** (`gh issue list -R ltr8-io/ltr8-unicode-identifier`): of
   each, does this branch settle it, or make it false? One it settles is named in the commit as
   the work's own issue is. One it makes false is reported to the manager, who keeps the issues:
   none is edited from here.

## Releasing

A release goes to npm, and once published a version is permanent: no step here is taken without the
owner's word for that version. No npm token is stored anywhere. `.github/workflows/release.yml`
stages a version and nothing more, and staging publishes nothing.

A minor or major version is the project's: every port releases it together, each by its own steps
and on the owner's word for that version of that port, under the rules of the hub's
`docs/releasing.md`. A patch is this port's own, and is released here alone. This port joined the
project at `1.0` with 1.0.1, a patch of its own: there is no 1.0.0 of it.

1. A change sets the version to the release, in `package.json` and `package-lock.json` alike
   (`npm version <version> --no-git-tag-version`), gives `CHANGELOG.md`'s `Unreleased` section the
   version and the day, and the README the version released, through a pull request as every change
   does. CI is green for that commit on `main`, matched by SHA, and it is tagged `v<version>`, on
   the owner's word for that version.
2. Pushing the tag runs the release workflow. It refuses a tag that is not `v` and the version
   `package.json` states, or whose commit is not on `main`, and an npm that cannot stage, runs the
   steps of the CI job, and ends with `npm stage publish --provenance`, under the tag `latest`, or
   `next` for a prerelease. npm holds the version and shows it to nobody.
3. The owner looks at what is held (`npm stage list @ltr8/unicode-identifier`,
   `npm stage download <stage-id>`) and publishes it with `npm stage approve <stage-id>`, or on
   npmjs.com; either asks for the owner's second factor. Nothing else publishes it.

The `npm stage` commands need npm 11.15.0 or later, the version they are new in. The workflow
stages with the npm its Node brings and installs none, so it states the same number (`needed`, in
the step that refuses) and stops before it builds anything where that npm is older. A prerelease
of 11.15.0 itself is refused, a prerelease preceding its release.

npm takes the last step from the package's trusted publisher alone, which the workflow is only
once the owner makes it so: `npm trust github @ltr8/unicode-identifier --file release.yml --repo
ltr8-io/ltr8-unicode-identifier-typescript --allow-stage-publish`. Nothing in this repository
says whether it is: `npm trust list @ltr8/unicode-identifier` is the owner's to ask.

A run that npm does not take as the trusted publisher passes every step but the last, which fails
with E401 and stages nothing. The run of the tag `v1.0.1` is one: npm answers its token exchange
"package not found", a package that does not exist having no trusted publisher. The last step
signs its provenance statement and enters it in the public transparency log before npm refuses,
so a refused run leaves a statement for a version it did not stage.

Version 1.0.1 was staged by the owner, signed in, and carries no provenance statement
(`npm view @ltr8/unicode-identifier@1.0.1 dist.attestations` prints nothing). The workflow asks
for the statement with `--provenance`, so that a version it stages carries one.

`npm view @ltr8/unicode-identifier versions` lists `0.0.0-stage` beside 1.0.1. It is npm's own,
described there as a temporary placeholder for staged publishing, and no release of this port.

## Conventions

- No runtime dependency outside the ltr8 family. Node 24 or later and current browsers: no Node
  built-in and no DOM API in `src/`, which `tsconfig.json`'s empty `types` enforces.
- Functions over plain data: a `Unicode`, a profile, a scope, a format and a violation are records.
  The one use of a class is an error a caller catches, the three the library's refusals answer,
  whose union `IdentifierParserError` has no class of its own: `isIdentifierParserError` stands
  for catching it (`parser-error.test.ts`). A wrong argument is a `RangeError`, and to a format
  what is not of its type at all a `TypeError`.
- **A comment says why, never what.** Present tense, current contract: no dates, no "used to", no
  "no longer". An edit deletes the comments it makes untrue.
- `src/index.ts` is the whole surface, an explicit list, and the one place a comment says what:
  what a caller may pass and what comes back. Nothing in `src/` cites a consumer.
- A behaviour is pinned by a test that asserts results exactly, and a fix's test is shown to fail
  without the fix.
- No literal invisible character in a string of source or tests: a joiner, a soft hyphen, a BOM
  and the like are `\uXXXX` escapes or built from code points.
- `noUncheckedIndexedAccess` is on and non-null assertions are not used: an indexed read is
  written `?? 0` where the index is in bounds by construction.

## Invariants

Each is easy to break silently; the test that holds it is named.

- The runtime exports are exactly those `surface.test.ts` lists, a `Unicode` has exactly its eleven
  members, a scope its three and a format its eleven. The tables, their encoding (`src/encoded.ts`),
  the host's property escapes and the resolution of scripts are not exported.
- Every table is what its Unicode data file states, over every code point, and for the scripts
  over every name (`ucd-tables.test.ts`), and is what the generator writes
  (`npm run check:tables`).
- A number that is no code point has no property: every predicate is false of it, it is of the
  script `Unknown` with no `Script_Extensions`, and an ASCII fast path asks first that it is a
  code point (`invalid-input.test.ts`).
- `Violation.index` is a string index, what `String.prototype.codePointAt` takes, and
  `identifierEnd` and `joinerPermitted` take one (`identifier-profile.test.ts`,
  `joining-controls.test.ts`).
- `identifierViolation` never normalizes: text not in the profile's form is `NOT_NORMALIZED`
  (`identifier-profile.test.ts`). A format does, and is the only thing that does or that bounds a
  length.
- A format is what the hub's `docs/parser.md` says a parser is (`identifier-format.test.ts`), and
  answers the hub's stated cases as they state (`hub/identifier.test.ts`). It judges a text in this
  order, and refuses it for the first that refuses: (1) the input ceiling, 8,192 code points of the
  text as it is given, a lone surrogate counting one, a limit judged before the form since a host's
  `normalize` can take seconds over a long text; (2) a lone surrogate; (3) more than 30 marks in a
  row in the text as it is given, a limit under every form, `NONE` included, which bounds the form's
  sort of a run, quadratic in the host; (4) the form, which refuses nothing; (5) the value's length,
  against `minLength` and then `maxLength`; (6) the profile. A mark is `Mn`, `Mc` or `Me`, the
  host's, or U+FF9E or U+FF9F; a `Default_Ignorable_Code_Point` that is no mark is passed over;
  anything else ends a run. The run is found by one greedy match of a regular expression, linear in
  the text: asking for 31 marks at each mark would be quadratic in a run
  (`identifier-format.test.ts`, marks in a row). A text with such a run is looked over whole for a
  lone surrogate first, one after the run being refused before it. Its ways in agree with each other
  and with `identifierViolation` of the normalized text, but for a lone surrogate and a long run,
  which it refuses before the form is applied, whatever the form, the lengths and the profile. It
  applies the form once, and does not ask whether the value is in it, which a well-formed text's is.
  A refusal's index is into the text the caller wrote, and the library's error holds no value: where
  the form changed the text, `written-index.ts` maps the violation's index in the value back to the
  start of the character written it came from, by bisecting the code point boundaries on the length
  of each prefix's form (O(log n) forms, not n), exact because a prefix whose form is the value's
  ends a segment and a form shrinks by at most `SHRINK` (4) units once more is read;
  `written-index.test.ts` holds both over every form and the answer to the scan of every prefix.
- A format's reads of a range answer as the read of the text the range holds, each index into
  the whole text; a range that is none is a `RangeError` from every read (`format.test.ts`). A
  caller's refusal is handed the very string, the range, the format and the reason, with the
  value and the index into it where the form changed the text; a write's `length` is handed no
  text; a quiet read and a check call none of it (`format.test.ts`). `write(text)` answers the
  text where `readString` reads it, and refuses it as the read does (`format.test.ts`,
  `hub/identifier.test.ts`).
- A refusal holds nothing of the input, and is safe to log: a message states the rule and the
  index, the option and its bound, or the limit's bound and index, and holds no character of the
  text, quoted or named `U+XXXX`, and no error has a cause. One member is made of the text and
  stays while the hub's cases state it: a violation's `codePoint`. What the caller gave may be
  stated: a profile's added characters, quoted by ltr8-unicode-units, and a code point of a
  profile, named `U+XXXX` (`no-input.test.ts`).
- A skeleton is NFD, the default ignorable code points removed from Unicode 15.1, the mapping, and
  NFD again; a string is not confusable with itself, and a scope reports a pair and never a lone
  name (`skeleton.test.ts`, `confusable-scope.test.ts`).
- A joiner is admitted only in UTS #39 §3.1.1.1's three contexts, each judged over the matched
  sequence and not the whole text (`joining-controls.test.ts`), and on a host of Unicode 15.0, which
  has it in no identifier property, by no profile (`identifier-profile.test.ts`).
- The host's version is the newest carried version all of whose newly assigned code points the
  host assigns; no one code point proves a version (`version.test.ts`).
- A table of a newer version than the host's answers nothing for a code point the host does not
  assign: no joining property, and no joiner permitted beside it (`joining-tables.test.ts`).
- A value of a closed set that is none of its members is a `RangeError`, and is never read as
  another: a version, a form, a base, a level, a script in a combination
  (`invalid-input.test.ts`).
- What is kept and handed to every caller is frozen: the lists of versions and levels, a `Unicode`,
  a scope, a profile and its sets, a format with its options, the library's refusals, the scripts
  of a code point (`surface.test.ts`). A profile given to a format is checked where the format is
  made, each member read once, and always copied into a fresh frozen one, which the format keeps:
  no object of the caller's is kept, since a frozen object, a frozen array or a proxy is no proof
  of data (`format.test.ts`). A refusal's methods are read once, at the same place.
- NFC and NFD need no table because Unicode's normalization stability policy freezes a
  character's canonical decomposition once encoded; text below U+0300 is NFC by construction,
  which the fast path of `nfc` and `isNfc` stands on (`normalization-forms.test.ts`).

## Where this differs from the Java

- `Script_Extensions` is the host's whatever version is forced, where the Java carries it for each
  version: `unicodeOf` forces UTS #39's two tables and rules alone, and the Java's forced version
  `Script_Extensions` as well. The identifier properties, General_Category, Script and the
  normalization forms are the platform's in both, so nothing here is settled by carrying a table
  the Java does not.
- On a host of Unicode 15.0 ZWNJ and ZWJ are in neither `XID_Continue` nor `ID_Continue`, where the
  Java has them in both on every JDK. The host's answer is the standard's: UAX #31 Revision 37, for
  15.0, says they "are not in XID_Continue".
- A profile is declared by a record (`identifierProfile({ … })`) where the Java has a builder, and
  the methods of the Java's `IdentifierProfile` are functions taking the profile. The profile's
  members are named as the Java's accessors, `startBase` and `continueBase` among them; the
  declaration's `start` and `continue` are the words a format's own schema uses.
- A format's write answers the text, where the Java's appends it to a `StringBuilder`; its refusals
  are handed `value` as a string or `undefined`, where the Java's are handed an `Optional`; and its
  range is the last two arguments, optional. What is not a string is answered `undefined` by a quiet
  read and `false` by `isValid` and `isWritable`, and is a `TypeError` to a read that throws and to
  `write`.
- An absent answer is `undefined` where the Java's is `Optional.empty`; a violation with no place
  has no `index` where the Java's is `-1`, and a constraint that is no length would have no `bound`.
- Every refusal of the library's is an `IdentifierParserError`, a union type and its guard
  `isIdentifierParserError`, where the Java's is a sealed base class. The hub's README lists two
  limits, `INPUT_LENGTH` and `MARKS_IN_A_ROW`, each an `IdentifierLimitError` here, and the hub's
  test reads the list and holds every case refused for one to that kind
  (`test/hub/identifier.test.ts`).
- A script is its Unicode Character Database long name as a string, JavaScript having no
  `Character.UnicodeScript`; `scriptOf` and `scriptNamed` stand where the Java reads the JDK's.
- A level, the scripts of a text and `admits` judge a whole text, where the Java also takes a
  range of one.
- `hostUnicodeVersion`, `detectUnicodeVersion`, `describeHostUnicode` and `hostJudgement` have no
  Java counterpart.
- The Java's tests of `equals`, `hashCode`, `toString` and `null` have no counterpart, the values
  here being plain records.
