import { getTranslations } from 'next-intl/server';
import { Field } from '@/components/form/Field';
import { Accordion, AccordionItem } from '@/components/ui/Accordion';
import type { WorkingWindowResponse } from '@/lib/api';

/** Periods a day can have; the actions read the same names. */
export const PERIODS_PER_DAY = 3;
/** Monday first, as on the calendar. */
const WEEKDAYS = ['1', '2', '3', '4', '5', '6', '0'] as const;

/**
 * One row per weekday with up to three periods, named
 * `start-<weekday>-<period>` and `end-<weekday>-<period>`. A period left
 * empty is not saved. Each weekday is a collapsible section showing its
 * hours; closed sections keep their fields in the page, so they still
 * submit. Each period is a fieldset, so every time field is named in full.
 */
export async function WeeklyHoursFields({
  hours,
}: {
  hours: WorkingWindowResponse[];
}) {
  const t = await getTranslations('schedule');
  const tWeekdays = await getTranslations('weekdays');
  const periods = Array.from({ length: PERIODS_PER_DAY }, (_, period) => ({
    period,
    label: t('period', { number: period + 1 }),
  }));

  return (
    <div className="@container flex flex-col" data-span>
      <Accordion multiple>
        {WEEKDAYS.map((weekday) => {
          const windows = hours.filter(
            (window) => String(window.weekday) === weekday,
          );
          return (
            <AccordionItem
              key={weekday}
              id={weekday}
              title={tWeekdays(weekday)}
              summary={
                windows.length > 0
                  ? windows
                      .map((window) => `${window.start}–${window.end}`)
                      .join(', ')
                  : t('closed')
              }
              dataAttributes={{ 'data-weekday': weekday }}
            >
              <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-x-6 gap-y-3">
                {periods.map(({ period, label }) => (
                  <fieldset
                    key={period}
                    className="flex min-w-0 items-center gap-2"
                  >
                    <legend className="sr-only">{label}</legend>
                    <span
                      aria-hidden="true"
                      className="w-18 shrink-0 text-label text-ink-muted"
                    >
                      {label}
                    </span>
                    <Field
                      name={`start-${weekday}-${period}`}
                      type="time"
                      label={t('start')}
                      hideLabel
                      defaultValue={windows[period]?.start ?? ''}
                      className="flex-1"
                    />
                    <span aria-hidden="true" className="text-ink-subtle">
                      –
                    </span>
                    <Field
                      name={`end-${weekday}-${period}`}
                      type="time"
                      label={t('end')}
                      hideLabel
                      defaultValue={windows[period]?.end ?? ''}
                      className="flex-1"
                    />
                  </fieldset>
                ))}
              </div>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}
