import type { routing } from '@/i18n/routing';
import type messages from '@/messages/en.json';

// Type-checks translation keys and locales against the English catalog.
declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
