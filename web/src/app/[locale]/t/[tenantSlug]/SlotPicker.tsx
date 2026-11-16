import { getFormatter, getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { ChoiceGroup } from '@/components/form/Field';
import type { ReactNode } from 'react';
import type { AvailabilityResponse } from '@/lib/api';
import type { FormAction } from '@/lib/form-state';

interface SlotPickerProps {
  availability: AvailabilityResponse;
  /** More fields, shown before the button: notes, the client. */
  children?: ReactNode;
  /** Receives the chosen slot as the `slot` field: `<resourceId>|<startsAt>`. */
  action: FormAction;
  submitLabel: string;
  className?: string;
}

/** The free slots of a day, one group of radio buttons per resource. */
export async function SlotPicker({
  availability,
  children,
  action,
  submitLabel,
  className,
}: SlotPickerProps) {
  const t = await getTranslations('bookings');
  const format = await getFormatter();
  const resources = availability.resources.filter(
    (resource) => resource.slots.length > 0,
  );

  if (resources.length === 0) {
    return <EmptyState className={className}>{t('noSlots')}</EmptyState>;
  }
  return (
    <ActionForm action={action} submitLabel={submitLabel} className={className}>
      {resources.map((resource) => (
        <ChoiceGroup
          key={resource.resourceId}
          type="radio"
          name="slot"
          required
          legend={t('slotsFor', { resource: resource.resourceName })}
          options={resource.slots.map((slot) => ({
            value: `${resource.resourceId}|${slot.startsAt}`,
            label: format.dateTime(new Date(slot.startsAt), {
              timeStyle: 'short',
              timeZone: resource.timezone,
            }),
          }))}
        />
      ))}
      {children}
    </ActionForm>
  );
}
