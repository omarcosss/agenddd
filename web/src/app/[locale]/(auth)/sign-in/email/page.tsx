import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link } from '@/i18n/navigation';
import { signInAction } from '../../actions';

export default async function EmailSignInPage() {
  const t = await getTranslations('auth');
  return (
    <>
      <PageHeader title={t('emailSignInTitle')} />
      <ActionForm action={signInAction} submitLabel={t('submitSignIn')}>
        <Field
          name="email"
          type="email"
          label={t('email')}
          autoComplete="email"
          required
        />
        <Field
          name="password"
          type="password"
          label={t('password')}
          autoComplete="current-password"
          required
        />
      </ActionForm>
      <p>
        {t('noAccount')} <Link href="/sign-up">{t('submitSignUp')}</Link>
      </p>
      <p>
        <Link href="/sign-in">{t('usePhone')}</Link>
      </p>
    </>
  );
}
