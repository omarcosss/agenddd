import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { routing } from '@/i18n/routing';
import { geist, geistMono, geistSerif } from '@/styles/fonts';
import '@/styles/globals.css';

interface LocaleLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export async function generateMetadata() {
  const t = await getTranslations('common');
  return { title: { default: t('appName'), template: `%s · ${t('appName')}` } };
}

/** The document shell: language, skip link, banner and the main landmark. */
export default async function LocaleLayout({
  children,
  params,
}: LocaleLayoutProps) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const t = await getTranslations('common');

  return (
    <html
      lang={locale}
      className={`${geist.variable} ${geistSerif.variable} ${geistMono.variable}`}
    >
      <body>
        <NextIntlClientProvider>
          <a
            href="#main"
            className="absolute -top-24 left-4 z-100 rounded-md bg-page px-4 py-3 text-label font-medium text-ink shadow-lg focus:top-4"
          >
            {t('skipToContent')}
          </a>
          <SiteHeader />
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto flex max-w-480 flex-col gap-8 px-10 pt-2 pb-20 outline-none max-md:px-4 max-md:pt-4 max-md:pb-16"
          >
            {children}
          </main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
