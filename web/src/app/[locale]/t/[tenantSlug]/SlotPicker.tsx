import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { TimeSlots } from '@/components/form/Field';
import type { AvailabilityResponse } from '@/lib/api';
import type { FormAction } from '@/lib/form-state';

/** Past this many slots, a resource's times are grouped by part of the day. */
const GROUP_AFTER = 8;
const DAY_PARTS = ['morning', 'afternoon', 'evening'] as const;

/** Morning, afternoon or evening, on the clock of the resource. */
function dayPart(instant: string, timeZone: string) {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone,
    }).format(new Date(instant)),
  );
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}

interface SlotPickerProps {
  availability: AvailabilityResponse;
  /** More fields, shown before the button: notes, the client. */
  children?: ReactNode;
  /** Receives the chosen slot as the `slot` field: `<resourceId>|<startsAt>`. */
  action: FormAction;
  submitLabel: string;
}

/** The free slots of a day, one grid of time slots per resource. */
export async function SlotPicker({
  availability,
  children,
  action,
  submitLabel,
}: SlotPickerProps) {
  const t = await getTranslations('bookings');
  const format = await getFormatter();
  const resources = availability.resources.filter(
    (resource) => resource.slots.length > 0,
  );

  if (resources.length === 0) {
    return (
      <EmptyState icon="clock" compact>
        {t('noSlots')}
      </EmptyState>
    );
  }

  const sections = resources.map((resource) => {
    const options = resource.slots.map((slot) => ({
      value: `${resource.resourceId}|${slot.startsAt}`,
      label: format.dateTime(new Date(slot.startsAt), {
        timeStyle: 'short',
        timeZone: resource.timezone,
      }),
      part: dayPart(slot.startsAt, resource.timezone),
    }));
    return {
      title: t('slotsFor', { resource: resource.resourceName }),
      parts:
        options.length > GROUP_AFTER
          ? DAY_PARTS.map((part) => ({
              label: t(`dayParts.${part}`),
              options: options.filter((option) => option.part === part),
            })).filter((group) => group.options.length > 0)
          : [{ options }],
    };
  });

  return (
    <ActionForm
      action={action}
      submitLabel={submitLabel}
      submitSize="lg"
      fullWidthSubmit
    >
      <TimeSlots
        name="slot"
        label={t('slotsTitle')}
        sections={sections}
        collapsible
      />
      {children}
    </ActionForm>
  );
}
