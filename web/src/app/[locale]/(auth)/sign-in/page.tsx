import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link } from '@/i18n/navigation';
import { PhoneForm } from '../PhoneForm';

/** Signing in starts with a phone number; e-mail and password are one link away. */
export default async function SignInPage() {
  const t = await getTranslations('auth');
  return (
    <>
      <PageHeader title={t('signInTitle')} />
      <PhoneForm mode="signin" />
      <p>
        <Link href="/sign-in/email">{t('useEmail')}</Link>
      </p>
    </>
  );
}
