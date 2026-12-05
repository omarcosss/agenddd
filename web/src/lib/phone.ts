import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js';

export type { CountryCode };

export const DEFAULT_COUNTRY: CountryCode = 'BR';

export function toCountry(value: string | undefined): CountryCode {
  return getCountries().find((code) => code === value) ?? DEFAULT_COUNTRY;
}

/** `+…`, or `00…`: a number typed or pasted with its own country code. */
const isInternational = (value: string) => /^\s*(\+|00)/.test(value);

/**
 * The text of the phone input as it should read: the country's national
 * format, or the international one when the number brings its own code.
 */
export function formatPhone(value: string, country: CountryCode): string {
  const digits = value.replaceAll(/\D/g, '');
  if (isInternational(value)) {
    const plus = value.trim().startsWith('+') ? digits : digits.slice(2);
    return new AsYouType().input(`+${plus.slice(0, 15)}`);
  }
  // Without the leading 0 of a national call, which stops the formatting.
  const national = digits
    .replace(/^0+/, '')
    .slice(0, 15 - getCountryCallingCode(country).length);
  const formatted = new AsYouType(country).input(national);
  // "(82)" would come back as soon as its ")" is erased: show digits until
  // there is something after the area code.
  return formatted.endsWith(')') ? national : formatted;
}

/** The country a number with its own code belongs to, once that is clear. */
export function countryOf(value: string): CountryCode | undefined {
  if (!isInternational(value)) {
    return undefined;
  }
  const typed = new AsYouType();
  typed.input(value.trim().replace(/^00/, '+'));
  return typed.getCountry();
}

/**
 * The number to send: E.164. One that is incomplete still goes with its
 * country code, for the API to refuse. Empty stays empty.
 */
export function toE164(value: string, country: CountryCode): string {
  const digits = value.replaceAll(/\D/g, '');
  if (!digits) {
    return '';
  }
  if (isInternational(value)) {
    return `+${value.trim().startsWith('+') ? digits : digits.slice(2)}`;
  }
  return (
    parsePhoneNumberFromString(digits, country)?.number ??
    `+${getCountryCallingCode(country)}${digits.replace(/^0+/, '')}`
  );
}

export interface CountryOption {
  code: CountryCode;
  name: string;
  /** The calling code, such as `+55`. */
  dial: string;
}

/**
 * The countries to choose from, the default first and the others by name.
 * For server components: Node and the browsers name some countries
 * differently, so the names must come from one side only.
 */
export function countryOptions(locale: string): CountryOption[] {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return getCountries()
    .map((code) => ({
      code,
      name: names.of(code) ?? code,
      dial: `+${getCountryCallingCode(code)}`,
    }))
    .sort(
      (a, b) =>
        Number(b.code === DEFAULT_COUNTRY) -
          Number(a.code === DEFAULT_COUNTRY) ||
        a.name.localeCompare(b.name, locale),
    );
}
