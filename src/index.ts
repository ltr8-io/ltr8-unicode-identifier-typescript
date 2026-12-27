/**
 * Unicode identifiers: UAX #31's identifier syntax as profiles a caller declares, and UTS #39's
 * security mechanisms over the names they admit -- identifier status, confusable skeletons, the
 * joining-control contexts and the restriction levels -- with the normalization forms and the
 * character properties those rules read.
 *
 * A property the host's character data answers is the host's, and a refusal the host decided
 * names the Unicode version that judged. A table is carried only for what no host answers:
 * UTS #39's two tables for each Unicode version carried, and the joining properties.
 *
 * This is the whole surface. It states what the Unicode standards say a code point or a text is
 * and decides what a caller's chosen profile or level admits; which profile, form or level
 * applies is a policy, and lives with the caller.
 */

// The Unicode versions carried, and the host's.
export {
  UNICODE_VERSIONS,
  unicodeLatest,
  unicodeOf,
  unicodeRuntime,
  unicodeVersionOf,
  type Unicode,
  type UnicodeVersion,
} from './version.js';
export {
  describeHostUnicode,
  detectUnicodeVersion,
  hostJudgement,
  hostUnicodeVersion,
  type DetectedUnicodeVersion,
} from './host-version.js';

// Identifier profiles (UAX #31) and what is wrong with a text under one.
export {
  identifierEnd,
  identifierProfile,
  identifierProfileOf,
  identifierViolation,
  profileAdds,
  profileAdmits,
  profileContinue,
  profileIncoherence,
  profileMedial,
  profileStart,
  type IdentifierBase,
  type IdentifierProfile,
  type IdentifierProfileDeclaration,
  type Violation,
  type ViolationRule,
} from './identifier-profile.js';

// A format of one profile's identifiers: the form, the profile and a bound on the length, in one
// object that reads and writes.
export {
  IDENTIFIER_READ_REFUSAL,
  IDENTIFIER_WRITE_REFUSAL,
  IdentifierConstraintError,
  IdentifierLimitError,
  IdentifierSyntaxError,
  STANDARD_IDENTIFIER_FORMAT,
  identifierFormat,
  isIdentifierParserError,
  type IdentifierConstraint,
  type IdentifierFormat,
  type IdentifierFormatOptions,
  type IdentifierLimit,
  type IdentifierParserError,
  type IdentifierReadRefusal,
  type IdentifierValue,
  type IdentifierWriteRefusal,
  type ResolvedIdentifierFormatOptions,
} from './identifier-format.js';

// Confusable names (UTS #39 §4) and restriction levels (§5.2).
export type { ConfusableCollision, ConfusableScope } from './skeleton.js';
export {
  RESTRICTION_LEVELS,
  restrictsCharacters,
  restrictsScripts,
  type RestrictionLevel,
  type ScriptCombination,
} from './restriction-level.js';

// The forms a text is put into before it is judged or compared.
export { isNfc, nfc } from './nfc.js';
export {
  asciiCasefold,
  isNormalized,
  nfd,
  nfkc,
  nfkcCasefold,
  nfkd,
  normalize,
  type Normalization,
} from './normalization.js';

// The character properties the rules above read.
export { isIdContinue, isIdStart, isXidContinue, isXidStart } from './xid.js';
export { isDefaultIgnorable, isPatternWhitespace, isWhitespace } from './properties.js';
export { ZWJ, ZWNJ, joinerPermitted, joiningType, type JoiningType } from './joining-controls.js';
export { isVirama } from './joining-tables.js';
export { scriptNamed, scriptOf, type ScriptId } from './script.js';
