# @ltr8/unicode-identifier

`@ltr8/unicode-identifier` is a TypeScript library for validating names written in Unicode. It says
whether a string is a valid identifier, puts text into a form in which two spellings of one name are
equal, and finds names that look alike. It implements three Unicode standards:

- **Unicode Identifiers and Syntax** ([UAX #31](https://www.unicode.org/reports/tr31/)) says which
  characters may start a name and which may continue one, the rule behind the identifiers of most
  programming languages. An `IdentifierProfile` is that rule with the characters a format adds or
  leaves out.
- **Unicode Normalization Forms** ([UAX #15](https://www.unicode.org/reports/tr15/)) defines the
  forms in which equivalent spellings become one string: `é` may be a single character or an `e`
  followed by a combining accent, and the two are equal only once both are in the same form.
  `Normalization` is NFC, NFD, NFKC and NFKD, with `NFKC_Casefold` for names compared without case.
- **Unicode Security Mechanisms** ([UTS #39](https://www.unicode.org/reports/tr39/)) defends
  against names that deceive. It gives the characters recommended for identifiers, the skeleton
  that look-alike strings share, as `admin` does with the same word begun by the Cyrillic letter
  U+0430, and the restriction levels that limit how scripts mix in one name. These are members of
  a `Unicode` of one version, and a `ConfusableScope` checks a set of names.

It is the TypeScript port of ltr8-unicode-identifier, one library in several languages, whose hub
is [ltr8-io/ltr8-unicode-identifier](https://github.com/ltr8-io/ltr8-unicode-identifier). Every
port answers the same questions, and no port is the reference: the standards are. The project's
documentation is published at https://ltr8.io. The version released is 1.1.0, of the project's
version 1.1.

It differs from the [Java port](https://github.com/ltr8-io/ltr8-unicode-identifier-java) on purpose
in answering a property always as its host does, which the next section states.

## It answers as its host does, and says so

A JavaScript host carries one version of the Unicode Character Database, and which one is the
host's business: Node 24.3 carries Unicode 16.0 and a later Node 24 carries 17.0. This library asks
the host for every property the host can answer, and carries no table of one:

- `XID_Start`, `XID_Continue`, `ID_Start`, `ID_Continue`, `General_Category`, `Script`,
  `Script_Extensions`, `Default_Ignorable_Code_Point` and `White_Space`, through the property
  escapes of a regular expression;
- NFC, NFD, NFKC and NFKD, through `String.prototype.normalize`.

Both are ECMA-262 and neither is `Intl`. So a character a later Unicode version adds is no
identifier character on a host that does not carry that version, and a refusal that the host's data
decided names the version that judged:

```
the character at index 0 cannot start an identifier -- Unicode 16.0, the version of this host's character data, does not assign it
```

That message is the point. Two hosts on different Unicode versions can disagree about a name, and
no library can make them agree; what it can do is say which version answered, so that the reader
knows to change the host.

A table is carried only for what no host answers:

- **`Identifier_Status` and the confusables map**, UTS #39's two data files, once for each of
  Unicode 15.0, 15.1, 16.0, 17.0 and 18.0. They change between versions for characters that already
  existed, so each version has its own.
- **`Joining_Type`, `Canonical_Combining_Class` and `Indic_Syllabic_Category`**, which the rule for
  a joiner's context reads, at Unicode 18.0. A later version states them for the characters it adds
  and leaves the ones it had, so one table answers every host.
- **The names of the scripts**, at Unicode 18.0. A host says whether a character is of a script it
  is asked about and lists none, so the names are carried and the host is asked about those it
  knows.

Each is generated from the Unicode data files, byte for byte as unicode.org serves them.

## Requirements

- Node 24 or later, or a browser whose JavaScript engine carries Unicode 15.0 or later, the oldest
  version carried: Chrome or Edge 110, Firefox 110, or Safari 17 on macOS 14 or iOS 17. Safari
  answers the property escapes from data of its own and normalizes by the system's, so both must
  be of 15.0. The library uses no Node built-in and no DOM API.
- The tests run on Node. The browsers named are the first whose engine's source carries Unicode
  15.0, and the library has not been run in them.
- A host older than Unicode 15.0 is not supported. The library still answers there, from 15.0's
  tables and the host's older properties, and a report names the data `Unicode before 15.0`, but
  what it answers there is not promised.
- One dependency, `@ltr8/unicode-units`, of the same family, which counts a text in code points
  and quotes a profile's added characters where a message names them. Nothing outside the family.
- ESM and CommonJS builds, with type declarations for each.

```
npm install @ltr8/unicode-identifier
```

## A first look

An identifier profile says which strings are names: the UAX #31 shape
`Start Continue* (Medial Continue+)*`, each set drawn from a Unicode property and adjusted, and the
form the text must be in.

```ts
import { identifierProfile, identifierViolation, normalize } from '@ltr8/unicode-identifier';

const names = identifierProfile({ startAdd: '_', normalization: 'NFKC_CASEFOLD' });

identifierViolation(names, 'total_count'); // undefined
identifierViolation(names, 'Total')?.rule; // 'NOT_NORMALIZED'
identifierViolation(names, normalize('NFKC_CASEFOLD', 'Total')); // undefined: 'total'

const refused = identifierViolation(names, '2nd_place');
refused?.rule; // 'NOT_START_CHARACTER'
refused?.index; // 0
refused?.codePoint; // 0x32, the digit 2
refused?.message;
// the character at index 0 cannot start an identifier -- its Start characters are XID_Start and "_"
```

`identifierViolation` judges a name as it stands. A format takes the name as it was written, puts it
in the profile's form and answers the identifier:

```ts
import { identifierFormat } from '@ltr8/unicode-identifier';

const format = identifierFormat({ profile: names });
format.read('Total'); // 'total'
format.read('2nd_place'); // throws an IdentifierSyntaxError: rule 'NOT_START_CHARACTER', index 0
```

Two names that read alike share a skeleton, so a set of names can be checked for look-alikes:

```ts
import { unicodeRuntime } from '@ltr8/unicode-identifier';

const unicode = unicodeRuntime();
unicode.confusable('admin', 'аdmin'); // true: Cyrillic a
unicode.firstCollision(['order', 'payment', 'payrnent']);
// { first: 'payment', second: 'payrnent' }
```

## A tour by task

### Is this text an identifier?

`identifierProfile(declaration)` builds a profile, and with no declaration it is UAX #31's default
identifier in NFC. A caller states what differs:

| Member              | What it sets                                                                |
| ------------------- | --------------------------------------------------------------------------- |
| `start`, `continue` | The property each set is drawn from: `'XID'`, `'ID'`, `'ASCII'` or `'NONE'` |
| `startAdd`          | Characters added to Start, as the code points of a string                   |
| `continueAdd`       | Characters added to Continue                                                |
| `medial`            | Characters that may stand between two Continue characters                   |
| `exclude`           | Characters removed from every set                                           |
| `normalization`     | The form a name must be in                                                  |

Each set is given as a `string`, and is its code points; anything else is a `TypeError`, an array
or another iterable among them, and no iterator of the caller's is called. A base or a form that is
none of its names is a `RangeError`, a symbol among them; one that is an object, a function or a
symbol is named in the message by its kind, and none of its code is called.

It throws a `RangeError` for a profile that would admit nothing or admit ambiguously. The profile
built is a record of `startBase`, `continueBase`, the four sets as sorted code points, and
`normalization`.
`identifierProfileOf(declaration)` builds the same profile unchecked, and
`profileIncoherence(profile)` lists what is wrong with one without throwing.

`identifierViolation(profile, text)` returns the `Violation` or `undefined`. A violation carries
its `rule`, the string `index` and `codePoint` where there is one, and a `message` a person can
read, which states the rule and the index and holds nothing of the text. The text is judged in the
profile's form and is never normalized for the caller: text not in the form is `NOT_NORMALIZED`,
so the name stored is the name compared.

```ts
const header = identifierProfile({
  start: 'ASCII',
  continue: 'ASCII',
  medial: '-',
  normalization: 'ASCII_CASEFOLD',
});
identifierViolation(header, 'content-type'); // undefined
identifierViolation(header, 'content--type');
// { rule: 'MEDIAL_AFTER_MEDIAL', index: 8, codePoint: 45,
//   message: 'the character at index 8 follows another medial character' }
```

`identifierEnd(profile, text, from)` is where the name that starts at an index ends, for a
tokenizer, or that index where none starts. It judges the shape alone, and `identifierViolation`
the form and the joiner contexts of the name found.

`profileStart`, `profileContinue` and `profileMedial` are a profile's character classes,
`profileAdmits` their union and `profileAdds` whether a code point is one of the profile's own
additions. `isXidStart`, `isXidContinue`, `isIdStart` and `isIdContinue` are the bare properties.

Every profile applies UTS #39 §3.1.1.1's rule for a joiner: ZWNJ and ZWJ are `XID_Continue` from
Unicode 15.1, so a bare profile would admit them anywhere, and they are invisible.
`joinerPermitted(text, index)` is that rule for the `ZWNJ` or `ZWJ` at an index: admitted where it
shapes the text, as between two joining Arabic letters or after an Indic virama, and refused inside
`ad<ZWNJ>min`.

On a host of Unicode 15.0 no profile admits a joiner. UAX #31 for that version says the two "are not
in XID_Continue", so a name that holds one is refused as `NOT_IDENTIFIER_CHARACTER`, the message
naming the version that judged, and a profile may not add one, as it may add no invisible character.

### Which identifier is this text?

`identifierFormat({ profile, minLength, maxLength, readRefusal, writeRefusal })` makes a format,
once, which then reads a text in one call, and writes one. It puts the text in the profile's form,
judges the length of what that makes and then what it is, as `identifierViolation` does, and answers
it: the value. Compare and keep the value answered, never the text: `e` and U+0301 read, under a
profile in NFC, as the one character `é`. Each option left out is its default: the profile
`identifierProfile()`, UAX #31's default identifier in NFC; `minLength` 0; `maxLength` 256; and the
library's refusals. `STANDARD_IDENTIFIER_FORMAT` is the format of no option.

A profile is best made by `identifierProfile` or `identifierProfileOf`. One made by hand is checked
where the format is made, each member read once: a base or a form none this library has is a
`RangeError`, and a set that is no array of whole numbers a `TypeError`, or a `RangeError` for a
number that is no code point. The format keeps no object of the caller's, a profile of the
library's included: what was read is copied into a fresh frozen profile, each set a fresh frozen
array, sorted and distinct, and that copy is the one `options.profile` answers and every read
judges by. So a read never meets a bad profile: a getter, a proxy or an accessor in a set that
answers otherwise after the format is made changes nothing of it, and no method of a set of the
caller's is called.

A text is judged in this order, and refused for the first that refuses it:

1. its length against the input ceiling of 8,192 code points, before anything else is asked of it;
2. a lone surrogate, at the first;
3. more than 30 marks in a row, as the text is written;
4. it is put in the profile's form, which refuses nothing;
5. the value's length against `minLength`, then against `maxLength`;
6. the value, by the profile.

| Member                                  | Answers                                                                |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `read(text, from?, to?)`                | the identifier, or throws what the read refusal answers                |
| `tryRead(text, from?, to?)`             | the identifier, or `undefined` where the text is refused               |
| `readString(text, from?, to?)`          | the text as it is given, where `read` reads it                         |
| `tryReadString(text, from?, to?)`       | the text as it is given, or `undefined`                                |
| `readValue(text, value, from?, to?)`    | what `value(text, from, to, identifier)` makes, where `read` reads it  |
| `tryReadValue(text, value, from?, to?)` | the same, or `undefined`                                               |
| `isValid(text, from?, to?)`             | whether the text reads                                                 |
| `write(text)`                           | the text as it is given, where `readString` reads it, or throws        |
| `isWritable(text, from?, to?)`          | whether `write` would answer the text: as `isValid` answers            |
| `options`                               | the profile and the lengths the format reads by, each default in force |

Every read takes a whole string or the range `from` to `to` of one, string indexes, and judges the
range as it would the string it holds; every index it gives is into the whole string. A range that
is not one, `from` above `to`, past the end or no whole number, throws a `RangeError`, from the
quiet reads too. Only `undefined` is an absent bound: `null` is no whole number, and is a
`RangeError`. A quiet read answers `undefined`, and `isValid` `false`, for a text that is no
string; a read that throws throws a `TypeError`. `readValue`'s `value` is called once, after the
whole range is judged, and only where it reads; it may not answer `null` or `undefined`, a
`TypeError`.

`write(text)` answers `text` as it is given, so that `readString` of what is written is the same
text and `read` the same identifier; it refuses a text where `readString` would, for the same
reason at the same index. An identifier is a text already, so it is the write of the value and of
the text both. The identifier read need not be written: where its form lengthens a run of marks
past 30, the identifier a format answers is refused when it is written or read again (More than 30
marks in a row, below). A JavaScript string is immutable and has no builder, so a write answers the
text and the caller joins it.

`isWritable`, like `isValid`, never throws for the value it is given, but what the caller's own
code throws: it answers `false` for what is no string, where `write` throws a `TypeError`. No check
or read calls the caller's code for it, so here nothing does throw: a `Uint8Array`, a view over a
detached or shrunk buffer, an `Array` and a revoked proxy are each no string, and a check answers
`false` for each, a quiet read `undefined`. This port reads no octets. A range that is not one is
the caller's fault, and throws a `RangeError` from `isWritable` as from every read.

Every figure a format answers or hands a refusal is a `number`, since every value one can take is a
safe integer: an index, `from` and `to`, a count and a bound, each at most 65,536. No figure is a
`bigint`.

A refusal is one of three kinds, none a kind of another:

- **The text is no identifier of the profile.** A read throws an `IdentifierSyntaxError`, with a
  `rule` and an `index`. The rule is `'EMPTY'`, `'NOT_START_CHARACTER'`,
  `'JOINER_OUT_OF_CONTEXT'`, `'MEDIAL_AFTER_MEDIAL'`, `'NOT_IDENTIFIER_CHARACTER'` or
  `'MEDIAL_AT_END'`. `index` is a string index into the text as the caller wrote it, and nothing of
  the form's value is held. Where the form changed the text, it is the start of the character
  written whose form holds the character refused: a run the form composes or reorders as one, `e`
  and U+0301 in NFC, is answered by its start, and a character the form deletes, a soft hyphen in
  `NFKC_CASEFOLD`, is passed over to the next. The format finds it by normalizing O(log n) prefixes
  of the text, and not each: a text of 8,192 code points, refused at its last, is put in the form
  15 times. A refusal for an empty value is at the range's start, 0 for a whole text. A lone
  surrogate is refused before anything but the input ceiling is asked of the text, whatever the
  form would make of it. A minor version may add a rule; a caller that matches every rule keeps a
  default case. A refusal of a caller's own is handed the value and the index into it (A caller's
  refusal, below).
- **The format declines the length of the value**, and has judged nothing else of it. A read
  throws an `IdentifierConstraintError`, with a `constraint`, `'MIN_LENGTH'` or `'MAX_LENGTH'`, a
  `count`, the value's length, and a `bound`, the `minLength` or `maxLength` the value was held
  to, each in code points. A refused write's `count` is the length of the text it would have
  written. A minor version
  may add a constraint; a caller that matches every constraint keeps a default case.
- **The text is more than a format reads**, a limit that no option moves: store the text another
  way, or read it with another reader. A read throws an `IdentifierLimitError`, a `RangeError`,
  with a `limit`, a `bound` and an `index`, a string index. The limit is `'INPUT_LENGTH'` where the
  text is more than 8,192 code points, the `bound`, and the index is that of its 8,193rd code
  point; or `'MARKS_IN_A_ROW'` where it has more than 30 marks in a row, the `bound`, and the index
  is that of the run's first mark. Nothing else of the text was judged, but that a text refused for
  its marks was first searched for a lone surrogate, and has none. A minor version may add a limit;
  a caller that matches every limit keeps a default case.

Each error is an `IdentifierParserError`, the type `IdentifierSyntaxError |
IdentifierConstraintError | IdentifierLimitError`, and `isIdentifierParserError(e)` tells one from
anything else thrown, such as the `RangeError` of options no format can be made with. `instanceof`
narrows over the union. A minor version may add a kind of refusal, as it may a rule, a constraint or
a limit, so a caller that matches every kind keeps a default case.

```ts
try {
  format.read(text);
} catch (e) {
  if (!isIdentifierParserError(e)) throw e;
  if (e instanceof IdentifierSyntaxError) {
    e.rule; // 'NOT_START_CHARACTER', and so on
  } else if (e instanceof IdentifierConstraintError) {
    e.constraint; // 'MIN_LENGTH' or 'MAX_LENGTH'
    e.bound; // the length the value was held to
  } else if (e instanceof IdentifierLimitError) {
    e.limit; // 'INPUT_LENGTH' or 'MARKS_IN_A_ROW'
    e.bound; // 8192 code points, or 30 marks in a row
    e.index; // where the text passes it, or where the run starts
  }
}
```

A refusal holds nothing else of the text. A message states the rule and the index, the option and
its bound, or the limit's bound and the index, and no error has a cause, so each is safe to log.

#### A caller's refusal

A format throws what its refusal answers. `readRefusal` and `writeRefusal` are objects of three
functions, each answering the error to throw, and each called only where a read or a write that
throws refuses: a quiet read and a check call none. The library's are `IDENTIFIER_READ_REFUSAL` and
`IDENTIFIER_WRITE_REFUSAL`, frozen; a caller that words one kind spreads them for the rest. Each
method is read once, where the format is made, and called with the caller's object as `this`; a
method changed after, or a getter that answers another function, changes nothing of the format. A
read's refusal is handed the very string the read was given, the range and the format, and each
index into the whole string; a write's `syntax` and `limit` the caller's own string, and its
`length` no text.

| Method                                                                | Reached where                                         |
| --------------------------------------------------------------------- | ----------------------------------------------------- |
| read `syntax(text, from, to, format, rule, index, value, valueIndex)` | the range is no identifier                            |
| read `length(text, from, to, format, constraint, count, bound)`       | the format declines the value's length, `count`       |
| read `limit(text, from, to, format, limit, bound, index)`             | the range passes a limit                              |
| write `syntax(text, format, rule, index, value, valueIndex)`          | the text is no identifier                             |
| write `length(format, constraint, count, bound)`                      | the format declines the value's length; no text given |
| write `limit(text, format, limit, bound, index)`                      | the text passes a limit                               |

`value` is what the profile's form made of the range, where that is not the text the range holds,
and `valueIndex` the index of the character refused in it; otherwise each is `undefined`, and so
wherever the range holds a lone surrogate. An `EMPTY` of a range the form emptied is handed the
value `''` at 0. A caller that shows the text quotes it itself:

```ts
import { quote } from '@ltr8/unicode-units';

const quoting = identifierFormat({
  profile: names,
  readRefusal: {
    ...IDENTIFIER_READ_REFUSAL,
    syntax: (text, from, to, _format, rule, index) =>
      new SyntaxError(`${quote(text.slice(from, to))}: ${rule} at ${String(index - from)}`),
  },
});
quoting.read('a--b'); // throws SyntaxError: "a--b": NOT_IDENTIFIER_CHARACTER at 1
```

**A length is in code points**, so that every port of the library refuses the same texts: a
character beyond U+FFFF counts one, and so does a lone surrogate. Two lengths are judged:

- **The value's**, what the form makes of the text, against `minLength` and `maxLength`. A value
  may be 256 code points unless `maxLength` says otherwise, from 1 to 2,048, and `minLength` is 0
  unless it is set. The value may be longer or shorter than the text: `e` and U+0301 are one code
  point in NFC, U+FDFA is 18 in NFKC, and a soft hyphen is none in `NFKC_CASEFOLD`.
- **The text's**, as it is given, against the input ceiling of 8,192 code points, which no option
  sets or moves. It bounds what a form is asked to do, and so the time of a read, whatever the
  text and whatever the format's options.

**More than 30 marks in a row** is a limit too, which no option and no form moves: it holds under
`NONE` and `ASCII_CASEFOLD` as under the rest. The text is counted as it is written, before its
form. A character whose `General_Category` is `Mn`, `Mc` or `Me` counts one, as the host has it,
and so do U+FF9E and U+FF9F, which NFKC makes marks. A default ignorable character that is no mark,
a soft hyphen or a joiner, neither counts nor ends a run, since `NFKC_CASEFOLD` removes it; one
that is a mark, as U+034F and the variation selectors are, counts. Anything else ends a run. The
figure is UAX #15's Stream-Safe Text Format's, but this counts otherwise than it does: a mark by its
category and not its combining class, and the text and not its NFKD, so 16 of U+0344 read, whose
NFD is 32 marks. So a value need not read again: where its form lengthens a run past 30, the
value a format answers is refused when it is read again, as `q`, U+FF9E, U+FF9F, U+034E and 27 of
U+0344 is, whose value holds 57 marks in a row under every form that decomposes. The run is judged
after a lone surrogate, which is refused first wherever it stands, and before the form.

The limit bounds the form's sort of marks into their canonical order, which takes the host time that
grows with the square of a run. One letter and 8,191 marks in the reverse of their order, which a
form sorts in about 46 ms over two combining classes and 90 ms over 24, is refused at the run's
first mark in about 0.26 ms, under every form. With no run past 30, the longest a form sorts is 63
marks in a row, which U+1F82 and 30 of U+0344 reach: that text reads in 0.02 ms or less under every
form, and repeated to the ceiling it is refused for `maxLength` in 4.2 ms under `NFKC_CASEFOLD` and
0.4 ms or less under the others. The slowest text found at the ceiling is 8,192 of U+FDFA, 31 ms
under `NFKC_CASEFOLD` and 0.3 ms or less under the others, and letters of ASCII take 0.05 ms or
less. A text over the ceiling is refused before its form is asked for, in no time that grows with
it. Each figure is the best of 200 reads, on Node 24.3.0 on an Apple M3 Max.

### Is this character space, or invisible?

```ts
isWhitespace(0xa0); // true: no-break space, Unicode's White_Space
isPatternWhitespace(0xa0); // false
isPatternWhitespace(0x200e); // true: LEFT-TO-RIGHT MARK
isDefaultIgnorable(0xad); // true: soft hyphen
joiningType(0x628); // 'DUAL_JOINING': ARABIC LETTER BEH
isVirama(0x94d); // true: DEVANAGARI SIGN VIRAMA
scriptOf(0x430); // 'Cyrillic'
```

`isPatternWhitespace` is the eleven characters a syntax following UAX #31 reads as space between
tokens, a set that never changes. `isDefaultIgnorable` is a character rendered as nothing where it
is not supported, so that text holding one can read as the text without it. A script is named by
the long name the Unicode Character Database gives it, `'Latin'` and `'Old_Italic'`, and
`scriptNamed(name)` is that name where the host knows a script by it.

### Which form do I compare in?

`Normalization` is `'NONE'`, `'NFC'`, `'NFD'`, `'NFKC'`, `'NFKD'`, `'NFKC_CASEFOLD'` or
`'ASCII_CASEFOLD'`. `normalize(form, text)` puts text into the form and `isNormalized(form, text)`
says whether it already is. `nfc`, `nfd`, `nfkc`, `nfkd`, `nfkcCasefold` and `asciiCasefold` are
the same forms as functions of the text alone, and `isNfc` the commonest question.

```ts
normalize('NFKC', 'ﬁle'); // 'file', from the fi ligature
normalize('NFKC_CASEFOLD', 'Straße'); // 'strasse'
normalize('ASCII_CASEFOLD', 'Content-Type'); // 'content-type'
isNormalized('NFC', 'café'); // false: e and a combining acute
```

`NFKC_CASEFOLD` is Unicode's `toNFKC_Casefold`, derived from the host's normalization and case
mappings and not from `toLowerCase` alone: it removes the default ignorable characters, folds
Cherokee to uppercase and sharp s to `ss`. `ASCII_CASEFOLD` maps `A` to `Z` and nothing else.

### Does this name read like another?

`unicode.skeleton(text)` is UTS #39's skeleton: two strings are confusable exactly when their
skeletons are equal. `unicode.confusable(first, second)` asks it of two strings, a string never
being confusable with itself. `unicode.firstCollision(names)` checks a whole set, and a
`ConfusableScope` takes names one at a time: `add(name)` reports the earlier name it reads alike
with, `lookAlike(name)` asks the same and adds nothing, and `size()` counts the names held.

```ts
const keys = unicodeRuntime().confusableScope();
keys.add('l0g'); // undefined
keys.add('I0g'); // { first: 'l0g', second: 'I0g' }
```

A skeleton folds no case, so `PayPal` and `paypal` are not confusable: fold names compared without
regard to case first, with `NFKC_CASEFOLD`. From Unicode 15.1 a skeleton leaves out the characters
that render as nothing, so a soft hyphen or a joiner inside a name does not tell it from the name
without one. At 15.0 UTS #39 has no such step, and each stays in the skeleton.

### Should this character be in a name at all?

`unicode.isIdentifierAllowed(codePoint)` is UTS #39's General Security Profile, which drops
obsolete, technical and limited-use characters. `unicode.restrictedCharacter(text, profile)`
applies it to a name, counting the profile's own additions as allowed, and returns a
`RESTRICTED_CHARACTER` violation or `undefined`.

### May these scripts mix?

`unicode.restrictionLevel(text)` is the tightest of UTS #39 §5.2's levels a text meets, and
`unicode.admits(level, text)` whether it meets one.

```ts
unicode.restrictionLevel('abc'); // 'ASCII_ONLY'
unicode.restrictionLevel('café'); // 'SINGLE_SCRIPT'
unicode.restrictionLevel('Tokyo東京ト'); // 'HIGHLY_RESTRICTIVE': Latin, Han and Katakana
unicode.restrictionLevel('aก'); // 'MODERATELY_RESTRICTIVE': Latin with Thai
unicode.restrictionLevel('аdmin'); // 'MINIMALLY_RESTRICTIVE': Latin with Cyrillic

unicode.admits('HIGHLY_RESTRICTIVE', 'аdmin'); // false
unicode.admits('HIGHLY_RESTRICTIVE', 'аdmin', [['Latin', 'Cyrillic']]); // true
unicode.scripts('аdmin'); // ['Cyrillic', 'Latin'], for a refusal to name
```

The levels are judged by UTS #39 §5.1's resolved script sets over each character's
`Script_Extensions`, so the prolonged sound mark U+30FC, used in Hiragana and Katakana alike, is of
either. A third argument admits combinations of scripts beside a level's own.

Without a profile these judge a level's script conditions alone. With one, `admits(level, text,
profile)` and `restrictionLevel(text, profile)` judge the level entire: at every level below
`UNRESTRICTED`, no restricted character either.

### Which Unicode version is answering?

| Function             | The `Unicode` it returns                                 |
| -------------------- | -------------------------------------------------------- |
| `unicodeRuntime()`   | The version of the host's character data: the one to use |
| `unicodeOf(version)` | One of `UNICODE_VERSIONS`, whatever the host             |
| `unicodeLatest()`    | The newest version carried                               |

`unicodeVersionOf('17.0')` reads a version as text. A forced version changes UTS #39's two tables
and the rules of UTS #39 that changed with the version, and no property the host answers. So it
answers as that version does only for text whose every character both it and the host assign and
give the same properties. `Script_Extensions` is the one that tells: Unicode 16.0 gave many
combining marks the scripts they are used with, so Hebrew with U+0301 is of a single script on a
host of 15.1 and not on one of 16.0, whatever version is forced.

`hostUnicodeVersion()` is the carried version the host's data is, found by asking the host about
the code points each version newly assigns, and `describeHostUnicode()` how a report names it:
`Unicode 16.0`. `hostJudgement(codePoint)` is what a refusal by a host property adds when the
host's version does not assign the character.

## The public surface

| Task                       | Exports                                                                                                                                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Settle a Unicode version   | `unicodeRuntime`, `unicodeOf`, `unicodeLatest`, `unicodeVersionOf`, `UNICODE_VERSIONS`, `Unicode`, `UnicodeVersion`                                                                                                                                                                   |
| Know the host              | `hostUnicodeVersion`, `detectUnicodeVersion`, `describeHostUnicode`, `hostJudgement`, `DetectedUnicodeVersion`                                                                                                                                                                        |
| Declare a profile          | `identifierProfile`, `identifierProfileOf`, `profileIncoherence`, `IdentifierProfile`, `IdentifierProfileDeclaration`, `IdentifierBase`                                                                                                                                               |
| Judge a name               | `identifierViolation`, `identifierEnd`, `Violation`, `ViolationRule`                                                                                                                                                                                                                  |
| Read and write a name      | `identifierFormat`, `STANDARD_IDENTIFIER_FORMAT`, `IdentifierFormat`, `IdentifierFormatOptions`, `ResolvedIdentifierFormatOptions`, `IdentifierValue`                                                                                                                                 |
| A format's refusal         | `IDENTIFIER_READ_REFUSAL`, `IDENTIFIER_WRITE_REFUSAL`, `IdentifierReadRefusal`, `IdentifierWriteRefusal`, `IdentifierSyntaxError`, `IdentifierConstraintError`, `IdentifierLimitError`, `IdentifierParserError`, `isIdentifierParserError`, `IdentifierConstraint`, `IdentifierLimit` |
| A profile's character sets | `profileStart`, `profileContinue`, `profileMedial`, `profileAdmits`, `profileAdds`                                                                                                                                                                                                    |
| Normalize                  | `normalize`, `isNormalized`, `nfc`, `isNfc`, `nfd`, `nfkc`, `nfkd`, `nfkcCasefold`, `asciiCasefold`, `Normalization`                                                                                                                                                                  |
| Look-alikes                | `Unicode.skeleton`, `confusable`, `firstCollision`, `confusableScope`; `ConfusableScope`, `ConfusableCollision`                                                                                                                                                                       |
| Restricted characters      | `Unicode.isIdentifierAllowed`, `restrictedCharacter`                                                                                                                                                                                                                                  |
| Scripts and levels         | `Unicode.restrictionLevel`, `admits`, `scripts`, `scriptExtensions`; `RESTRICTION_LEVELS`, `restrictsScripts`, `restrictsCharacters`, `RestrictionLevel`, `ScriptCombination`                                                                                                         |
| Character properties       | `isXidStart`, `isXidContinue`, `isIdStart`, `isIdContinue`, `isDefaultIgnorable`, `isWhitespace`, `isPatternWhitespace`, `isVirama`, `joiningType`, `JoiningType`, `scriptOf`, `scriptNamed`, `ScriptId`                                                                              |
| Joiners                    | `joinerPermitted`, `ZWNJ`, `ZWJ`                                                                                                                                                                                                                                                      |

That is the whole of it. The tables, their encoding and the resolution of scripts are not exported.

## Rules a newcomer meets

- **A code point is a number, and an index is a string index.** `Violation.index` is what
  `String.prototype.codePointAt` takes, so it counts a character beyond the Basic Multilingual Plane
  as two.
- **A number that is no code point has no property.** Every property is `false` of `-1`, `NaN`,
  `0x110000` and `65.5`, and such a number is of the script `'Unknown'`.
- **A wrong argument is a `RangeError`**: a version not carried, a form, a base, a level or a script
  that is none the library names, an incoherent profile, a length no format can have, an index
  or a range outside the text. A value misspelled is refused and never read as another. To a
  format, a length that is no number, a refusal lacking a function, or a text that is no string
  given to a read that throws or to `write`, is a `TypeError`.
- **A refusal holds nothing of the input**, but a violation's `codePoint`.
  A message states the rule and the index, an option and its bound, or a limit's bound and the
  index, and names no character of the text, and no error has a cause, so a refusal is safe to
  log. What a caller gave, a profile's characters and a wrong argument, may be stated. A caller
  that shows its text quotes it with `@ltr8/unicode-units`' `quote`.
- **Nothing is refused for you, but by a format's reads and its write.** Each throws what its
  refusal answers, by default one of the library's three error classes. Everywhere else a violation
  is a value returned. Which profile, form
  and level apply, and what to do with a refusal, are the caller's policy.
- **A profile and a `Unicode` are immutable**, and a `Unicode`'s members are functions that hold
  it, so each may be passed on its own. An answer that is kept is frozen: the scripts of a code
  point are one array, handed to every caller that asks.
- **The first question about a version or a script costs a few milliseconds**, the host being asked
  once and a table decoded once; the answers are kept.

## Where this differs from the Java

- `Script_Extensions` is the host's here whatever version is forced, where the Java carries it for
  each version. So `unicodeOf` forces UTS #39's two tables and its rules, and the Java's forced
  version the scripts a character is used with as well. The identifier properties,
  General_Category, Script and the normalization forms are the platform's in both.
- On a host of Unicode 15.0 ZWNJ and ZWJ are in no identifier property, as Unicode 15.0 has it,
  where the Java answers that they are `XID_Continue` and `ID_Continue` on every JDK.
- A profile is declared by a record where the Java has a builder, and what the Java's profile and
  `Unicode` answer as methods are functions taking the profile, or members of a `Unicode`.
- A format's write answers the text, where the Java's appends it to a `StringBuilder`, and its
  refusals are handed `value` as a string or `undefined`, where the Java's are handed an
  `Optional`. Its range is the last two arguments, optional, where the Java's comes before the value
  function. The message of its refusal of a character that cannot start a name says why and which
  Unicode version judged, and names no character of the text, where the Java's says no more than
  the rule and the index.
- An absent answer is `undefined` where the Java's is `Optional.empty`, and a violation with no
  place has no `index` where the Java's is `-1`. So a refusal of a range the form left as it was
  is handed `valueIndex` `undefined`, where the Java's is handed -1.
- A script is its Unicode Character Database name as a string, JavaScript having no
  `Character.UnicodeScript`.
- A level, the scripts of a text and `admits` judge a whole text, where the Java also takes a
  range of one.
- `profileStart`, `profileContinue`, `profileMedial`, `profileAdmits` and `profileAdds` are the
  Java profile's `isStart`, `isContinue`, `isMedial`, `isIdentifierCharacter` and `adds`.
- `hostUnicodeVersion`, `detectUnicodeVersion`, `describeHostUnicode` and `hostJudgement` have no
  Java counterpart.

## Moving from 1.1

The parser is removed, and no alias is kept. Each removed name, and what replaces it:

| 1.1                                                                                         | Now                                                                                                |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `identifierParser({ profile, minLength, maxLength })`                                       | `identifierFormat({ profile, minLength, maxLength })`; the profile may be left out                 |
| `identifierParser({ profile: identifierProfile() })`                                        | `STANDARD_IDENTIFIER_FORMAT`                                                                       |
| `IdentifierParser`, `IdentifierParserOptions`                                               | `IdentifierFormat`, `IdentifierFormatOptions`                                                      |
| `parser.parse(text)`, `parser.tryParse(text)`, `parser.isValid(text)`                       | `format.read(text)`, `format.tryRead(text)`, `format.isValid(text)`                                |
| `parser.refusal(text)`, a record                                                            | the error `format.read` throws, whose members are the record's; or a `readRefusal` of the caller's |
| `IdentifierRefusal`, `IdentifierSyntaxRefusal`                                              | `IdentifierSyntaxError`, whose `rule` and `index` the record held                                  |
| `IdentifierConstraintRefusal`                                                               | `IdentifierConstraintError`, whose `constraint` and `bound` the record held, and now its `count`   |
| `IdentifierLimitRefusal`                                                                    | `IdentifierLimitError`, whose `limit`, `bound` and `index` the record held                         |
| `parser.options`                                                                            | `format.options`, the same three members                                                           |
| a set given to `identifierProfile` or `identifierProfileOf` as an array or another iterable | a `string` of its code points; anything else is a `TypeError`                                      |
| a symbol given as a base or a form, a `TypeError`                                           | a `RangeError`, as any other value that is none of the names                                       |

Every read answers each text as the parser of the same options did, for the same rule at the same
index.

## Building

```bash
./scripts/fetch-references.sh   # the Unicode data files and the hub's stated cases, pinned
npm ci
npm run typecheck
npm run lint
npm run format:check
npm run check:tables            # the tables are what the data files give
npm test
npm run build
npm run check:package
npm run smoke
```

## Issues and contributions

Every port of the project answers the same questions. The ports agree on `MAJOR.MINOR`, and the
patch is each port's own: every port at one `MAJOR.MINOR` has the same surface and gives the same
answers on hosts of one Unicode version, but for the
[differences the hub lists](https://github.com/ltr8-io/ltr8-unicode-identifier/blob/main/docs/differences.md).

A problem with this library, or with the project, is reported at the hub's
[issues](https://github.com/ltr8-io/ltr8-unicode-identifier/issues), whichever port it concerns.
Pull requests are not accepted here: the ports must answer alike, so a change is made by the
project in every port at once, from an issue at the hub, and a pull request to one port leaves the
others behind. The hub's
[CONTRIBUTING.md](https://github.com/ltr8-io/ltr8-unicode-identifier/blob/main/CONTRIBUTING.md)
says what to report and what happens to it.

## Licence

Copyright (c) 2026, [Litterat Pty Ltd](https://litterat.io).

Apache-2.0. The tables are derived from data files of the Unicode Character Database and of UTS
#39, published under the Unicode License V3, whose notice accompanies the package as
`LICENSE-unicode.txt`.
