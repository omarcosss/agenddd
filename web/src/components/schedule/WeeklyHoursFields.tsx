import { getTranslations } from 'next-intl/server';
import { Field } from '@/components/form/Field';
import type { WorkingWindowResponse } from '@/lib/api';

/** Periods a day can have; the actions read the same names. */
export const PERIODS_PER_DAY = 3;
const WEEKDAYS = ['0', '1', '2', '3', '4', '5', '6'] as const;

/**
 * One fieldset per weekday with up to three periods, named
 * `start-<weekday>-<period>` and `end-<weekday>-<period>`. A period left
 * empty is not saved.
 */
export async function WeeklyHoursFields({
  hours,
}: {
  hours: WorkingWindowResponse[];
}) {
  const t = await getTranslations('schedule');
  const tWeekdays = await getTranslations('weekdays');
  return WEEKDAYS.map((weekday) => {
    const windows = hours.filter(
      (window) => String(window.weekday) === weekday,
    );
    return (
      <fieldset key={weekday} data-weekday={weekday}>
        <legend>{tWeekdays(weekday)}</legend>
        {Array.from({ length: PERIODS_PER_DAY }, (_, period) => (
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
  });
}
