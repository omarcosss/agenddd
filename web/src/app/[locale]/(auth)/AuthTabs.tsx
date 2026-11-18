import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

/** The sign-in / sign-up switch of the e-mail flow: a gray track, a white active tab. */
export async function AuthTabs({ active }: { active: 'signin' | 'signup' }) {
  const t = await getTranslations('auth');
  const tabs = [
    { id: 'signin', href: '/sign-in/email', label: t('signInTitle') },
    { id: 'signup', href: '/sign-up', label: t('tabSignUp') },
  ] as const;
  return (
    <nav
      aria-label={t('identTitle')}
      className="grid grid-cols-2 gap-1 rounded-md bg-card p-1"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === active ? 'page' : undefined}
          className={
            tab.id === active
              ? 'grid h-11 place-items-center rounded-sm bg-page font-medium text-ink no-underline'
              : 'grid h-11 place-items-center rounded-sm text-ink-muted no-underline hover:bg-card-hover'
          }
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
