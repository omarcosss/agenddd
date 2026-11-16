import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { Field, SelectField } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { api, type ChannelName } from '@/lib/api';
import { getTenant, orNotFound } from '@/lib/api/loaders';
import {
  createDestinationAction,
  createReminderAction,
  removeDestinationAction,
  removeReminderAction,
  setDestinationActiveAction,
  setReminderActiveAction,
  updateChannelOrderAction,
} from '../../actions';

const CHANNELS = ['email', 'sms', 'whatsapp'] as const satisfies ChannelName[];
/** One select per place in the order, read back as `channel-0`, `channel-1`, `channel-2`. */
const POSITIONS = [0, 1, 2] as const;

/** Who hears from the establishment, how clients are reached, and when they are reminded. */
export default async function NotificationSettingsPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('notificationSettings');
  const tCommon = await getTranslations('common');
  const tenant = await getTenant(tenantSlug);
  const slug = tenant.slug;
  const [destinations, rules, settings] = await orNotFound(
    Promise.all([
      api.notifications.destinations(slug),
      api.notifications.rules(slug),
      api.notifications.settings(slug),
    ]),
  );
  const channelOptions = CHANNELS.map((channel) => ({
    value: channel,
    label: t(`channels.${channel}`),
  }));

  return (
    <>
      <PageHeader title={t('title')} />

      <Section title={t('destinations')}>
        <p>{t('destinationsHint')}</p>
        {destinations.length === 0 ? (
          <EmptyState>{t('noDestinations')}</EmptyState>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">{t('label')}</th>
                <th scope="col">{t('channel')}</th>
                <th scope="col">{t('address')}</th>
                <th scope="col">{tCommon('status')}</th>
                <th scope="col">{tCommon('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {destinations.map((destination) => (
                <tr
                  key={destination.id}
                  data-active={destination.active || undefined}
                >
                  <th scope="row">
                    {destination.label ?? destination.address}
                  </th>
                  <td>{t(`channels.${destination.channel}`)}</td>
                  <td>{destination.address}</td>
                  <td>
                    {destination.active
                      ? tCommon('active')
                      : tCommon('inactive')}
                  </td>
                  <td>
                    <ActionForm
                      action={setDestinationActiveAction.bind(
                        null,
                        slug,
                        destination.id,
                        !destination.active,
                      )}
                      submitLabel={
                        destination.active ? t('turnOff') : t('turnOn')
                      }
                    />
                    <ActionForm
                      action={removeDestinationAction.bind(
                        null,
                        slug,
                        destination.id,
                      )}
                      submitLabel={tCommon('remove')}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <h3>{t('addDestination')}</h3>
        <ActionForm
          action={createDestinationAction.bind(null, slug)}
          submitLabel={tCommon('add')}
        >
          <SelectField
            name="channel"
            label={t('channel')}
            options={channelOptions}
          />
          <Field
            name="address"
            label={t('address')}
            hint={t('addressHint')}
            required
            maxLength={254}
          />
          <Field
            name="label"
            label={t('label')}
            hint={t('labelHint')}
            maxLength={80}
          />
        </ActionForm>
      </Section>

      <Section title={t('channelOrder')}>
        <p>{t('channelOrderHint')}</p>
        <ActionForm
          action={updateChannelOrderAction.bind(null, slug)}
          submitLabel={tCommon('save')}
        >
          {POSITIONS.map((position) => (
            <SelectField
              key={position}
              name={`channel-${position}`}
              label={t('position', { number: position + 1 })}
              defaultValue={settings.clientChannelPriority[position] ?? ''}
              options={[
                ...(position === 0 ? [] : [{ value: '', label: t('none') }]),
                ...channelOptions,
              ]}
            />
          ))}
        </ActionForm>
      </Section>

      <Section title={t('reminders')}>
        <p>{t('remindersHint')}</p>
        {rules.length === 0 ? (
          <EmptyState>{t('noReminders')}</EmptyState>
        ) : (
          <ul>
            {rules.map((rule) => (
              <li key={rule.id} data-active={rule.active || undefined}>
                {t('hoursBefore', { hours: rule.offsetMinutes / 60 })}{' '}
                {rule.active ? null : `(${tCommon('inactive')})`}
                <ActionForm
                  action={setReminderActiveAction.bind(
                    null,
                    slug,
                    rule.id,
                    !rule.active,
                  )}
                  submitLabel={rule.active ? t('turnOff') : t('turnOn')}
                />
                <ActionForm
                  action={removeReminderAction.bind(null, slug, rule.id)}
                  submitLabel={tCommon('remove')}
                />
              </li>
            ))}
          </ul>
        )}
        <h3>{t('addReminder')}</h3>
        <ActionForm
          action={createReminderAction.bind(null, slug)}
          submitLabel={tCommon('add')}
        >
          <Field
            name="hours"
            type="number"
            label={t('hours')}
            hint={t('hoursHint')}
            min={1}
            max={168}
            step="0.5"
            required
          />
        </ActionForm>
      </Section>
    </>
  );
}
