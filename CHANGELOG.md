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
  reads a text of at most 256 code points, or as many as it is made with, to 2,048, as every port
  counts them: a character beyond U+FFFF counts one, and so does a lone surrogate. `parse` throws
  an `IdentifierSyntaxError` or an `IdentifierConstraintError`, the package's first error classes,
  and `refusal` answers the same as a record with no error made. No existing function changes, and
  none has a limit on a length ([#30](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/30),
  [#55](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/55)).
- Changed: a message quotes the text it refuses by the quotation of `@ltr8/unicode-units`, the
  family's one rule: in double quotes where it was in single, at most its first 40 code points and
  then `...`, where it was whole, and with each control, separator, lone surrogate and invisible
  character escaped as `\uXXXX` by a frozen set, the Hangul fillers among them, where it was written
  as it is. So `identifierViolation(names, '2nd_place').message` begins `"2nd_place": U+0032`, where
  it began `'2nd_place': U+0032`, and a profile's added Start characters that a message names are
  quoted alike. A violation's `rule`, `index` and `codePoint` do not change
  ([#55](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/55)).
- Changed: the package depends on `@ltr8/unicode-units`, the ltr8 library of a text's units, which
  counts a parser's lengths and quotes a refused text. It depends on nothing outside the family
  ([#55](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/55)).
- Changed: on a host of Unicode 15.0 or 15.1, `unicodeRuntime` answers as that version does, and a
  report names it. It answered from 16.0's tables, and a report said `Unicode before 16.0`. No
  supported Node is such a host; a browser may be
  ([#26](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/26)).

## 1.0.1 - 2026-12-09

The first release of this package, at the version the project had reached: there is no 1.0.0 of it.
It validates identifiers by UAX #31, normalizes text by UAX #15, and finds names that look alike by
UTS #39, with the host's Unicode version and the tables of Unicode 16.0, 17.0 and 18.0.
