import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { CheckboxField, Field } from '@/components/form/Field';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { api } from '@/lib/api';
import { orNotFound } from '@/lib/api/loaders';
import { requireStaff } from '@/lib/auth/staff';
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
  const tNav = await getTranslations('nav');
  const tenant = await requireStaff(tenantSlug);
  const categories = await orNotFound(api.categories.list(tenant.slug));
  const order = categories.map((category) => category.id);

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('intro')}
        eyebrow={
          <Breadcrumbs
            items={[
              { label: tNav('overview'), href: `/t/${tenant.slug}` },
              { label: tNav('services'), href: `/t/${tenant.slug}/services` },
              { label: t('title') },
            ]}
          />
        }
      />
      {categories.length === 0 ? (
        <EmptyState icon="folder">{t('empty')}</EmptyState>
      ) : (
        <ol
          className="flex flex-col divide-y divide-line rounded-lg bg-card p-6 max-sm:p-5"
          data-categories
        >
          {categories.map((category, index) => (
            <li
              key={category.id}
              className="flex min-w-0 items-center gap-4 py-4 first:pt-0 last:pb-0 max-sm:flex-wrap"
              data-active={category.active || undefined}
            >
              <ActionForm
                layout="inline"
                submitVariant="secondary"
                className="min-w-0 flex-1"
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
                  submitVariant="ghost"
                  submitIcon="arrow-up"
                  iconOnly
                />
              ) : (
                <span className="inline-block size-11" aria-hidden="true" />
              )}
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
                  submitVariant="ghost"
                  submitIcon="arrow-down"
                  iconOnly
                />
              ) : (
                <span className="inline-block size-11" aria-hidden="true" />
              )}
              <ActionForm
                action={removeCategoryAction.bind(
                  null,
                  tenant.slug,
                  category.id,
                )}
                submitLabel={tCommon('remove')}
                aria-label={`${tCommon('remove')}: ${category.name}`}
                confirm={{
                  title: tCommon('removeConfirm', { name: category.name }),
                  body: t('removeHint'),
                }}
                submitVariant="danger"
                submitIcon="trash"
                iconOnly
              />
            </li>
          ))}
        </ol>
      )}
      <p className="max-w-[72ch] text-label text-ink-muted">
        {t('removeHint')}
      </p>
      <Section title={t('addTitle')}>
        <ActionForm
          action={createCategoryAction.bind(null, tenant.slug)}
          submitLabel={tCommon('add')}
          submitIcon="plus"
          layout="inline"
        >
          <Field name="name" label={t('name')} required maxLength={80} />
        </ActionForm>
      </Section>
    </>
  );
}
