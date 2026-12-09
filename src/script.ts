import { hostPropertyIfKnown } from './host.js';
import { SCRIPT_NAMES } from './script-tables.js';

/**
 * The `Script` and `Script_Extensions` properties (UAX #24), over the host's character data.
 *
 * A host says whether a code point is of a script it is asked about and names no script itself,
 * so the scripts are listed and each code point is asked about them in turn. The list is the
 * scripts of the newest Unicode version carried (`script-tables.ts`). A host of an earlier version
 * knows fewer and is asked about those; a host of a later one answers {@link SCRIPT_UNKNOWN} for
 * a code point of a script it adds.
 */

/**
 * A script, by the long name the Unicode Character Database gives the value of its `Script`
 * property: `'Latin'`, `'Cyrillic'`, `'Old_Italic'`.
 */
export type ScriptId = string;

/** Punctuation, digits and symbols every script shares. */
export const SCRIPT_COMMON: ScriptId = 'Common';

/** A combining mark, which takes the script of the character it follows. */
export const SCRIPT_INHERITED: ScriptId = 'Inherited';

/** A code point of no script: unassigned, private use, or a surrogate. */
export const SCRIPT_UNKNOWN: ScriptId = 'Unknown';

export const SCRIPT_LATIN: ScriptId = 'Latin';
export const SCRIPT_HAN: ScriptId = 'Han';
export const SCRIPT_HIRAGANA: ScriptId = 'Hiragana';
export const SCRIPT_KATAKANA: ScriptId = 'Katakana';
export const SCRIPT_BOPOMOFO: ScriptId = 'Bopomofo';
export const SCRIPT_HANGUL: ScriptId = 'Hangul';
export const SCRIPT_CYRILLIC: ScriptId = 'Cyrillic';
export const SCRIPT_GREEK: ScriptId = 'Greek';
export const SCRIPT_HEBREW: ScriptId = 'Hebrew';

/**
 * The scripts asked about first: the three most text is in, then no script at all, which is most
 * of the code space and so is settled early.
 */
const ASKED_FIRST: readonly ScriptId[] = [
  SCRIPT_COMMON,
  SCRIPT_INHERITED,
  SCRIPT_LATIN,
  SCRIPT_UNKNOWN,
];

/** Every script named, in the order a code point is asked in: the rest follow in order of name. */
const LISTED: readonly ScriptId[] = [
  ...ASKED_FIRST,
  ...SCRIPT_NAMES.filter((id) => !ASKED_FIRST.includes(id)),
];

interface HostScript {
  readonly id: ScriptId;
  /** Whether a code point's `Script` is this one. */
  readonly holds: (codePoint: number) => boolean;
  /** Whether a code point's `Script_Extensions` holds this one. */
  readonly extends: (codePoint: number) => boolean;
}

let known: readonly HostScript[] | undefined;

/** The listed scripts the host knows, each with its question. */
function hostScripts(): readonly HostScript[] {
  if (known === undefined) {
    const scripts: HostScript[] = [];
    for (const id of LISTED) {
      const holds = hostPropertyIfKnown(`Script=${id}`);
      const extended = hostPropertyIfKnown(`Script_Extensions=${id}`);
      if (holds !== undefined && extended !== undefined) {
        scripts.push({ id, holds, extends: extended });
      }
    }
    known = scripts;
  }
  return known;
}

/** How many answers are kept before they are dropped and found again. */
const KEPT = 4096;

const answers = new Map<number, ScriptId>();

/**
 * The script of `codePoint` in the host's data. A number that is no code point, and a code point
 * of no script the host and the list both know, is {@link SCRIPT_UNKNOWN}.
 *
 * An answer is kept, since finding one asks the host about each script in turn; a name's
 * characters are few and mostly of one script.
 */
export function scriptOf(codePoint: number): ScriptId {
  // ASCII is Latin letters and Common, and needs no host.
  if (codePoint >>> 0 === codePoint && codePoint < 0x80) {
    const lower = codePoint | 0x20;
    return lower >= 0x61 && lower <= 0x7a ? SCRIPT_LATIN : SCRIPT_COMMON;
  }
  const kept = answers.get(codePoint);
  if (kept !== undefined) return kept;

  let script = SCRIPT_UNKNOWN;
  for (const each of hostScripts()) {
    if (each.holds(codePoint)) {
      script = each.id;
      break;
    }
  }
  if (answers.size >= KEPT) answers.clear();
  answers.set(codePoint, script);
  return script;
}

// An answer is one array handed to every caller that asks, so it is frozen: a caller that sorted
// it would change what the next is told.
const LATIN_ALONE: readonly ScriptId[] = Object.freeze([SCRIPT_LATIN]);
const COMMON_ALONE: readonly ScriptId[] = Object.freeze([SCRIPT_COMMON]);
const NO_SCRIPTS: readonly ScriptId[] = Object.freeze([]);
const UNKNOWN_ALONE: readonly ScriptId[] = Object.freeze([SCRIPT_UNKNOWN]);

const extensions = new Map<number, readonly ScriptId[]>();

/**
 * The `Script_Extensions` of `codePoint` in the host's data (UAX #24): the scripts it is used
 * in, which for most code points is its {@link scriptOf} alone, {@link SCRIPT_COMMON},
 * {@link SCRIPT_INHERITED} and {@link SCRIPT_UNKNOWN} included. A number that is no code point
 * has none. An answer is kept, as {@link scriptOf}'s is, and is frozen.
 */
export function scriptExtensionsOf(codePoint: number): readonly ScriptId[] {
  if (codePoint >>> 0 !== codePoint || codePoint > 0x10ffff) return NO_SCRIPTS;
  // No ASCII character has a script beside its own.
  if (codePoint < 0x80) {
    const lower = codePoint | 0x20;
    return lower >= 0x61 && lower <= 0x7a ? LATIN_ALONE : COMMON_ALONE;
  }
  const kept = extensions.get(codePoint);
  if (kept !== undefined) return kept;

  const scripts: ScriptId[] = [];
  for (const each of hostScripts()) {
    if (each.extends(codePoint)) scripts.push(each.id);
  }
  // A script the list lacks leaves a code point of a later host with none: it is of no script
  // known here.
  const found = scripts.length === 0 ? UNKNOWN_ALONE : Object.freeze(scripts);
  if (extensions.size >= KEPT) extensions.clear();
  extensions.set(codePoint, found);
  return found;
}

/** Every script the host knows of those listed, in the order a code point is asked in. */
export function hostScriptIds(): readonly ScriptId[] {
  return hostScripts().map((each) => each.id);
}

const listed: ReadonlySet<string> = new Set(LISTED);

/**
 * `scripts` as they are, each being a script this library names.
 *
 * @throws RangeError if one is not, its message saying how a script is named
 */
export function listedScripts(scripts: readonly ScriptId[]): readonly ScriptId[] {
  for (const id of scripts) {
    if (!listed.has(id)) {
      throw new RangeError(
        `'${id}' is no script: a script is named as the Unicode Character Database ` +
          "names it, 'Latin' and not 'Latn'",
      );
    }
  }
  return scripts;
}

/**
 * The script named `name`, or `undefined` where the host knows none of that name. A name is the
 * long form, `Latin` and not `Latn`, spelled exactly.
 */
export function scriptNamed(name: string): ScriptId | undefined {
  return hostScripts().some((each) => each.id === name) ? name : undefined;
}
