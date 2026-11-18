import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { Link } from '@/i18n/navigation';
import { signInAction } from '../../actions';
import { AuthHeader } from '../../AuthHeader';
import { AuthTabs } from '../../AuthTabs';

export default async function EmailSignInPage() {
  const t = await getTranslations('auth');
  return (
    <>
      <AuthHeader title={t('identTitle')} backHref="/sign-in" />
      <AuthTabs active="signin" />
      <ActionForm
        action={signInAction}
        submitLabel={t('submitSignIn')}
        submitSize="lg"
        fullWidthSubmit
        className="gap-8"
      >
        <Field
          variant="auth"
          icon="mail"
          name="email"
          type="email"
          label={t('email')}
          autoComplete="email"
          required
        />
        <Field
          variant="auth"
          icon="lock"
          name="password"
          type="password"
          label={t('password')}
          autoComplete="current-password"
          required
        />
      </ActionForm>
      <div className="flex justify-center">
        <Link
          href="/sign-in"
          className="font-medium text-brand no-underline hover:underline"
        >
          {t('usePhone')}
        </Link>
      </div>
    </>
  );
}
