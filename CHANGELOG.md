# Changelog

What each version of `@ltr8/unicode-identifier` changed. The versions are the project's, the same in
every port.

## Unreleased

- **Name two more versions where your code names each one.** The type `UnicodeVersion` gains
  `'15.0'` and `'15.1'`, so a `Record<UnicodeVersion, ...>`, or a `switch` that must cover the type,
  does not compile until it has both. `UNICODE_VERSIONS` begins at `'15.0'`, where it began at
  `'16.0'` ([#26](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/26)).
- Added: Unicode 15.0 and 15.1 are carried, beside 16.0, 17.0 and 18.0. `unicodeOf` and
  `unicodeVersionOf` take them, and each answers by its own version's tables and rules: at 15.0 a
  skeleton keeps the characters that render as nothing, which UTS #39 removes from 15.1
  ([#26](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/26)).
- Added: `identifierParser`, which makes a parser of one profile's identifiers. It puts a text in
  the profile's form, judges what that makes, and answers it: `parse`, `tryParse` and `isValid`. It
  reads a text of at most 256 bytes of UTF-8, or as many as it is made with, to 2,048. `parse`
  throws an `IdentifierSyntaxError` or an `IdentifierConstraintError`, the package's first error
  classes, and `refusal` answers the same as a record with no error made. No existing function
  changes, and none has a limit on a length
  ([#30](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/30)).
- Changed: on a host of Unicode 15.0 or 15.1, `unicodeRuntime` answers as that version does, and a
  report names it. It answered from 16.0's tables, and a report said `Unicode before 16.0`. No
  supported Node is such a host; a browser may be
  ([#26](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/26)).

## 1.0.1 - 2026-12-09

The first release of this package, at the version the project had reached: there is no 1.0.0 of it.
It validates identifiers by UAX #31, normalizes text by UAX #15, and finds names that look alike by
UTS #39, with the host's Unicode version and the tables of Unicode 16.0, 17.0 and 18.0.
