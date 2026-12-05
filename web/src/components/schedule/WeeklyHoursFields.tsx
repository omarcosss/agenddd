'use client';

import { useTranslations } from 'next-intl';
import { Field } from '@/components/form/Field';
import { Accordion, AccordionItem } from '@/components/ui/Accordion';
import { WEEKDAYS, type Period, type Week } from '@/lib/schedule/week';

/**
 * The detailed view of the weekly hours: one row per weekday with up to
 * three periods, named `start-<weekday>-<period>` and
 * `end-<weekday>-<period>`. A period left empty is not saved. Each weekday
 * is a collapsible section showing its hours; closed sections keep their
 * fields in the page, so they still submit. Each period is a fieldset, so
 * every time field is named in full.
 */
export function WeeklyHoursFields({
  week,
  onChange,
}: {
  week: Week;
  onChange: (weekday: number, period: number, change: Partial<Period>) => void;
}) {
  const t = useTranslations('schedule');
  const tWeekdays = useTranslations('weekdays');

  return (
    <div className="@container flex flex-col">
      <Accordion multiple>
        {WEEKDAYS.map((weekday) => {
          const periods = week[weekday] ?? [];
          const filled = periods.filter(({ start, end }) => start && end);
          const day = tWeekdays(`${weekday}`);
          return (
            <AccordionItem
              key={weekday}
              id={String(weekday)}
              title={day}
              summary={
                filled.length > 0
                  ? filled.map(({ start, end }) => `${start}–${end}`).join(', ')
                  : t('closed')
              }
              dataAttributes={{ 'data-weekday': String(weekday) }}
            >
              <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-x-6 gap-y-3">
                {periods.map((value, period) => {
                  const label = t('period', { number: period + 1 });
                  return (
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
                        value={value.start}
                        onValueChange={(start) =>
                          onChange(weekday, period, { start })
                        }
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
                        value={value.end}
                        onValueChange={(end) =>
                          onChange(weekday, period, { end })
                        }
                        className="flex-1"
                      />
                    </fieldset>
                  );
                })}
              </div>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}
