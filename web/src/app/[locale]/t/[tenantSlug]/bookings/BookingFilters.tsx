'use client';

import { ChevronDownIcon } from '@heroicons/react/24/outline';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import {
  Button as AriaButton,
  ComboBox,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  TextField,
} from 'react-aria-components';
import { Field, SelectField } from '@/components/form/Field';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { fieldFrameStyles, inputStyles } from '@/components/ui/styles';
import { useRouter } from '@/i18n/navigation';
import {
  DEFAULT_FILTERS,
  BOOKING_SEARCH_MAX_LENGTH,
  filterQuery,
  PERIODS,
  STATUSES,
  type BookingFilterValues,
  withBookingSearch,
} from '@/lib/booking/filters';
import { contactOf, labelOf, matches, type Client } from '@/lib/clients';
import { validDate } from '@/lib/time';

interface BookingFiltersProps {
  /** The list's path, without a query. */
  path: string;
  filters: BookingFilterValues;
  resources: { id: string; name: string }[];
  clients: Client[];
}

/** Each filter applies as it is chosen, into the URL. */
export function BookingFilters({
  path,
  filters,
  resources,
  clients,
}: BookingFiltersProps) {
  const t = useTranslations('bookings');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const query = filterQuery(filters);

  function apply(change: Partial<BookingFilterValues>) {
    const next = { ...filters, ...change };
    if (next.period !== 'custom') {
      next.from = '';
      next.to = '';
    }
    const search = filterQuery(next);
    startTransition(() =>
      router.replace(search ? `${path}?${search}` : path, { scroll: false }),
    );
  }

  return (
    <div
      role="search"
      aria-label={t('filters.label')}
      aria-busy={pending}
      className="flex flex-col items-start gap-3"
    >
      <form
        className="flex w-full max-w-144 items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const input = new FormData(event.currentTarget).get('q');
          apply(
            withBookingSearch(filters, typeof input === 'string' ? input : ''),
          );
        }}
      >
        <Field
          name="q"
          type="search"
          label={t('searchTitle')}
          placeholder={t('searchPlaceholder')}
          maxLength={BOOKING_SEARCH_MAX_LENGTH}
          autoComplete="off"
          defaultValue={filters.q}
          className="flex-1"
        />
        <Button
          type="submit"
          variant="secondary"
          iconStart="search"
          isPending={pending}
        >
          {t('search')}
        </Button>
      </form>
      <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        <SelectField
          name="period"
          label={t('filters.period')}
          defaultValue={filters.period}
          onChange={(period) =>
            apply({ period: period as BookingFilterValues['period'] })
          }
          options={PERIODS.map((value) => ({
            value,
            label: t(`filters.periods.${value}`),
          }))}
        />
        <SelectField
          name="status"
          label={t('filters.status')}
          defaultValue={filters.status}
          onChange={(status) =>
            apply({ status: status as BookingFilterValues['status'] })
          }
          options={[
            { value: 'all', label: t('filters.anyStatus') },
            ...STATUSES.map((value) => ({
              value,
              label: t(`statuses.${value}`),
            })),
          ]}
        />
        {resources.length > 1 || filters.resource ? (
          <SelectField
            name="resource"
            label={t('filters.resource')}
            defaultValue={filters.resource}
            onChange={(resource) => apply({ resource })}
            options={[
              { value: '', label: t('filters.anyResource') },
              ...resources.map(({ id, name }) => ({ value: id, label: name })),
            ]}
          />
        ) : null}
        <ClientFilter
          key={filters.client}
          clients={clients}
          selected={filters.client}
          onChange={(client) => apply({ client })}
        />
        {filters.period === 'custom' ? (
          <>
            <DateFilter
              key={`from:${filters.from}`}
              label={t('filters.from')}
              value={filters.from}
              onChange={(from) => apply({ from })}
            />
            <DateFilter
              key={`to:${filters.to}`}
              label={t('filters.to')}
              value={filters.to}
              onChange={(to) => apply({ to })}
            />
          </>
        ) : null}
      </div>
      {query ? (
        <Button
          variant="ghost"
          size="sm"
          iconStart="x"
          onPress={() => apply(DEFAULT_FILTERS)}
        >
          {t('filters.clear')}
        </Button>
      ) : null}
    </div>
  );
}

/** Applies once the date is whole: typing a year passes through `0002`. */
function DateFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <TextField
      type="date"
      defaultValue={value}
      onChange={(next) => {
        if (next === '' || (validDate(next) && next >= '2000')) onChange(next);
      }}
      className="flex min-w-0 flex-col gap-2"
    >
      <Label className="text-label font-medium text-ink">{label}</Label>
      <div className={fieldFrameStyles}>
        <Input className={inputStyles} />
      </div>
    </TextField>
  );
}

/** One client's bookings: a searchable list; empty means everyone's. */
function ClientFilter({
  clients,
  selected,
  onChange,
}: {
  clients: Client[];
  selected: string;
  onChange: (client: string) => void;
}) {
  const t = useTranslations('bookings');
  const client = clients.find((one) => one.userId === selected);
  const chosen = client ? labelOf(client) : '';
  const [typed, setTyped] = useState(chosen);
  // The text of the chosen client is not a search: opening shows everyone.
  const search = typed === chosen ? '' : typed;

  return (
    <ComboBox
      selectedKey={selected || null}
      onSelectionChange={(key) => {
        if (key !== null && key !== selected) onChange(String(key));
      }}
      inputValue={typed}
      onInputChange={(value) => {
        setTyped(value);
        if (value === '' && selected) onChange('');
      }}
      onBlur={() => setTyped(chosen)}
      allowsCustomValue
      allowsEmptyCollection
      menuTrigger="focus"
      className="flex min-w-0 flex-col gap-2"
    >
      <Label className="text-label font-medium text-ink">
        {t('filters.client')}
      </Label>
      <div className={cx(fieldFrameStyles, 'relative')}>
        <Input
          placeholder={t('filters.anyClient')}
          autoComplete="off"
          className={cx(inputStyles, 'pr-11')}
        />
        <AriaButton className="absolute right-2 grid size-8 cursor-pointer place-items-center rounded-sm outline-none">
          <ChevronDownIcon className="size-5 text-ink-muted" aria-hidden />
        </AriaButton>
      </div>
      <Popover
        offset={6}
        className="flex w-(--trigger-width) flex-col rounded-md bg-page p-1 shadow-lg ring-1 ring-line outline-none"
      >
        <ListBox
          className="max-h-72 min-h-0 overflow-auto outline-none"
          renderEmptyState={() => (
            <p className="px-3 py-2 text-label text-ink-muted">
              {t('filters.noClient')}
            </p>
          )}
        >
          {clients
            .filter((one) => matches(one, search))
            .map((one) => (
              <ListBoxItem
                key={one.userId}
                id={one.userId}
                textValue={labelOf(one)}
                className="flex cursor-pointer flex-col rounded-sm px-3 py-2 text-ink outline-none hover:bg-card focused:bg-card selected:font-medium"
              >
                <span className="truncate text-body">
                  {one.name || contactOf(one)}
                </span>
                <span className="truncate text-label text-ink-muted">
                  {contactOf(one)}
                </span>
              </ListBoxItem>
            ))}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}
