import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { createTenantAction } from '../actions';
import { TenantFields } from '../TenantFields';

export default async function NewTenantPage() {
  const t = await getTranslations('tenant');
  const tCommon = await getTranslations('common');
  return (
    <>
      <PageHeader title={t('newTitle')} />
      <ActionForm action={createTenantAction} submitLabel={tCommon('create')}>
        <Field
          name="slug"
          label={t('slug')}
          hint={t('slugHint')}
          required
          minLength={3}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
        />
        <TenantFields />
      </ActionForm>
    </>
  );
}
