import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { ActiveBadge, Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { FormDialog } from '@/components/ui/FormDialog';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';
import { api, type ServiceResponse } from '@/lib/api';
import { requireStaff } from '@/lib/auth/staff';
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
  const tenant = await requireStaff(tenantSlug);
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
    <li
      key={service.id}
      className="flex min-w-0 items-center gap-4 py-4 first:pt-0 last:pb-0 max-sm:flex-wrap"
      data-mode={service.schedulingMode}
    >
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full bg-page text-ink-muted"
        aria-hidden="true"
      >
        <Icon
          name={service.schedulingMode === 'order' ? 'shopping-bag' : 'clock'}
          size="sm"
        />
      </span>
      <div className="min-w-0 flex-1">
        {staff ? (
          <Link
            href={`/t/${tenant.slug}/services/${service.id}`}
            className="block font-medium text-ink no-underline hover:underline"
          >
            {service.name}
          </Link>
        ) : (
          <span className="block font-medium text-ink no-underline hover:underline">
            {service.name}
          </span>
        )}
        <p className="flex flex-wrap gap-x-3 text-label text-ink-muted">
          <span>{t(`modes.${service.schedulingMode}`)}</span>
          <span>
            <ServiceTime service={service} />
          </span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2 max-sm:w-full">
        <span className="whitespace-nowrap font-semibold tabular-nums">
          <ServicePrice service={service} />
        </span>
        {service.pricingType === 'quote' && service.priceCents !== null ? (
          <Badge tone="info">{t('pricingTypes.quote')}</Badge>
        ) : null}
        <ActiveBadge active={service.active}>
          {service.active ? tCommon('active') : tCommon('inactive')}
        </ActiveBadge>
      </div>
    </li>
  );

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          staff ? (
            <>
              <ButtonLink
                href={`/t/${tenant.slug}/services/categories`}
                variant="secondary"
                iconStart="folder"
              >
                {t('manageCategories')}
              </ButtonLink>
              <FormDialog
                title={t('newTitle')}
                triggerLabel={t('newTitle')}
                triggerIcon="plus"
                triggerVariant="primary"
                size="lg"
              >
                <ActionForm
                  action={createServiceAction.bind(null, tenant.slug)}
                  submitLabel={tCommon('create')}
                  submitIcon="plus"
                  closeOnSuccess
                >
                  <ServiceFields
                    slug={tenant.slug}
                    currency={tenant.currency}
                    resources={resources}
                    categories={categories}
                  />
                </ActionForm>
              </FormDialog>
            </>
          ) : null
        }
      />
      {groups.length === 0 ? (
        <EmptyState icon="tag">{t('empty')}</EmptyState>
      ) : (
        groups.map((group) => (
          <Section key={group.key} title={group.title}>
            <ul
              className="flex flex-col divide-y divide-line"
              data-category={group.key}
            >
              {group.services.map(row)}
            </ul>
          </Section>
        ))
      )}
    </>
  );
}
