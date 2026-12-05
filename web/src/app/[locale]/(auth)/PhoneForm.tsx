import { getLocale, getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { PhoneField } from '@/components/form/PhoneField';
import type { PendingPhone } from '@/lib/auth/pending-phone';
import { countryOptions } from '@/lib/phone';
import { startPhoneAction } from './actions';

/** The phone field and its button: the first step of signing in, or of adding a phone to an account. */
export async function PhoneForm({ mode }: { mode: PendingPhone['mode'] }) {
  const t = await getTranslations('auth');
  return (
    <ActionForm
      action={startPhoneAction.bind(null, mode)}
      submitLabel={t('sendCode')}
      submitSize="lg"
      fullWidthSubmit
      className="gap-8"
    >
      <PhoneField
        countries={countryOptions(await getLocale())}
        label={t('phone')}
        hint={t('phoneHint')}
        placeholder={t('phonePlaceholder')}
      />
    </ActionForm>
  );
}
