import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { signOutAction } from '@/app/[locale]/(auth)/actions';
import { Link } from '@/i18n/navigation';
import { isSignedIn } from '@/lib/auth/session';
import { LocaleSwitcher } from './LocaleSwitcher';

/** The banner of every page: main navigation, session controls and the language switcher. */
export async function SiteHeader({ className }: { className?: string }) {
  const t = await getTranslations('nav');
  const signedIn = await isSignedIn();

  return (
    <header className={className} data-site-header>
      <nav aria-label={t('main')}>
        <ul>
          <li>
            <Link href="/">{t('home')}</Link>
          </li>
          {signedIn ? (
            <>
              <li>
                <Link href="/account">{t('account')}</Link>
              </li>
              <li>
                <form action={signOutAction}>
                  <button type="submit">{t('signOut')}</button>
                </form>
              </li>
            </>
          ) : (
            <>
              <li>
                <Link href="/sign-in">{t('signIn')}</Link>
              </li>
              <li>
                <Link href="/sign-up">{t('signUp')}</Link>
              </li>
            </>
          )}
        </ul>
      </nav>
      <Suspense>
        <LocaleSwitcher />
      </Suspense>
    </header>
  );
}
