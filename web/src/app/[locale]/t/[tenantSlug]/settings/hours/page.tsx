import { timeZoneLabel } from '@/lib/time-zone-labels';
import { getLocale, getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { ExceptionsSection } from '@/components/schedule/ExceptionsSection';
import { WeeklyHoursEditor } from '@/components/schedule/WeeklyHoursEditor';
import { api } from '@/lib/api';
import { orNotFound } from '@/lib/api/loaders';
import { requireStaff } from '@/lib/auth/staff';
import {
  createBusinessExceptionAction,
  removeBusinessExceptionAction,
  replaceBusinessHoursAction,
} from '../../actions';

/** The establishment's opening hours (RF16), followed by every resource that uses them. */
export default async function BusinessHoursPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('businessHours');
  const tCommon = await getTranslations('common');
  const tNav = await getTranslations('nav');
  const tenant = await requireStaff(tenantSlug);
  const [hours, exceptions] = await orNotFound(
    Promise.all([
      api.businessHours.get(tenant.slug),
      api.businessHours.exceptions(tenant.slug),
    ]),
  );

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('intro', {
          timezone: timeZoneLabel(tenant.timezone, await getLocale()),
        })}
        eyebrow={
          <Breadcrumbs
            items={[
              { label: tNav('overview'), href: `/t/${tenant.slug}` },
              { label: tNav('settings'), href: `/t/${tenant.slug}/settings` },
              { label: t('title') },
            ]}
          />
        }
      />
      <Section title={t('weekly')}>
        <ActionForm
          action={replaceBusinessHoursAction.bind(null, tenant.slug)}
          submitLabel={tCommon('save')}
        >
          <WeeklyHoursEditor hours={hours} />
        </ActionForm>
      </Section>
      <ExceptionsSection
        title={t('exceptions')}
        hint={t('exceptionsHint')}
        exceptions={exceptions}
        timeZone={tenant.timezone}
        removeAction={(exceptionId) =>
          removeBusinessExceptionAction.bind(null, tenant.slug, exceptionId)
        }
        addAction={createBusinessExceptionAction.bind(
          null,
          tenant.slug,
          tenant.timezone,
        )}
      />
    </>
  );
}
