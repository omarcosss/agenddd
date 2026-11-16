import { getLocale, getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link, redirect } from '@/i18n/navigation';
import { getMe } from '@/lib/api/loaders';
import { PhoneForm } from '../PhoneForm';

/**
 * Shown after signing in by e-mail to an account that has no phone yet.
 * Adding one keeps the session; it can be left for later.
 */
export default async function LinkPhonePage() {
  const t = await getTranslations('auth');
  const { user } = await getMe();
  if (user.phone) {
    return redirect({ href: '/', locale: await getLocale() });
  }
  return (
    <>
      <PageHeader
        title={t('linkPhoneTitle')}
        description={t('linkPhoneIntro')}
      />
      <PhoneForm mode="link" />
      <p>
        <Link href="/">{t('skip')}</Link>
      </p>
    </>
  );
}
