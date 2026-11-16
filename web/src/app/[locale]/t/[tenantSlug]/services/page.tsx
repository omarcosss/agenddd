import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Money } from '@/components/Money';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getTenant } from '@/lib/api/loaders';
import { createServiceAction } from '../actions';
import { ServiceFields } from './ServiceFields';

export default async function ServicesPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('services');
  const tCommon = await getTranslations('common');
  const tenant = await getTenant(tenantSlug);
  const [services, resources] = await Promise.all([
    api.services.list(tenant.slug),
    api.resources.list(tenant.slug),
  ]);
  const staff = tenant.role === 'owner' || tenant.role === 'staff';

  return (
    <>
      <PageHeader title={t('title')} />
      {services.length === 0 ? (
        <EmptyState>{t('empty')}</EmptyState>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">{t('name')}</th>
              <th scope="col">{t('duration')}</th>
              <th scope="col">{t('price')}</th>
              <th scope="col">{tCommon('status')}</th>
            </tr>
          </thead>
          <tbody>
            {services.map((service) => (
              <tr key={service.id}>
                <th scope="row">
                  {staff ? (
                    <Link href={`/t/${tenant.slug}/services/${service.id}`}>
                      {service.name}
                    </Link>
                  ) : (
                    service.name
                  )}
                </th>
                <td>
                  {service.durationMinutes === null
                    ? null
                    : t('durationValue', { minutes: service.durationMinutes })}
                </td>
                <td>
                  {service.priceCents === null ? null : (
                    <Money
                      cents={service.priceCents}
                      currency={service.currency}
                    />
                  )}
                </td>
                <td>
                  {service.active ? tCommon('active') : tCommon('inactive')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
            />
          </ActionForm>
        </Section>
      ) : null}
    </>
  );
}
