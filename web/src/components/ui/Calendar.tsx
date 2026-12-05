'use client';

import { parseDate, type CalendarDate } from '@internationalized/date';
import { useLocale } from 'next-intl';
import { useState, useTransition } from 'react';
import {
  Button as AriaButton,
  Calendar as AriaCalendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  Heading,
  I18nProvider,
} from 'react-aria-components';
import { useRouter } from '@/i18n/navigation';
import { cx } from './cx';
import { Icon } from './Icon';
import { iconButtonStyles } from './styles';

interface CalendarProps {
  /** Selected day, `YYYY-MM-DD`. */
  selected?: string;
  /** Today on the calendar of the business, `YYYY-MM-DD`. Days before it are disabled. */
  today: string;
  /** Lets past days be picked: for the staff, who look back as well as ahead. */
  allowPast?: boolean;
  /** Last day that can be picked, `YYYY-MM-DD`. */
  max?: string;
  /** The page the chosen day leads to, as `?date=` with `query`. */
  path: string;
  /** The rest of the page's query, kept when a day is picked. */
  query?: Record<string, string>;
  /** Days, `YYYY-MM-DD`, that cannot be picked: no free time on them. */
  closed?: string[];
  /** Appended to the URL, to keep the calendar in view. */
  hash?: string;
  /** Without its own frame, to sit inside a panel. */
  bare?: boolean;
  /** Accessible name of the calendar. */
  label: string;
  className?: string;
}

/**
 * The month grid where a day is picked, on React Aria's Calendar: Monday
 * first, names from `Intl` in the page's language. Picking a day puts it in
 * the URL, so the server renders that day's times and the page can be
 * linked and reloaded.
 */
export function Calendar({
  selected,
  today,
  allowPast,
  max,
  path,
  query = {},
  hash,
  closed = [],
  bare,
  label,
  className,
}: CalendarProps) {
  const closedSet = new Set(closed);
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const todayDate = parseDate(today);
  // The month in view follows the selected day when that changes from
  // outside, such as by the week arrows of the staff calendar.
  const [focused, setFocused] = useState(() =>
    selected ? parseDate(selected) : todayDate,
  );
  const [followed, setFollowed] = useState(selected);
  if (selected !== followed) {
    setFollowed(selected);
    if (selected) {
      setFocused(parseDate(selected));
    }
  }

  function choose(date: CalendarDate) {
    const search = new URLSearchParams({ ...query, date: date.toString() });
    startTransition(() => {
      router.push(`${path}?${search}${hash ? `#${hash}` : ''}`, {
        scroll: false,
      });
    });
  }

  return (
    <I18nProvider locale={locale}>
      <AriaCalendar
        aria-label={label}
        value={selected ? parseDate(selected) : null}
        onChange={choose}
        focusedValue={focused}
        onFocusChange={setFocused}
        minValue={allowPast ? undefined : todayDate}
        isDateUnavailable={(date) => closedSet.has(date.toString())}
        maxValue={max ? parseDate(max) : undefined}
        firstDayOfWeek="sun"
        data-pending={pending || undefined}
        className={cx(
          'w-full transition-opacity data-[pending]:opacity-70',
          !bare && 'max-w-[380px] rounded-lg border border-line p-6 max-sm:p-4',
          className,
        )}
      >
        <header className="mb-4 flex items-center justify-between gap-3">
          <Heading className="font-serif text-display-sm first-letter:uppercase" />
          <div className="flex gap-1">
            <AriaButton
              slot="previous"
              className={iconButtonStyles({ size: 'sm' })}
            >
              <Icon name="chevron-left" />
            </AriaButton>
            <AriaButton
              slot="next"
              className={iconButtonStyles({ size: 'sm' })}
            >
              <Icon name="chevron-right" />
            </AriaButton>
          </div>
        </header>
        <CalendarGrid
          className="w-full table-fixed border-collapse"
          weekdayStyle="short"
        >
          <CalendarGridHeader>
            {(day) => (
              <CalendarHeaderCell className="pb-2 text-caption font-medium uppercase text-ink-muted">
                {day.replace('.', '')}
              </CalendarHeaderCell>
            )}
          </CalendarGridHeader>
          <CalendarGridBody className="[&_td]:p-0.5">
            {(date) => (
              <CalendarCell
                date={date}
                className={({ isSelected, isDisabled, isOutsideMonth }) =>
                  cx(
                    'mx-auto grid aspect-square w-full max-w-11 cursor-pointer place-items-center rounded-full text-label font-medium tabular-nums outline-none transition-colors duration-150',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                    isOutsideMonth && 'invisible',
                    isSelected
                      ? 'bg-brand text-on-brand'
                      : date.compare(todayDate) === 0
                        ? 'bg-brand-soft text-brand-ink hover:bg-brand-soft-hover'
                        : 'text-ink hover:bg-card-hover',
                    isDisabled &&
                      'cursor-default text-ink-subtle hover:bg-transparent',
                    isDisabled &&
                      date.compare(todayDate) > 0 &&
                      'line-through decoration-line-strong',
                  )
                }
              />
            )}
          </CalendarGridBody>
        </CalendarGrid>
      </AriaCalendar>
    </I18nProvider>
  );
}
