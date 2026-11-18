import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { CheckboxField } from '@/components/form/Field';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { api } from '@/lib/api';
import { orNotFound } from '@/lib/api/loaders';
import { requireStaff } from '@/lib/auth/staff';
import { deleteServiceAction, updateServiceAction } from '../../actions';
import { ServiceFields } from '../ServiceFields';

export default async function ServicePage({
  params,
}: {
  params: Promise<{ tenantSlug: string; serviceId: string }>;
}) {
  const { tenantSlug, serviceId } = await params;
  const t = await getTranslations('services');
  const tCommon = await getTranslations('common');
  const tNav = await getTranslations('nav');
  const tenant = await requireStaff(tenantSlug);
  const [service, resources, categories] = await orNotFound(
    Promise.all([
      api.services.get(tenant.slug, serviceId),
      api.resources.list(tenant.slug),
      api.categories.list(tenant.slug),
    ]),
  );
  const bound = [tenant.slug, service.id] as const;

  return (
    <>
      <PageHeader
        title={service.name}
        eyebrow={
          <Breadcrumbs
            items={[
              { label: tNav('overview'), href: `/t/${tenant.slug}` },
              { label: tNav('services'), href: `/t/${tenant.slug}/services` },
              { label: service.name },
            ]}
          />
        }
      />
      <Section title={t('editTitle')}>
        <ActionForm
          action={updateServiceAction.bind(null, ...bound)}
          submitLabel={tCommon('save')}
        >
          <ServiceFields
            slug={tenant.slug}
            currency={tenant.currency}
            resources={resources}
            categories={categories}
            service={service}
          />
          <CheckboxField
            name="active"
            label={t('active')}
            defaultChecked={service.active}
          />
        </ActionForm>
      </Section>
      <Section title={t('deleteTitle')} description={t('deleteHint')} danger>
        <div>
          <ActionForm
            action={deleteServiceAction.bind(null, ...bound)}
            submitLabel={tCommon('delete')}
            submitVariant="danger"
            submitIcon="trash"
            confirm={{
              title: t('deleteConfirm', { name: service.name }),
              body: t('deleteHint'),
            }}
          />
        </div>
      </Section>
    </>
  );
}
