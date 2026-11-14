import { defineRouting } from 'next-intl/routing';

export const locales = ['pt-BR', 'en'] as const;
export type Locale = (typeof locales)[number];

/** Every route lives under a locale prefix: `/pt-BR/...`, `/en/...`. */
export const routing = defineRouting({
  locales,
  defaultLocale: 'pt-BR',
  localePrefix: 'always',
});
