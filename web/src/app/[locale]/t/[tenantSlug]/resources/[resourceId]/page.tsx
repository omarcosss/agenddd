import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { CheckboxField, ChoiceGroup, Field } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { ExceptionsSection } from '@/components/schedule/ExceptionsSection';
import { WeeklyHoursFields } from '@/components/schedule/WeeklyHoursFields';
import { api } from '@/lib/api';
import { getTenant, orNotFound } from '@/lib/api/loaders';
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
  const tCommon = await getTranslations('common');
  const tenant = await getTenant(tenantSlug);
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
      <PageHeader title={resource.name} description={resource.type} />

      <Section title={t('editTitle')}>
        <ActionForm
          action={updateResourceAction.bind(null, ...bound)}
          submitLabel={tCommon('save')}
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
          <Field
            name="timezone"
            label={t('timezone')}
            hint={t('timezoneHint')}
            defaultValue={resource.timezone ?? ''}
          />
          <ChoiceGroup
            type="radio"
            name="hours"
            legend={t('hoursSource')}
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
        <p>
          {resource.usesBusinessHours
            ? t('workingHoursInherited')
            : t('workingHoursHint')}
        </p>
        <ActionForm
          action={replaceWorkingHoursAction.bind(null, ...bound)}
          submitLabel={tCommon('save')}
        >
          <WeeklyHoursFields hours={hours} />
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

      <Section title={t('deleteTitle')}>
        <p>{t('deleteHint')}</p>
        <ActionForm
          action={deleteResourceAction.bind(null, ...bound)}
          submitLabel={tCommon('delete')}
        />
      </Section>
    </>
  );
}
