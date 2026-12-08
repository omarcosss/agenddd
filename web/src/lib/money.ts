/**
 * The price fields' mask: digits fill in from the right, as cents, the way
 * bank apps do (typing 1, 2, 5, 0 gives 0,01 → 0,12 → 1,25 → 12,50). The
 * field keeps the plain decimal (`12.50`) for the form to submit.
 */

/** More digits than this is not a price, and would lose precision. */
const MAX_DIGITS = 12;

/** `1250.5` stored as `"1250.50"` shown as `1.250,50` (pt-BR) or `1,250.50` (en). */
export function formatMoney(raw: string, locale: string): string {
  if (raw === '') return '';
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(raw));
}

/**
 * The plain decimal for what was typed into the masked field: `""` when
 * cleared, `undefined` when the text is not acceptable (too large) and the
 * field should keep what it had. `shown` is the text before the change: a
 * deletion that reaches zero clears the field, or `0,00` could never go.
 */
export function parseMoney(
  typed: string,
  shown: string,
  maxCents = 10 ** MAX_DIGITS - 1,
): string | undefined {
  const digits = typed.replaceAll(/\D/g, '');
  if (digits === '') return '';
  if (digits.length > MAX_DIGITS) return undefined;
  const cents = Number(digits);
  if (cents > maxCents) return undefined;
  if (cents === 0 && typed.length < shown.length) return '';
  return (cents / 100).toFixed(2);
}
