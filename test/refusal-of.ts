import {
  type IdentifierConstraint,
  IdentifierConstraintError,
  type IdentifierFormat,
  type IdentifierLimit,
  IdentifierLimitError,
  IdentifierSyntaxError,
  type ViolationRule,
} from '../src/index.js';

/** Why a read refuses a text, as the error the library's refusal throws states it. */
export type Refusal =
  | { readonly rule: ViolationRule; readonly index: number }
  | { readonly constraint: IdentifierConstraint; readonly bound?: number }
  | { readonly limit: IdentifierLimit; readonly bound: number; readonly index: number };

/**
 * Why `format` refuses the range of `text`, as the library's error states it, or `undefined` where
 * it reads it: what the 1.x parsers' `refusal` answered, which the tests of a refusal ask.
 *
 * @throws what the read throws that is no refusal of the library's
 */
export function refusalOf(
  format: IdentifierFormat,
  text: string,
  from?: number,
  to?: number,
): Refusal | undefined {
  try {
    format.read(text, from, to);
    return undefined;
  } catch (error) {
    if (error instanceof IdentifierSyntaxError) return { rule: error.rule, index: error.index };
    if (error instanceof IdentifierConstraintError) {
      return error.bound === undefined
        ? { constraint: error.constraint }
        : { constraint: error.constraint, bound: error.bound };
    }
    if (error instanceof IdentifierLimitError) {
      return { limit: error.limit, bound: error.bound, index: error.index };
    }
    throw error;
  }
}
