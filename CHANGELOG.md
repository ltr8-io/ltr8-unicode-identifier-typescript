# Changelog

What each version of `@ltr8/unicode-identifier` changed. Its `MAJOR.MINOR` is the project's, the
same in every port; its patch is this port's own.

## 1.2.0 - YYYY-MM-DD

- **Read and write through a format, in place of a parser.** `identifierFormat(options)` makes an
  `IdentifierFormat`, and `STANDARD_IDENTIFIER_FORMAT` is the format of no option, UAX #31's default
  identifier in NFC of at most 256 code points.
  `identifierParser({ profile, minLength, maxLength })` is
  `identifierFormat({ profile, minLength, maxLength })`; `parse` is `read`, `tryParse` `tryRead` and
  `isValid` `isValid`, and each answers every text as the parser of the same options did, for the
  same rule at the same index. `options` holds `profile`, `minLength` and `maxLength`, as before.
  The profile may be left out, where a parser required one. The README's Moving from 1.1 has a table
  of each removed name and what replaces it (ltr8-io/ltr8-io-standards#99).
- **Removed: `identifierParser`, `IdentifierParser`, `IdentifierParserOptions`, a parser's
  `refusal`, and the types `IdentifierRefusal`, `IdentifierSyntaxRefusal`,
  `IdentifierConstraintRefusal` and `IdentifierLimitRefusal`.** No alias is kept. A caller that
  asked `refusal(text)` for a record catches the error `read` throws, whose `rule` and `index`, or
  `constraint` and `bound`, or `limit`, `bound` and `index`, are the record's; or gives the format a
  `readRefusal` of its own.
- Added: `readString` and `tryReadString`, the text as it is given; `readValue` and `tryReadValue`,
  what an `IdentifierValue` of the caller's, `(text, from, to, identifier)`, makes of it; and a
  range `from` to `to` of a larger string to every read, each index into the whole string. A range
  that is none is a `RangeError`, from the quiet reads too, and `null` is none: only `undefined` is
  an absent bound.
- Added: `write(text)`, which answers the text as it is given where `readString` reads it and
  refuses it where the read would, and `isWritable(text, from?, to?)`, which answers as `isValid`.
- Added: `readRefusal` and `writeRefusal`, objects of three functions, `syntax`, `length` and
  `limit`, each a method answering the error to throw, with the library's own
  `IDENTIFIER_READ_REFUSAL` and `IDENTIFIER_WRITE_REFUSAL`, and their types `IdentifierReadRefusal`
  and `IdentifierWriteRefusal`. A read's is handed the very string, the range, the format and the
  reason; a syntax refusal also the value the form made and the index into it, where the form
  changed the text, and otherwise `undefined` for each; a length refusal the value's length in code
  points. A write's `length` is handed no text.
- Added: `IdentifierConstraintError` carries `count`, the value's length in code points that its
  `bound` refused, beside the bound: the figure a caller's `length` refusal is handed.
- Changed: a profile made by hand, not by `identifierProfile` or `identifierProfileOf`, is checked
  where the format is made: a base or a form none this library has is a `RangeError`, and a set
  that is no array of whole numbers a `TypeError`, or a `RangeError` for a number that is no code
  point. 1.1's parser took such a profile and threw at every read. Every profile, the library's
  own included, is copied into a fresh frozen one, each set sorted and distinct, so
  `format.options.profile` is equal to the profile given and is not it; nothing the caller does to
  its profile after changes the format.
- Changed: a refusal's methods are read once, where the format is made, and called with the
  caller's object as `this`.
- Changed: `identifierProfile` and `identifierProfileOf` take a set only as a `string`, and
  anything else is a `TypeError`: 1.1 iterated whatever it was given, an array or an object of the
  caller's among them. A base or a form that is an object, a function or a symbol is named in the
  `RangeError` by its kind, "an object", so no `toString` of the caller's is called to word it, and
  a symbol is a `RangeError` where it was a `TypeError`; `normalize` names a form so too.
- Changed: a value function that answers `null` or `undefined` is a `TypeError`. No 1.1 read took
  one.
- Changed: the messages of `IdentifierConstraintError` and `IdentifierLimitError` name the format,
  "the format's maxLength" and "the most a format reads", in place of the parser. A message is no
  contract.
- The stated cases are read at the hub's `main`, ec686f6, at version 3 of the case format, where
  they were read at 9e02ea5, at version 2. Of the 2,478 cases, the 2,182 that hold no octets are
  asked, and the 296 of `octets` are skipped: the format reads a string. A write is asked of every
  case with an input and held to its whole answer, the text written or the refusal, with a length's
  count, through the library's refusal and a caller's. No answer of the library moved.

## 1.1.0 - 2026-12-17

- **Name two more versions where your code names each one.** The type `UnicodeVersion` gains
  `'15.0'` and `'15.1'`, so a `Record<UnicodeVersion, ...>`, or a `switch` that must cover the type,
  does not compile until it has both. `UNICODE_VERSIONS` begins at `'15.0'`, where it began at
  `'16.0'` ([#26](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/26)).
- **Read a refusal's rule and index, not its message, and quote the text yourself.** A refusal holds
  nothing of the text, and is safe to log: a message states the rule and the index, or the bound,
  where 1.0.1's began with the text in single quotes and named the character at fault `U+XXXX`. So
  `identifierViolation(names, '2nd_place').message` is `the character at index 0 cannot start an
identifier -- its Start characters are XID_Start and "_"`, where it was `'2nd_place': U+0032 at
index 0 cannot start an identifier -- its Start characters are XID_Start and '_'`, and a text not
  in the form is `the text is not in NFC form`. A caller that shows the text quotes it with
  `@ltr8/unicode-units`' `quote`, and one that names the character reads the violation's
  `codePoint`. A profile's added characters, which are the caller's, are still named, quoted by that
  quotation, in double quotes where they were in single. No field of a violation is removed: its
  `rule`, `index` and `codePoint` do not change
  ([#55](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/55)).
- Added: Unicode 15.0 and 15.1 are carried, beside 16.0, 17.0 and 18.0. `unicodeOf` and
  `unicodeVersionOf` take them, and each answers by its own version's tables and rules: at 15.0 a
  skeleton keeps the characters that render as nothing, which UTS #39 removes from 15.1
  ([#26](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/26)).
- Changed: on a host of Unicode 15.0 or 15.1, `unicodeRuntime` answers as that version does, and a
  report names it. It answered from 16.0's tables, and a report said `Unicode before 16.0`. No
  supported Node is such a host; a browser may be
  ([#26](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/26)).
- Changed: the package depends on `@ltr8/unicode-units`, the ltr8 library of a text's units, which
  counts a parser's lengths and quotes a profile's added characters. It depends on nothing outside
  the family ([#55](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/55)).
- **Added: `identifierParser`**, which makes a parser of one profile's identifiers. It puts a text
  in the profile's form, judges what that makes, and answers it: `parse`, `tryParse` and `isValid`,
  each of a whole text. No existing function changes, and none has a bound on a length
  ([#30](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/30),
  [#35](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/35)). It is the package's first
  error classes.
  - **Lengths.** `minLength` and `maxLength` count the value, not the text: the value is what the
    profile's form makes of the text, so under NFC `e` and U+0301 are one code point, which a
    `maxLength` of 1 reads and a `minLength` of 2 refuses, and under `NFKC_CASEFOLD` 128 soft
    hyphens are none. They count code points, as every port counts them, 256 by default and 2,048 at
    most: a character beyond U+FFFF counts one, and so does a lone surrogate. A constraint's message
    says "the value" ([#30](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/30),
    [#55](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/55)).
  - **A text over 8,192 code points is refused as a limit.** The parser reads at most 8,192 code
    points of a text, counted as it is given, before its form, whatever its options: a longer one is
    refused with an `IdentifierLimitError`, a `RangeError`, whose `limit` is `'INPUT_LENGTH'`,
    `bound` 8192 and `index` the string index of the 8,193rd code point. A limit is a refusal that
    no option moves: the receiver stores the text another way, or reads it with another reader
    ([#62](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/62)).
  - **More than 30 marks in a row are refused as a limit.** The run is counted in the text as it is
    given, before the form and under every form, `NONE` and `ASCII_CASEFOLD` among them. A character
    of `General_Category` `Mn`, `Mc` or `Me`, the host's, counts one, and so do U+FF9E and U+FF9F; a
    `Default_Ignorable_Code_Point` that is no mark neither counts nor ends a run; anything else ends
    it. The refusal is an `IdentifierLimitError` whose `limit` is `'MARKS_IN_A_ROW'`, `bound` 30 and
    `index` the string index of the run's first mark. A text that a form would put in order in time
    quadratic in a run, as one letter and 8,191 marks would, takes 46 to 90 ms to read without the
    limit, and is refused in about 0.26 ms. The hub's stated cases are pinned at a commit that holds
    the 342 of `choice-marks-in-a-row`
    ([#34](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/34)).
  - **Order.** A text is judged for the input ceiling; a lone surrogate; marks in a row; the form;
    the value's length, against `minLength` and then `maxLength`; the profile. A lone surrogate is
    refused before a length.
  - **Catch every refusal of a parse as one.** Each error `parse` throws is an
    `IdentifierParserError`, the type `IdentifierSyntaxError | IdentifierConstraintError |
IdentifierLimitError`, and `isIdentifierParserError(e)` tells one from anything else thrown.
    Each keeps its host class, a `SyntaxError` or a `RangeError`. A minor version may add a kind of
    refusal, as it may a rule, a constraint or a limit, so a caller that matches every kind keeps a
    default case ([#62](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/62)).
  - **A refusal holds the rule and an index into the caller's text, and no value.** An
    `IdentifierSyntaxError` and an `IdentifierSyntaxRefusal` have a `rule` and an `index`, the
    string index in the text as given of the character refused. Where the profile's form changed the
    text, it is the character written whose form holds the character refused: a run the form
    composes or reorders as one is answered by its start, and a character the form deletes is passed
    over to the next. A caller that wants the value has
    `normalize(parser.options.profile.normalization, text)` and `identifierViolation(profile,
value)?.index`. The index is found by normalizing O(log n) prefixes of the text, and not each
    ([#58](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/58)).
  - **A refusal of a length has its `bound`**, the `minLength` or `maxLength` in code points the
    value was held to, on the `IdentifierConstraintError` and on the `IdentifierConstraintRefusal`
    alike. A limit's message names the bound and the index and nothing of the text
    ([#62](https://github.com/ltr8-io/ltr8-unicode-identifier/issues/62)).
  - `parse` throws the errors above, and `refusal` answers the same as a record with no error made:
    an `IdentifierSyntaxRefusal`, `{ rule, index }`, an `IdentifierConstraintRefusal`, `{
constraint, bound }`, or an `IdentifierLimitRefusal`, `{ limit, bound, index }`.

## 1.0.1 - 2026-12-09

The first release of this package, at the version the project had reached: there is no 1.0.0 of it.
It validates identifiers by UAX #31, normalizes text by UAX #15, and finds names that look alike by
UTS #39, with the host's Unicode version and the tables of Unicode 16.0, 17.0 and 18.0.
