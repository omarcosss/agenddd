'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import {
  Checkbox,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components';
import { SelectField } from '@/components/form/Field';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { Icon } from '@/components/ui/Icon';
import {
  fromGroups,
  HALF_HOURS,
  toGroups,
  toWeek,
  WEEKDAYS,
  type Group,
  type Period,
  type Week,
} from '@/lib/schedule/week';
import { WeeklyHoursFields } from './WeeklyHoursFields';

type Mode = 'simple' | 'detailed';
/** A group on screen, with an identity that outlives the ones removed before it. */
type Row = Group & { id: number };

const toRows = (groups: Group[]): Row[] =>
  groups.map((group, id) => ({ ...group, id }));

/** What to start from when there are no hours yet. */
const blank = (): Row[] => [
  { id: 0, days: [1, 2, 3, 4, 5], start: '', end: '' },
];

/**
 * The weekly hours of a form, in two views of the same week: groups of days
 * that share their hours, or each day period by period. Submits `hoursMode`
 * and, in the simple view, the groups as JSON in `groups`.
 */
export function WeeklyHoursEditor({
  hours,
}: {
  hours: (Period & { weekday: number })[];
}) {
  const t = useTranslations('schedule');
  const [week, setWeek] = useState<Week>(() => toWeek(hours));
  const [rows, setRows] = useState<Row[]>(() => {
    const groups = toGroups(toWeek(hours));
    return groups?.length ? toRows(groups) : blank();
  });
  const [mode, setMode] = useState<Mode>(() =>
    toGroups(toWeek(hours)) ? 'simple' : 'detailed',
  );
  const [doesNotFit, setDoesNotFit] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // React resets a form after its action, and React Aria's fields answer by
  // going back to their first value. What is on screen is what was sent.
  useEffect(() => {
    const form = root.current?.closest('form');
    const keep = (event: Event) => event.preventDefault();
    form?.addEventListener('reset', keep, true);
    return () => form?.removeEventListener('reset', keep, true);
  }, []);

  function choose(next: Mode) {
    setDoesNotFit(false);
    if (next === mode) {
      return;
    }
    if (next === 'detailed') {
      setWeek(fromGroups(rows));
    } else if (JSON.stringify(week) !== JSON.stringify(fromGroups(rows))) {
      // Changed in the detailed view: read the groups from it.
      const groups = toGroups(week);
      if (!groups) {
        setDoesNotFit(true);
        return;
      }
      setRows(groups.length ? toRows(groups) : blank());
    }
    setMode(next);
  }

  function startOver() {
    setRows(blank());
    setDoesNotFit(false);
    setMode('simple');
  }

  return (
    <div ref={root} className="flex flex-col gap-4" data-span>
      <input type="hidden" name="hoursMode" value={mode} />
      <ToggleButtonGroup
        aria-label={t('modeLabel')}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[mode]}
        onSelectionChange={(keys) => choose([...keys][0] as Mode)}
        className="inline-flex gap-0.5 self-start rounded-sm bg-card p-[3px]"
      >
        {(['simple', 'detailed'] as const).map((id) => (
          <ToggleButton
            key={id}
            id={id}
            className="cursor-pointer rounded-[8px] px-4 py-1.5 text-label font-medium text-ink-muted outline-none focus-visible:ring-2 focus-visible:ring-brand selected:bg-page selected:text-ink selected:shadow-sm"
          >
            {t(id)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {doesNotFit ? (
        <Alert tone="info" role="status">
          <span className="flex flex-col items-start gap-2">
            {t('doesNotFit')}
            <Button variant="secondary" size="sm" onPress={startOver}>
              {t('startOver')}
            </Button>
          </span>
        </Alert>
      ) : null}

      {mode === 'simple' ? (
        <SimpleHours rows={rows} onChange={setRows} />
      ) : (
        <WeeklyHoursFields
          week={week}
          onChange={(weekday, period, change) =>
            setWeek((current) =>
              current.map((periods, day) =>
                day === weekday
                  ? periods.map((value, index) =>
                      index === period ? { ...value, ...change } : value,
                    )
                  : periods,
              ),
            )
          }
        />
      )}
    </div>
  );
}

function SimpleHours({
  rows,
  onChange,
}: {
  rows: Row[];
  onChange: (rows: Row[]) => void;
}) {
  const t = useTranslations('schedule');
  const tWeekdays = useTranslations('weekdays');
  const closed = WEEKDAYS.filter(
    (day) => !rows.some((row) => row.days.includes(day)),
  );
  const update = (id: number, change: Partial<Row>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));

  /** A day belongs to one group at most. */
  const pick = (id: number, days: number[]) =>
    onChange(
      rows.map((row) =>
        row.id === id
          ? { ...row, days: WEEKDAYS.filter((day) => days.includes(day)) }
          : { ...row, days: row.days.filter((day) => !days.includes(day)) },
      ),
    );

  const time = (
    name: string,
    label: string,
    value: string,
    onValue: (value: string) => void,
  ) => (
    <SelectField
      name={name}
      label={label}
      value={value}
      onChange={onValue}
      options={[
        { value: '', label: '--:--' },
        ...HALF_HOURS.map((option) => ({ value: option, label: option })),
      ]}
      className="w-32"
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <input
        type="hidden"
        name="groups"
        value={JSON.stringify(rows.map(({ id: _id, ...group }) => group))}
      />
      {rows.map((row, index) => {
        const title = t('group', { number: index + 1 });
        return (
          <div
            key={row.id}
            role="group"
            aria-label={title}
            className="flex flex-col gap-4 rounded-lg bg-card p-5"
            data-hours-group
          >
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium">{title}</p>
              <Button
                variant="ghost"
                size="sm"
                iconStart="trash"
                onPress={() =>
                  onChange(rows.filter((other) => other.id !== row.id))
                }
              >
                {t('removeGroup')}
              </Button>
            </div>
            <ToggleButtonGroup
              aria-label={t('days')}
              selectionMode="multiple"
              selectedKeys={row.days}
              onSelectionChange={(keys) => pick(row.id, [...keys].map(Number))}
              className="flex flex-wrap gap-2"
            >
              {WEEKDAYS.map((day) => (
                <ToggleButton
                  key={day}
                  id={day}
                  aria-label={tWeekdays(`${day}`)}
                  className={cx(
                    'grid h-11 min-w-12 cursor-pointer place-items-center rounded-sm bg-field px-3 text-label font-medium text-ink ring-1 ring-line-strong outline-none ring-inset',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                    'selected:bg-brand selected:text-on-brand selected:ring-brand',
                  )}
                >
                  {t(`shortDays.${day}`)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <div className="flex flex-wrap items-end gap-3">
              {time(`group-${row.id}-start`, t('from'), row.start, (start) =>
                update(row.id, { start }),
              )}
              {time(`group-${row.id}-end`, t('to'), row.end, (end) =>
                update(row.id, { end }),
              )}
            </div>
            <Checkbox
              isSelected={Boolean(row.break)}
              onChange={(on) =>
                update(row.id, {
                  break: on ? { start: '', end: '' } : undefined,
                })
              }
              className="group flex min-h-11 cursor-pointer items-center gap-3 self-start text-ink"
            >
              <span
                aria-hidden="true"
                className="grid size-[22px] place-items-center rounded-xs bg-field text-on-brand ring-[1.5px] ring-ink-subtle ring-inset group-selected:bg-brand group-selected:ring-brand group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-focus"
              >
                <Icon
                  name="check"
                  size="sm"
                  className="opacity-0 group-selected:opacity-100"
                />
              </span>
              {t('break')}
            </Checkbox>
            {row.break ? (
              <div className="flex flex-wrap items-end gap-3">
                {time(
                  `group-${row.id}-break-start`,
                  t('breakFrom'),
                  row.break.start,
                  (start) =>
                    update(row.id, {
                      break: { end: row.break?.end ?? '', start },
                    }),
                )}
                {time(
                  `group-${row.id}-break-end`,
                  t('breakTo'),
                  row.break.end,
                  (end) =>
                    update(row.id, {
                      break: { start: row.break?.start ?? '', end },
                    }),
                )}
              </div>
            ) : null}
          </div>
        );
      })}
      {rows.length < 7 ? (
        <Button
          variant="secondary"
          size="sm"
          iconStart="plus"
          className="self-start"
          onPress={() =>
            onChange([
              ...rows,
              {
                id: Math.max(-1, ...rows.map((row) => row.id)) + 1,
                days: [],
                start: '',
                end: '',
              },
            ])
          }
        >
          {t('addGroup')}
        </Button>
      ) : null}
      {closed.length > 0 ? (
        <p className="text-label text-ink-muted">
          {t('closedDays', {
            days: closed.map((day) => t(`shortDays.${day}`)).join(', '),
          })}
        </p>
      ) : null}
    </div>
  );
}
