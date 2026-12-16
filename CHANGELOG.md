# Changelog

What each version of `@ltr8/unicode-identifier` changed. Its `MAJOR.MINOR` is the project's, the
same in every port; its patch is this port's own.

## Unreleased

- **A refusal holds the rule and an index into the caller's text, and no value.**
  `IdentifierSyntaxRefusal.value` and `IdentifierSyntaxError.value` are gone, and the message no
  longer begins `once normalized, `. Where the profile's form changed the text, the `index` is the
  string index in the text of the character written whose form holds the character refused, and
  was the index into the form's value: a run the form composes or reorders as one is answered by
  its start, and a character the form deletes is passed over to the next. Where the form left the
  text as it was, nothing changes. A caller that wants the value has
  `normalize(parser.options.profile.normalization, text)` and
  `identifierViolation(profile, value)?.index`. The index is found by normalizing O(log n)
  prefixes of the text, and not each. The hub's stated cases are pinned at a commit whose cases
  state no `value` and every `index` into the text
  ([#58](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/58)).
- **Catch more than 30 marks in a row as a limit.** A parser refuses a text with a run of more than
  30 marks, counted in the text as it is given, after the input ceiling and a lone surrogate and
  before the form, under every form, `NONE` and `ASCII_CASEFOLD` among them. A character of
  `General_Category` `Mn`, `Mc` or `Me`, the host's, counts one, and so do U+FF9E and U+FF9F; a
  `Default_Ignorable_Code_Point` that is no mark neither counts nor ends a run; anything else ends
  it. The refusal is an `IdentifierLimitError` and an `IdentifierLimitRefusal` whose `limit` is
  `'MARKS_IN_A_ROW'`, a new value of `IdentifierLimit`, `bound` 30 and `index` the string index of
  the run's first mark, and the message names the bound and the index and nothing of the text. A
  text that a form would put in order in time quadratic in a run, as one letter and 8,191 marks
  were, 46 to 90 ms a read, is refused in about 0.26 ms. The text is now judged in this order: the
  input ceiling; a lone surrogate; marks in a row; the form; the value's length; the profile. The
  hub's stated cases are pinned at a commit that holds the 234 of `choice-marks-in-a-row`
  ([#34](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/34)).
- **Catch a text of more than 8,192 code points as a limit.** A parser reads at most 8,192 code
  points of a text, counted as it is given, before its form, whatever its options: a text over
  that input ceiling is refused with an `IdentifierLimitError`, a `RangeError`, whose `limit` is
  `'INPUT_LENGTH'`, `bound` 8192 and `index` the string index of the 8,193rd code point, where it
  was refused as `MAX_LENGTH`. `refusal` answers an `IdentifierLimitRefusal`,
  `{ limit, bound, index }`, of the same members, and the message names the bound and the index
  and nothing of the text. A limit is a refusal that no option moves: the receiver stores the text
  another way, or reads it with another reader
  ([#62](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/62)).
- **`minLength` and `maxLength` count the value, not the text.** The value is what the profile's
  form makes of the text, so under NFC `e` and U+0301 are one code point, which a `maxLength` of 1
  reads and a `minLength` of 2 refuses, and under `NFKC_CASEFOLD` 128 soft hyphens are none. A
  text is now judged in this order: the input ceiling; a lone surrogate; the form; the value's
  length, against `minLength` and then `maxLength`; the profile. So a lone surrogate is refused
  before a length, where a length was judged first, and a constraint's message says "the value"
  where it said "the text" ([#30](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/30)).
- **Catch every refusal of a parse as one.** Each error a parser's `parse` throws is an
  `IdentifierParserError`, the type
  `IdentifierSyntaxError | IdentifierConstraintError | IdentifierLimitError`, and
  `isIdentifierParserError(e)` tells one from anything else thrown. Each keeps its host class, a
  `SyntaxError` or a `RangeError`. A minor version may add a kind of refusal, as it may a rule, a
  constraint or a limit, so a caller that matches every kind keeps a default case
  ([#62](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/62)).
- Added: a refusal of a length has its `bound`, the `minLength` or `maxLength` in code points the
  value was held to, on the `IdentifierConstraintError` and on the `IdentifierConstraintRefusal`
  alike, and `IdentifierConstraintError`'s constructor takes the refusal, as
  `IdentifierSyntaxError`'s does. A message names the bound, as it did
  ([#62](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/62)).
- **Read a refusal's rule and index, not its message, and quote the text yourself.** A refusal
  holds nothing of the text, and is safe to log: a message states the rule and the index, or the
  bound, where 1.0.1's began with the text in single quotes and named the character at fault
  `U+XXXX`. So `identifierViolation(names, '2nd_place').message` is
  `the character at index 0 cannot start an identifier -- its Start characters are XID_Start and "_"`,
  where it was
  `'2nd_place': U+0032 at index 0 cannot start an identifier -- its Start characters are XID_Start and '_'`,
  and a text not in the form is `the text is not in NFC form`. A caller that shows the text quotes
  it with `@ltr8/unicode-units`' `quote`, and one that names the character reads the violation's
  `codePoint`. A profile's added characters, which are the caller's, are still named, quoted by
  that quotation, in double quotes where they were in single. No field is removed: a violation's
  `rule`, `index` and `codePoint` do not change, nor a parser refusal's `value`
  ([#55](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/55)).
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
  none has a bound on a length ([#30](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/30),
  [#55](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/55)).
- Changed: the package depends on `@ltr8/unicode-units`, the ltr8 library of a text's units, which
  counts a parser's lengths and quotes a profile's added characters. It depends on nothing outside
  the family ([#55](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/55)).
- Changed: on a host of Unicode 15.0 or 15.1, `unicodeRuntime` answers as that version does, and a
  report names it. It answered from 16.0's tables, and a report said `Unicode before 16.0`. No
  supported Node is such a host; a browser may be
  ([#26](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/26)).

## 1.0.1 - 2026-12-09

The first release of this package, at the version the project had reached: there is no 1.0.0 of it.
It validates identifiers by UAX #31, normalizes text by UAX #15, and finds names that look alike by
UTS #39, with the host's Unicode version and the tables of Unicode 16.0, 17.0 and 18.0.
