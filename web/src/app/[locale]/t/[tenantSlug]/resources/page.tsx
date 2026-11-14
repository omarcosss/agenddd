import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getTenant } from '@/lib/api/loaders';
import { createResourceAction } from '../actions';

export default async function ResourcesPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('resources');
  const tCommon = await getTranslations('common');
  const tenant = await getTenant(tenantSlug);
  const resources = await api.resources.list(tenant.slug);
  const staff = tenant.role === 'owner' || tenant.role === 'staff';

  return (
    <>
      <PageHeader title={t('title')} />
      {resources.length === 0 ? (
        <EmptyState>{t('empty')}</EmptyState>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">{t('name')}</th>
              <th scope="col">{t('type')}</th>
              <th scope="col">{tCommon('status')}</th>
            </tr>
          </thead>
          <tbody>
            {resources.map((resource) => (
              <tr key={resource.id}>
                <th scope="row">
                  {staff ? (
                    <Link href={`/t/${tenant.slug}/resources/${resource.id}`}>
                      {resource.name}
                    </Link>
                  ) : (
                    resource.name
                  )}
                </th>
                <td>{resource.type}</td>
                <td>
                  {resource.active ? tCommon('active') : tCommon('inactive')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {staff ? (
        <Section title={t('newTitle')}>
          <ActionForm
            action={createResourceAction.bind(null, tenant.slug)}
            submitLabel={tCommon('create')}
          >
            <Field name="name" label={t('name')} required />
            <Field
              name="type"
              label={t('type')}
              hint={t('typeHint')}
              required
            />
            <Field
              name="timezone"
              label={t('timezone')}
              hint={t('timezoneHint')}
            />
          </ActionForm>
        </Section>
      ) : null}
    </>
  );
}
