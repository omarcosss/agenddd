import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Link } from '@/i18n/navigation';
import { isSignedIn } from '@/lib/auth/session';
import { AccountMenu } from './AccountMenu';
import { LocaleSwitcher } from './LocaleSwitcher';
import { ScrolledHeader } from './ScrolledHeader';
import { SidebarToggle } from './SidebarShell';

/**
 * The banner of every page: the logo and the way in, or, once signed in,
 * the account (profile, language, sign out) behind the avatar. White like the page, with no line under it, so header, sidebar
 * and content read as one surface.
 */
export async function SiteHeader() {
  const t = await getTranslations('nav');
  const tCommon = await getTranslations('common');
  const signedIn = await isSignedIn();

  return (
    <ScrolledHeader>
      <div className="mx-auto flex h-16 max-w-480 items-center gap-4 px-10 max-md:gap-2 max-md:px-4">
        <div className="mr-auto flex items-center gap-3">
          <Link href="/" className="inline-flex shrink-0 rounded-sm">
            {/* The lockup as supplied: never recolored or redrawn. On phones
              the mark alone, so the way in and the languages still fit. */}
            {/* oxlint-disable-next-line nextjs/no-img-element */}
            <img
              src="/brand/agenddd-logo.svg"
              alt={tCommon('appName')}
              width={113}
              height={26}
              className="h-[26px] w-auto max-md:h-[22px] max-sm:hidden"
            />
            {/* oxlint-disable-next-line nextjs/no-img-element */}
            <img
              src="/brand/agenddd-icon.svg"
              alt={tCommon('appName')}
              width={28}
              height={28}
              className="size-7 sm:hidden"
            />
          </Link>
          <SidebarToggle />
        </div>
        <nav aria-label={t('main')}>
          <ul className="flex items-center gap-1">
            {signedIn ? (
              <>
                {/* <li>
                  <ButtonLink
                    href="/"
                    variant="ghost"
                    size="sm"
                    iconStart="home"
                    className="max-md:px-3"
                  >
                    <span className={label}>{t('home')}</span>
                  </ButtonLink>
                </li> */}
                <li>
                  <Suspense>
                    <AccountMenu />
                  </Suspense>
                </li>
              </>
            ) : (
              <>
                {/* Under 360px only "Create account" fits; its page has a sign-in tab. */}
                <li className="max-[360px]:hidden">
                  <ButtonLink
                    href="/sign-in"
                    variant="ghost"
                    size="sm"
                    className="max-sm:px-3"
                  >
                    {t('signIn')}
                  </ButtonLink>
                </li>
                <li>
                  <ButtonLink
                    href="/sign-up"
                    variant="secondary"
                    size="sm"
                    className="max-sm:px-3"
                  >
                    {t('signUp')}
                  </ButtonLink>
                </li>
              </>
            )}
          </ul>
        </nav>
        {signedIn ? null : (
          <Suspense>
            <LocaleSwitcher />
          </Suspense>
        )}
      </div>
    </ScrolledHeader>
  );
}
