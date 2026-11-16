import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field, SelectField } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { api } from '@/lib/api';
import { updateProfileAction } from './actions';

export default async function AccountPage() {
  const t = await getTranslations('account');
  const tAuth = await getTranslations('auth');
  const tCommon = await getTranslations('common');
  const { user } = await api.me.get();

  return (
    <>
      <PageHeader title={t('title')} description={user.email ?? undefined} />
      <dl>
        <dt>{t('phone')}</dt>
        <dd>
          {user.phone ?? (
            <>
              {t('noPhone')} <Link href="/link-phone">{t('addPhone')}</Link>
            </>
          )}
        </dd>
      </dl>
      <ActionForm action={updateProfileAction} submitLabel={tCommon('save')}>
        <Field
          name="name"
          label={tAuth('name')}
          defaultValue={user.name}
          required
          minLength={2}
          maxLength={80}
        />
        <Field
          name="birthDate"
          type="date"
          label={tAuth('birthDate')}
          defaultValue={user.birthDate ?? ''}
          autoComplete="bday"
          required
        />
        <SelectField
          name="locale"
          label={t('locale')}
          defaultValue={user.locale ?? ''}
          options={[
            { value: '', label: t('localeDefault') },
            ...routing.locales.map((locale) => ({
              value: locale,
              label: tCommon(`languages.${locale}`),
            })),
          ]}
        />
        <Field
          name="timezone"
          label={t('timezone')}
          hint={t('timezoneHint')}
          defaultValue={user.timezone ?? ''}
        />
      </ActionForm>
    </>
  );
}
