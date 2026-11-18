import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { AuthHeader } from '../AuthHeader';
import { PhoneForm } from '../PhoneForm';

/** Signing in starts with a phone number; e-mail and password are one link away. */
export default async function SignInPage() {
  const t = await getTranslations('auth');
  return (
    <>
      <AuthHeader title={t('identTitle')} backHref="/" />
      <PhoneForm mode="signin" />
      <div className="-mt-2 flex flex-col items-center gap-3 text-ink-muted">
        <span>{t('or')}</span>
        <Link
          href="/sign-in/email"
          className="font-medium text-brand no-underline hover:underline"
        >
          {t('useEmail')}
        </Link>
      </div>
    </>
  );
}
