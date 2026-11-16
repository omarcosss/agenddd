import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';
import { isValidLocalDate } from '../../common/time/zoned-time.js';

export const MAX_AGE_YEARS = 120;

/**
 * Whether `value` (`YYYY-MM-DD`) can be someone's date of birth: a real
 * calendar day, before today, and at most 120 years ago.
 */
export function isPlausibleBirthDate(value: string, now = new Date()): boolean {
  if (!isValidLocalDate(value)) {
    return false;
  }
  // Compared as text: ISO dates sort like the days they name.
  const today = now.toISOString().slice(0, 10);
  const oldest = `${String(now.getUTCFullYear() - MAX_AGE_YEARS).padStart(4, '0')}${today.slice(4)}`;
  return value < today && value >= oldest;
}

export const birthDateSchema = z
  .string()
  .refine(
    (value) => isPlausibleBirthDate(value),
    i18nIssueMessage('validation.birthDate'),
  );
