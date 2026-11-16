import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Link } from '@/i18n/navigation';
import { api, type ServiceResponse } from '@/lib/api';
import { getTenant } from '@/lib/api/loaders';
import { createServiceAction } from '../actions';
import { ServiceFields } from './ServiceFields';
import { ServicePrice, ServiceTime } from './ServiceSummary';

/** Services grouped by category, in the categories' order; those without one last. */
export default async function ServicesPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('services');
  const tCommon = await getTranslations('common');
  const tenant = await getTenant(tenantSlug);
  const staff = tenant.role === 'owner' || tenant.role === 'staff';
  const [services, resources, categories] = await Promise.all([
    api.services.list(tenant.slug),
    staff ? api.resources.list(tenant.slug) : Promise.resolve([]),
    api.categories.list(tenant.slug),
  ]);
  const groups = [
    ...categories.map((category) => ({
      key: category.id,
      title: category.name,
      services: services.filter((s) => s.category?.id === category.id),
    })),
    {
      key: 'none',
      title: t('uncategorized'),
      services: services.filter((s) => s.category === null),
    },
  ].filter((group) => group.services.length > 0);

  const row = (service: ServiceResponse) => (
    <tr key={service.id} data-mode={service.schedulingMode}>
      <th scope="row">
        {staff ? (
          <Link href={`/t/${tenant.slug}/services/${service.id}`}>
            {service.name}
          </Link>
        ) : (
          service.name
        )}
      </th>
      <td>{t(`modes.${service.schedulingMode}`)}</td>
      <td>
        <ServiceTime service={service} />
      </td>
      <td>
        <ServicePrice service={service} />
      </td>
      <td>{service.active ? tCommon('active') : tCommon('inactive')}</td>
    </tr>
  );

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          staff ? (
            <Link href={`/t/${tenant.slug}/services/categories`}>
              {t('manageCategories')}
            </Link>
          ) : null
        }
      />
      {groups.length === 0 ? (
        <EmptyState>{t('empty')}</EmptyState>
      ) : (
        groups.map((group) => (
          <table key={group.key} data-category={group.key}>
            <caption>{group.title}</caption>
            <thead>
              <tr>
                <th scope="col">{t('name')}</th>
                <th scope="col">{t('mode')}</th>
                <th scope="col">{t('time')}</th>
                <th scope="col">{t('price')}</th>
                <th scope="col">{tCommon('status')}</th>
              </tr>
            </thead>
            <tbody>{group.services.map(row)}</tbody>
          </table>
        ))
      )}
      {staff ? (
        <Section title={t('newTitle')}>
          <ActionForm
            action={createServiceAction.bind(null, tenant.slug)}
            submitLabel={tCommon('create')}
          >
            <ServiceFields
              slug={tenant.slug}
              currency={tenant.currency}
              resources={resources}
              categories={categories}
            />
          </ActionForm>
        </Section>
      ) : null}
    </>
  );
}
