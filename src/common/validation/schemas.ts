import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';
import { SUPPORTED_LOCALES } from '../../config/env.js';
import { isValidLocalDate, isValidTimeZone } from '../time/zoned-time.js';

/** Building blocks shared by the request schemas of every module. */

export const idSchema = z.uuid();

export const timezoneSchema = z
  .string()
  .refine(isValidTimeZone, i18nIssueMessage('validation.timezone'));

const currencies = new Set(Intl.supportedValuesOf('currency'));

export const currencySchema = z
  .string()
  .refine(
    (value) => currencies.has(value),
    i18nIssueMessage('validation.currency'),
  );

export const localeSchema = z.enum(
  SUPPORTED_LOCALES,
  i18nIssueMessage('validation.locale'),
);

/** A calendar day, `YYYY-MM-DD`. */
export const localDateSchema = z
  .string()
  .refine(isValidLocalDate, i18nIssueMessage('validation.localDate'));

/** An instant with an explicit offset; parsed to a `Date`. */
export const instantSchema = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export const slugSchema = z
  .string()
  .min(3)
  .max(60)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, i18nIssueMessage('validation.slug'));

const booleanQuery = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

export { booleanQuery };
