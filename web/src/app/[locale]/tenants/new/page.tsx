import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { PageHeader } from '@/components/layout/PageHeader';
import { createTenantAction } from '../actions';
import { NewTenantFields } from '../TenantFields';

export default async function NewTenantPage() {
  const t = await getTranslations('tenant');
  const tCommon = await getTranslations('common');
  return (
    <div className="flex max-w-180 mx-auto flex-col gap-8">
      <PageHeader
        title={t('newTitle')}
        description={t('newIntro')}
        eyebrow={
          <ButtonLink
            href="/"
            variant="ghost"
            size="sm"
            iconStart="arrow-left"
            className="-ml-3 text-ink-muted hover:text-ink"
          >
            {tCommon('back')}
          </ButtonLink>
        }
      />
      <div className="">
        <ActionForm
          action={createTenantAction}
          submitLabel={tCommon('create')}
          columns={2}
        >
          <Field
            name="slug"
            label={t('slug')}
            tip={t('slugHint')}
            placeholder="studio-name"
            required
            minLength={3}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
          />
          <NewTenantFields />
        </ActionForm>
      </div>
    </div>
  );
}
