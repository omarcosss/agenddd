import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link } from '@/i18n/navigation';
import { signUpAction } from '../actions';

export default async function SignUpPage() {
  const t = await getTranslations('auth');
  return (
    <>
      <PageHeader title={t('signUpTitle')} />
      <ActionForm action={signUpAction} submitLabel={t('submitSignUp')}>
        <Field
          name="name"
          label={t('name')}
          autoComplete="name"
          required
          minLength={2}
        />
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
          hint={t('passwordHint')}
          autoComplete="new-password"
          required
          minLength={8}
        />
      </ActionForm>
      <p>
        {t('hasAccount')} <Link href="/sign-in">{t('submitSignIn')}</Link>
      </p>
    </>
  );
}
