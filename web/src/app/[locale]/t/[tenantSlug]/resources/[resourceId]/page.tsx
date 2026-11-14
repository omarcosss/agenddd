import { getTranslations } from 'next-intl/server';
import { DateTime } from '@/components/DateTime';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { CheckboxField, Field, SelectField } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { api } from '@/lib/api';
import { getTenant, orNotFound } from '@/lib/api/loaders';
import {
  createExceptionAction,
  deleteResourceAction,
  removeExceptionAction,
  replaceWorkingHoursAction,
  updateResourceAction,
} from '../../actions';

const WEEKDAYS = ['0', '1', '2', '3', '4', '5', '6'] as const;
const PERIODS = [0, 1] as const;

export default async function ResourcePage({
  params,
}: {
  params: Promise<{ tenantSlug: string; resourceId: string }>;
}) {
  const { tenantSlug, resourceId } = await params;
  const t = await getTranslations('resources');
  const tWeekdays = await getTranslations('weekdays');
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
          <CheckboxField
            name="active"
            label={t('active')}
            defaultChecked={resource.active}
          />
        </ActionForm>
      </Section>

      <Section title={t('workingHours')}>
        <p>{t('workingHoursHint')}</p>
        <ActionForm
          action={replaceWorkingHoursAction.bind(null, ...bound)}
          submitLabel={tCommon('save')}
        >
          {WEEKDAYS.map((weekday) => {
            const windows = hours.filter(
              (window) => String(window.weekday) === weekday,
            );
            return (
              <fieldset key={weekday}>
                <legend>{tWeekdays(weekday)}</legend>
                {PERIODS.map((period) => (
                  <fieldset key={period}>
                    <legend>{t('period', { number: period + 1 })}</legend>
                    <Field
                      name={`start-${weekday}-${period}`}
                      type="time"
                      label={t('start')}
                      defaultValue={windows[period]?.start ?? ''}
                    />
                    <Field
                      name={`end-${weekday}-${period}`}
                      type="time"
                      label={t('end')}
                      defaultValue={windows[period]?.end ?? ''}
                    />
                  </fieldset>
                ))}
              </fieldset>
            );
          })}
        </ActionForm>
      </Section>

      <Section title={t('exceptions')}>
        {exceptions.length === 0 ? (
          <EmptyState>{t('noExceptions')}</EmptyState>
        ) : (
          <ul>
            {exceptions.map((exception) => (
              <li key={exception.id}>
                {t(`exceptionTypes.${exception.type}`)}:{' '}
                <DateTime value={exception.startsAt} timeZone={timeZone} /> –{' '}
                <DateTime value={exception.endsAt} timeZone={timeZone} />
                {exception.reason ? ` (${exception.reason})` : null}
                <ActionForm
                  action={removeExceptionAction.bind(
                    null,
                    ...bound,
                    exception.id,
                  )}
                  submitLabel={tCommon('remove')}
                />
              </li>
            ))}
          </ul>
        )}
        <h3>{t('addException')}</h3>
        <ActionForm
          action={createExceptionAction.bind(null, ...bound, timeZone)}
          submitLabel={tCommon('add')}
        >
          <SelectField
            name="type"
            label={t('exceptionType')}
            options={[
              { value: 'block', label: t('exceptionTypes.block') },
              { value: 'extra', label: t('exceptionTypes.extra') },
            ]}
          />
          <Field
            name="startsAt"
            type="datetime-local"
            label={t('startsAt')}
            required
          />
          <Field
            name="endsAt"
            type="datetime-local"
            label={t('endsAt')}
            required
          />
          <Field name="reason" label={t('reason')} maxLength={200} />
        </ActionForm>
      </Section>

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
