import { getLocale, getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { redirect } from '@/i18n/navigation';
import { getMe } from '@/lib/api/loaders';
import { completeProfileAction } from '../actions';
import { AuthHeader } from '../AuthHeader';

/** Name and date of birth: shown only while the profile lacks them. */
export default async function CompleteProfilePage() {
  const t = await getTranslations('auth');
  const { user } = await getMe();
  if (user.profileComplete) {
    return redirect({ href: '/', locale: await getLocale() });
  }
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <AuthHeader title={t('profileTitle')} description={t('profileIntro')} />
      <ActionForm
        action={completeProfileAction}
        submitLabel={t('continue')}
        submitSize="lg"
        fullWidthSubmit
        className="gap-8"
      >
        <Field
          variant="auth"
          icon="user"
          name="name"
          label={t('fullName')}
          defaultValue={user.name}
          autoComplete="name"
          minLength={2}
          maxLength={80}
          required
        />
        <Field
          variant="auth"
          icon="calendar"
          name="birthDate"
          type="date"
          label={t('birthDate')}
          defaultValue={user.birthDate ?? ''}
          autoComplete="bday"
          max={today}
          required
        />
      </ActionForm>
    </>
  );
}
