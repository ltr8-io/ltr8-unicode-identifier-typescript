/**
 * The host's own character data, asked a property at a time.
 *
 * A host carries the Unicode Character Database of one Unicode version, and answers for it
 * through the property escapes of its regular expressions. Every property a host can answer is
 * asked here and carried nowhere: `XID_Start`, `General_Category`, `Script`,
 * `Default_Ignorable_Code_Point`. So a text is judged by the version its host holds, which
 * `version.ts`'s `hostUnicodeVersion` tells and a report names.
 */

/**
 * Whether a code point has `property` in the host's data: `property` is what a property escape
 * holds, `XID_Start` or `Script=Latin`. A number that is no code point has no property.
 *
 * @throws SyntaxError if the host knows no such property or value.
 */
export function hostProperty(property: string): (codePoint: number) => boolean {
  const pattern = new RegExp(`^\\p{${property}}$`, 'u');
  return (codePoint) =>
    codePoint >>> 0 === codePoint &&
    codePoint <= 0x10ffff &&
    pattern.test(String.fromCodePoint(codePoint));
}

const unassigned = hostProperty('Cn');

/**
 * Whether the host's character data assigns `codePoint`. A table carried at a newer version than
 * the host's is read only where this holds: a character the host does not assign has no
 * property, whatever a later version says of it.
 */
export function hostAssigns(codePoint: number): boolean {
  return codePoint >>> 0 === codePoint && codePoint <= 0x10ffff && !unassigned(codePoint);
}

/**
 * {@link hostProperty}, or `undefined` where the host knows no such property or value: the
 * `SyntaxError` its regular expression throws then. Anything else it throws, a stack overflow
 * among them, passes through, so that no fault of the host is cached as a script it lacks.
 */
export function hostPropertyIfKnown(
  property: string,
): ((codePoint: number) => boolean) | undefined {
  // eslint-disable-next-line no-restricted-syntax -- the host's answer that it knows no such property is a SyntaxError, and no other error is caught
  try {
    return hostProperty(property);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}
