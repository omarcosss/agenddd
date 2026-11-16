import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';

/** Country calling code assumed for a number typed without one: Brazil. */
export const DEFAULT_CALLING_CODE = '55';

const E164 = /^\+[1-9]\d{7,14}$/;
/** Area code (two digits, neither 0) and a subscriber number of 8 or 9 digits. */
const BRAZILIAN_NATIONAL = /^[1-9]{2}\d{8,9}$/;

/**
 * A phone number as people type it, in E.164: `(82) 99999-9999` becomes
 * `+5582999999999`. A number without a country code is taken as Brazilian;
 * `+` or `00` in front marks one that has it, and so does a `55` in front
 * of a full Brazilian number. Resolves to `null` for anything that cannot
 * be a phone number.
 */
export function normalizePhone(input: string): string | null {
  const text = input.trim();
  if (!/^[\d\s().+-]+$/.test(text)) {
    return null;
  }
  const digits = text.replaceAll(/\D/g, '');
  let candidate: string;
  if (text.startsWith('+')) {
    candidate = `+${digits}`;
  } else if (text.startsWith('00')) {
    candidate = `+${digits.slice(2)}`;
  } else {
    // A leading 0 is the trunk prefix of a national call: 082 99999-9999.
    const national = digits.replace(/^0+/, '');
    candidate =
      national.startsWith(DEFAULT_CALLING_CODE) &&
      BRAZILIAN_NATIONAL.test(national.slice(DEFAULT_CALLING_CODE.length))
        ? `+${national}`
        : `+${DEFAULT_CALLING_CODE}${national}`;
  }
  if (!E164.test(candidate)) {
    return null;
  }
  if (
    candidate.startsWith(`+${DEFAULT_CALLING_CODE}`) &&
    !BRAZILIAN_NATIONAL.test(candidate.slice(DEFAULT_CALLING_CODE.length + 1))
  ) {
    return null;
  }
  return candidate;
}

/** What may be written to a log: the country code and the last two digits. */
export function maskPhone(phone: string): string {
  return phone.length < 8
    ? '***'
    : `${phone.slice(0, 3)}${'*'.repeat(phone.length - 5)}${phone.slice(-2)}`;
}

/** Accepts a number as typed and parses it to E.164. */
export const phoneSchema = z
  .string()
  .max(32)
  .refine(
    (value) => normalizePhone(value) !== null,
    i18nIssueMessage('validation.phone'),
  )
  .transform((value) => normalizePhone(value)!);

/** The code of the SMS: digits only. Checked by the verification provider, never here. */
export const verificationCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{4,10}$/, i18nIssueMessage('validation.verificationCode'));
