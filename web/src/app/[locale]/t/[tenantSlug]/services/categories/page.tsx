import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { CheckboxField, Field } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { api } from '@/lib/api';
import { getTenant, orNotFound } from '@/lib/api/loaders';
import {
  createCategoryAction,
  moveCategoryAction,
  removeCategoryAction,
  updateCategoryAction,
} from '../../actions';

/** Optional groups of services (RF15), in the order clients see them. */
export default async function CategoriesPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('categories');
  const tCommon = await getTranslations('common');
  const tenant = await getTenant(tenantSlug);
  const categories = await orNotFound(api.categories.list(tenant.slug));
  const order = categories.map((category) => category.id);

  return (
    <>
      <PageHeader title={t('title')} description={t('intro')} />
      {categories.length === 0 ? (
        <EmptyState>{t('empty')}</EmptyState>
      ) : (
        <ol>
          {categories.map((category, index) => (
            <li key={category.id} data-active={category.active || undefined}>
              <ActionForm
                action={updateCategoryAction.bind(
                  null,
                  tenant.slug,
                  category.id,
                )}
                submitLabel={tCommon('save')}
                aria-label={category.name}
              >
                <Field
                  name="name"
                  label={t('name')}
                  defaultValue={category.name}
                  required
                  maxLength={80}
                />
                <CheckboxField
                  name="active"
                  label={t('active')}
                  defaultChecked={category.active}
                />
              </ActionForm>
              {index > 0 ? (
                <ActionForm
                  action={moveCategoryAction.bind(
                    null,
                    tenant.slug,
                    order,
                    index,
                    -1,
                  )}
                  submitLabel={t('moveUp')}
                  aria-label={`${t('moveUp')}: ${category.name}`}
                />
              ) : null}
              {index < categories.length - 1 ? (
                <ActionForm
                  action={moveCategoryAction.bind(
                    null,
                    tenant.slug,
                    order,
                    index,
                    1,
                  )}
                  submitLabel={t('moveDown')}
                  aria-label={`${t('moveDown')}: ${category.name}`}
                />
              ) : null}
              <ActionForm
                action={removeCategoryAction.bind(
                  null,
                  tenant.slug,
                  category.id,
                )}
                submitLabel={tCommon('remove')}
                aria-label={`${tCommon('remove')}: ${category.name}`}
              />
            </li>
          ))}
        </ol>
      )}
      <p>{t('removeHint')}</p>
      <Section title={t('addTitle')}>
        <ActionForm
          action={createCategoryAction.bind(null, tenant.slug)}
          submitLabel={tCommon('add')}
        >
          <Field name="name" label={t('name')} required maxLength={80} />
        </ActionForm>
      </Section>
    </>
  );
}
