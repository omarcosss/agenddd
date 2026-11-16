import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { ChoiceGroup } from '@/components/form/Field';
import type { OrderDatesResponse } from '@/lib/api';
import type { FormAction } from '@/lib/form-state';

interface OrderPickerProps {
  dates: OrderDatesResponse;
  /** Receives the chosen pickup time as the `slot` field: `|<startsAt>`, with no resource. */
  action: FormAction;
  submitLabel: string;
  children?: ReactNode;
}

/**
 * Pickup or delivery times of an order (RF19), one group per day. A day
 * that has no room left is named, without times.
 */
export async function OrderPicker({
  dates,
  action,
  submitLabel,
  children,
}: OrderPickerProps) {
  const t = await getTranslations('bookings');
  const format = await getFormatter();
  if (dates.dates.length === 0) {
    return <EmptyState>{t('noOrderDates')}</EmptyState>;
  }
  const dayLabel = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      dateStyle: 'full',
      timeZone: 'UTC',
    });
  return (
    <ActionForm action={action} submitLabel={submitLabel}>
      {dates.dates.map((day) =>
        day.pickupTimes.length === 0 ? (
          <p key={day.date} data-day-full>
            {t('dayFull', { day: dayLabel(day.date) })}
          </p>
        ) : (
          <ChoiceGroup
            key={day.date}
            type="radio"
            name="slot"
            required
            legend={
              day.remaining === null
                ? dayLabel(day.date)
                : t('dayRemaining', {
                    day: dayLabel(day.date),
                    count: day.remaining,
                  })
            }
            options={day.pickupTimes.map((time) => ({
              value: `|${time}`,
              label: format.dateTime(new Date(time), {
                timeStyle: 'short',
                timeZone: dates.timezone,
              }),
            }))}
          />
        ),
      )}
      {children}
    </ActionForm>
  );
}
