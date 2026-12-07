import { getLocale, getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { CheckboxField, ChoiceGroup, Field } from '@/components/form/Field';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { TimeZoneField } from '@/components/form/TimeZoneField';
import { timeZoneLabel } from '@/lib/time-zone-labels';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Alert } from '@/components/ui/Alert';
import { ExceptionsSection } from '@/components/schedule/ExceptionsSection';
import { WeeklyHoursEditor } from '@/components/schedule/WeeklyHoursEditor';
import { api } from '@/lib/api';
import { orNotFound } from '@/lib/api/loaders';
import { requireStaff } from '@/lib/auth/staff';
import {
  createExceptionAction,
  deleteResourceAction,
  removeExceptionAction,
  replaceWorkingHoursAction,
  updateResourceAction,
} from '../../actions';

export default async function ResourcePage({
  params,
}: {
  params: Promise<{ tenantSlug: string; resourceId: string }>;
}) {
  const { tenantSlug, resourceId } = await params;
  const t = await getTranslations('resources');
  const locale = await getLocale();
  const tCommon = await getTranslations('common');
  const tNav = await getTranslations('nav');
  const tenant = await requireStaff(tenantSlug);
  const resource = await orNotFound(api.resources.get(tenant.slug, resourceId));
  const [hours, exceptions] = await orNotFound(
    Promise.all([
      api.agenda.workingHours(tenant.slug, resource.id),
      api.agenda.exceptions(tenant.slug, resource.id),
    ]),
  );
  const timeZone = resource.timezone ?? tenant.timezone;
  const bound = [tenant.slug, resource.id] as const;

  return (
    <>
      <PageHeader
        title={resource.name}
        description={`${resource.type} · ${timeZoneLabel(timeZone, locale)}`}
        eyebrow={
          <Breadcrumbs
            items={[
              { label: tNav('overview'), href: `/t/${tenant.slug}` },
              { label: tNav('resources'), href: `/t/${tenant.slug}/resources` },
              { label: resource.name },
            ]}
          />
        }
      />

      <Section title={t('editTitle')}>
        <ActionForm
          action={updateResourceAction.bind(null, ...bound)}
          submitLabel={tCommon('save')}
          columns={3}
        >
          <Field
            name="name"
            label={t('name')}
            defaultValue={resource.name}
            required
          />
          <Field
            name="type"
            label={t('type')}
            hint={t('typeHint')}
            defaultValue={resource.type}
            required
          />
          <div className="col-span-full">
            <TimeZoneField
              businessZone={tenant.timezone}
              defaultValue={resource.timezone ?? undefined}
            />
          </div>
          <ChoiceGroup
            type="radio"
            name="hours"
            legend={t('hoursSource')}
            appearance="cards"
            required
            defaultValues={[resource.usesBusinessHours ? 'business' : 'own']}
            options={[
              { value: 'business', label: t('useBusinessHours') },
              { value: 'own', label: t('useOwnHours') },
            ]}
          />
          <CheckboxField
            name="active"
            label={t('active')}
            defaultChecked={resource.active}
          />
        </ActionForm>
      </Section>

      <Section title={t('workingHours')}>
        {resource.usesBusinessHours ? (
          <Alert tone="info">{t('workingHoursInherited')}</Alert>
        ) : (
          <p className="max-w-[72ch] text-label text-ink-muted">
            {t('workingHoursHint')}
          </p>
        )}
        <ActionForm
          action={replaceWorkingHoursAction.bind(null, ...bound)}
          submitLabel={tCommon('save')}
        >
          <WeeklyHoursEditor hours={hours} />
        </ActionForm>
      </Section>

      <ExceptionsSection
        title={t('exceptions')}
        hint={t('exceptionsHint')}
        exceptions={exceptions}
        timeZone={timeZone}
        removeAction={(exceptionId) =>
          removeExceptionAction.bind(null, ...bound, exceptionId)
        }
        addAction={createExceptionAction.bind(null, ...bound, timeZone)}
      />

      <Section title={t('deleteTitle')} description={t('deleteHint')} danger>
        <div>
          <ActionForm
            action={deleteResourceAction.bind(null, ...bound)}
            submitLabel={tCommon('delete')}
            submitVariant="danger"
            submitIcon="trash"
            confirm={{
              title: t('deleteConfirm', { name: resource.name }),
              body: t('deleteHint'),
            }}
          />
        </div>
      </Section>
    </>
  );
}
