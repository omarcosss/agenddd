'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Link, usePathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { cx } from '@/components/ui/cx';

/** Short visible names; the full name is what assistive technology reads. */
const SHORT: Record<(typeof routing.locales)[number], string> = {
  'pt-BR': 'PT',
  en: 'EN',
};

/** Links to the current page in each supported language, as a small segmented control. */
export function LocaleSwitcher() {
  const t = useTranslations('common');
  const current = useLocale();
  const pathname = usePathname();
  const query = Object.fromEntries(useSearchParams());

  return (
    <nav aria-label={t('language')} data-locale-switcher>
      <ul className="inline-flex gap-0.5 rounded-sm bg-card p-[3px]">
        {routing.locales.map((locale) => (
          <li key={locale}>
            <Link
              href={{ pathname, query }}
              locale={locale}
              hrefLang={locale}
              lang={locale}
              title={t(`languages.${locale}`)}
              aria-current={locale === current ? 'true' : undefined}
              className={cx(
                'inline-grid h-[30px] min-w-9 place-items-center rounded-[8px] px-2 text-caption font-medium tracking-[0.02em] no-underline transition-colors',
                locale === current
                  ? 'bg-page text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink',
              )}
            >
              <span aria-hidden="true">{SHORT[locale]}</span>
              <span className="sr-only">{t(`languages.${locale}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
