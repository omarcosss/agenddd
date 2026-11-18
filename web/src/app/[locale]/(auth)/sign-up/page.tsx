import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { signUpAction } from '../actions';
import { AuthHeader } from '../AuthHeader';
import { AuthTabs } from '../AuthTabs';

export default async function SignUpPage() {
  const t = await getTranslations('auth');
  return (
    <>
      <AuthHeader title={t('identTitle')} backHref="/sign-in" />
      <AuthTabs active="signup" />
      <ActionForm
        action={signUpAction}
        submitLabel={t('submitSignUp')}
        submitSize="lg"
        fullWidthSubmit
        className="gap-8"
      >
        <Field
          variant="auth"
          icon="user"
          name="name"
          label={t('name')}
          autoComplete="name"
          required
          minLength={2}
        />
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
          hint={t('passwordHint')}
          autoComplete="new-password"
          required
          minLength={8}
        />
      </ActionForm>
    </>
  );
}
