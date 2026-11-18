import { getTranslations } from 'next-intl/server';
import { tableStyles } from '@/components/ui/styles';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { Field, SelectField } from '@/components/form/Field';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { ActiveBadge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { api, type ChannelName } from '@/lib/api';
import { orNotFound } from '@/lib/api/loaders';
import { requireStaff } from '@/lib/auth/staff';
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
  const tNav = await getTranslations('nav');
  const tenant = await requireStaff(tenantSlug);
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
      <PageHeader
        title={t('title')}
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

      <Section title={t('destinations')} description={t('destinationsHint')}>
        {destinations.length === 0 ? (
          <EmptyState icon="bell" compact>
            {t('noDestinations')}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className={tableStyles}>
              <thead>
                <tr>
                  <th scope="col">{t('label')}</th>
                  <th scope="col">{t('channel')}</th>
                  <th scope="col">{t('address')}</th>
                  <th scope="col">{tCommon('status')}</th>
                  <th scope="col">
                    <span className="sr-only">{tCommon('actions')}</span>
                  </th>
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
                    <td>
                      <span className="flex flex-wrap items-center gap-2">
                        <Icon
                          name={
                            destination.channel === 'email' ? 'mail' : 'phone'
                          }
                          size="sm"
                        />
                        {t(`channels.${destination.channel}`)}
                      </span>
                    </td>
                    <td className="text-ink-muted tabular-nums">
                      {destination.address}
                    </td>
                    <td>
                      <ActiveBadge active={destination.active}>
                        {destination.active
                          ? tCommon('active')
                          : tCommon('inactive')}
                      </ActiveBadge>
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <ActionForm
                        submitVariant="ghost"
                        submitSize="sm"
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
                        submitVariant="danger"
                        submitIcon="trash"
                        submitSize="sm"
                        iconOnly
                        aria-label={`${tCommon('remove')}: ${destination.label ?? destination.address}`}
                        confirm={{
                          title: tCommon('removeConfirm', {
                            name: destination.label ?? destination.address,
                          }),
                          body: tCommon('cannotUndo'),
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <hr className="border-0 border-t border-line" />
        <h3 className="text-title font-semibold">{t('addDestination')}</h3>
        <ActionForm
          action={createDestinationAction.bind(null, slug)}
          submitLabel={tCommon('add')}
          submitVariant="secondary"
          submitIcon="plus"
          columns={3}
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

      <Section title={t('channelOrder')} description={t('channelOrderHint')}>
        <ActionForm
          action={updateChannelOrderAction.bind(null, slug)}
          submitLabel={tCommon('save')}
          columns={3}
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

      <Section title={t('reminders')} description={t('remindersHint')}>
        {rules.length === 0 ? (
          <EmptyState icon="bell" compact>
            {t('noReminders')}
          </EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {rules.map((rule) => (
              <li
                key={rule.id}
                className="flex min-w-0 items-center gap-4 py-4 first:pt-0 last:pb-0 max-sm:flex-wrap"
                data-active={rule.active || undefined}
              >
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-page text-ink-muted"
                  aria-hidden="true"
                >
                  <Icon name="bell" size="sm" />
                </span>
                <p className="min-w-0 flex-1 font-medium tabular-nums">
                  {t('hoursBefore', { hours: rule.offsetMinutes / 60 })}
                </p>
                <div className="flex shrink-0 items-center gap-2 max-sm:w-full">
                  <ActiveBadge active={rule.active}>
                    {rule.active ? tCommon('active') : tCommon('inactive')}
                  </ActiveBadge>
                  <ActionForm
                    submitVariant="ghost"
                    submitSize="sm"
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
                    submitVariant="danger"
                    submitIcon="trash"
                    submitSize="sm"
                    iconOnly
                    aria-label={`${tCommon('remove')}: ${t('hoursBefore', { hours: rule.offsetMinutes / 60 })}`}
                    confirm={{
                      title: t('removeReminderConfirm'),
                      body: tCommon('cannotUndo'),
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <hr className="border-0 border-t border-line" />
        <h3 className="text-title font-semibold">{t('addReminder')}</h3>
        <ActionForm
          action={createReminderAction.bind(null, slug)}
          submitLabel={tCommon('add')}
          submitVariant="secondary"
          submitIcon="plus"
          layout="inline"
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
