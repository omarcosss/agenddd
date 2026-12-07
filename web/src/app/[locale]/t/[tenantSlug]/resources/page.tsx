import { getLocale, getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { TimeZoneField } from '@/components/form/TimeZoneField';
import { timeZoneLabel } from '@/lib/time-zone-labels';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Avatar } from '@/components/ui/Avatar';
import { ActiveBadge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { requireStaff } from '@/lib/auth/staff';
import { createResourceAction } from '../actions';

export default async function ResourcesPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('resources');
  const locale = await getLocale();
  const tCommon = await getTranslations('common');
  const tenant = await requireStaff(tenantSlug);
  const resources = await api.resources.list(tenant.slug);
  const staff = tenant.role === 'owner' || tenant.role === 'staff';

  return (
    <>
      <PageHeader
        title={t('title')}
        description={timeZoneLabel(tenant.timezone, locale)}
      />
      {resources.length === 0 ? (
        <EmptyState icon="users">{t('empty')}</EmptyState>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg bg-card p-6 max-sm:p-5">
          {resources.map((resource) => (
            <li
              key={resource.id}
              className="flex min-w-0 items-center gap-4 py-4 first:pt-0 last:pb-0 max-sm:flex-wrap"
            >
              <Avatar name={resource.name} size="md" />
              <div className="min-w-0 flex-1">
                {staff ? (
                  <Link
                    href={`/t/${tenant.slug}/resources/${resource.id}`}
                    className="block font-medium text-ink no-underline hover:underline"
                  >
                    {resource.name}
                  </Link>
                ) : (
                  <span className="block font-medium text-ink no-underline hover:underline">
                    {resource.name}
                  </span>
                )}
                <p className="flex flex-wrap gap-x-3 text-label text-ink-muted">
                  <span>{resource.type}</span>
                  {resource.timezone ? (
                    <span>{timeZoneLabel(resource.timezone, locale)}</span>
                  ) : null}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2 max-sm:w-full">
                <ActiveBadge active={resource.active}>
                  {resource.active ? tCommon('active') : tCommon('inactive')}
                </ActiveBadge>
                {staff ? (
                  <Icon name="chevron-right" className="text-ink-subtle" />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {staff ? (
        <Section title={t('newTitle')}>
          <ActionForm
            action={createResourceAction.bind(null, tenant.slug)}
            submitLabel={tCommon('create')}
            submitIcon="plus"
            columns={3}
          >
            <Field name="name" label={t('name')} required />
            <Field
              name="type"
              label={t('type')}
              hint={t('typeHint')}
              required
            />
            <div className="col-span-full">
              <TimeZoneField businessZone={tenant.timezone} />
            </div>
          </ActionForm>
        </Section>
      ) : null}
    </>
  );
}
