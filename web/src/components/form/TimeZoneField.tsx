'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Button as AriaButton,
  ComboBox,
  FieldError,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Text,
} from 'react-aria-components';
import { Accordion, AccordionItem } from '@/components/ui/Accordion';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { Icon } from '@/components/ui/Icon';
import { fieldFrameStyles, inputStyles } from '@/components/ui/styles';
import {
  timeZoneChoices,
  timeZoneLabel,
  timeZoneMatches,
  timeZoneOption,
} from '@/lib/time-zone-labels';
import { useFormContext } from './ActionForm';

const INHERIT = 'business-time-zone';

// The browser can provide its current zone after hydration. The server
// snapshot stays empty so onboarding never suggests the server's zone.
const subscribeToDeviceZone = () => () => undefined;
const readDeviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const noDeviceZone = () => undefined;

interface TimeZoneFieldProps {
  defaultValue?: string;
  businessZone?: string;
  suggestDevice?: boolean;
  hint?: string;
}

export function TimeZoneField(props: TimeZoneFieldProps) {
  const { state } = useFormContext();
  const initial = state.values?.timezone ?? props.defaultValue ?? '';
  return <TimeZonePicker key={initial} {...props} initial={initial} />;
}

function TimeZonePicker({
  initial,
  businessZone,
  suggestDevice,
  hint,
}: TimeZoneFieldProps & { initial: string }) {
  const t = useTranslations('timeZones');
  const locale = useLocale();
  const { state } = useFormContext();
  const [reference] = useState(() => new Date());
  const deviceZone = useSyncExternalStore(
    subscribeToDeviceZone,
    suggestDevice ? readDeviceZone : noDeviceZone,
    noDeviceZone,
  );
  const [selected, setSelected] = useState<string | null>(
    initial || (businessZone ? INHERIT : null),
  );
  const inherited = businessZone
    ? t('inherit', { zone: timeZoneLabel(businessZone, locale) })
    : '';
  const labelOf = (zone: string | null) =>
    zone === INHERIT
      ? inherited
      : (zone && timeZoneOption(zone, locale, reference)?.label) || '';
  const [typed, setTyped] = useState(() => labelOf(selected));

  const choices = useMemo(
    () =>
      timeZoneChoices(locale, reference, [
        initial,
        ...(deviceZone ? [deviceZone] : []),
      ]),
    [locale, reference, initial, deviceZone],
  );
  const search = typed === labelOf(selected) ? '' : typed.trim();
  // Browsers omit aliases from their supported-values list. An exact pasted
  // identifier can still be selected without changing its stored value.
  const alias =
    search && !choices.some((item) => item.id === search)
      ? timeZoneOption(search, locale, reference)
      : null;
  const shown = choices.filter((item) => timeZoneMatches(item.search, search));
  const savedAlias =
    selected && !choices.some((item) => item.id === selected)
      ? timeZoneOption(selected, locale, reference)
      : null;
  const extra =
    alias && !shown.some((item) => item.id === alias.id) ? alias : savedAlias;
  if (
    extra &&
    timeZoneMatches(extra.search, search) &&
    !shown.some((item) => item.id === extra.id)
  ) {
    shown.unshift(extra);
  }
  if (businessZone && timeZoneMatches(inherited, search)) {
    shown.unshift({ id: INHERIT, label: inherited, search: inherited });
  }

  function choose(key: string | null) {
    const next = key ?? (businessZone ? INHERIT : null);
    setSelected(next);
    setTyped(labelOf(next));
  }

  const device = deviceZone
    ? timeZoneOption(deviceZone, locale, reference)
    : null;
  const error = state.fieldErrors?.timezone;
  const picker = (
    <div className="flex min-w-0 flex-col gap-2" data-field="timezone">
      <input
        type="hidden"
        name="timezone"
        value={selected === INHERIT ? '' : (selected ?? '')}
      />
      <ComboBox
        className="flex min-w-0 flex-col gap-2"
        selectedKey={selected}
        onSelectionChange={(key) => choose(key === null ? null : String(key))}
        inputValue={typed}
        onInputChange={(value) => {
          setTyped(value);
          if (value === '') setSelected(null);
        }}
        onBlur={() => setTyped(labelOf(selected))}
        isRequired={!businessZone}
        isInvalid={Boolean(error)}
        allowsEmptyCollection
        menuTrigger="focus"
      >
        <Label className="text-label font-medium text-ink">{t('label')}</Label>
        <div
          className={cx(fieldFrameStyles, 'relative', error && 'ring-danger')}
        >
          <Input
            className={cx(inputStyles, 'pr-11')}
            placeholder={t('search')}
            autoComplete="off"
          />
          <AriaButton className="absolute right-2 grid size-8 cursor-pointer place-items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-brand">
            <Icon name="chevron-down" size="sm" />
          </AriaButton>
        </div>
        {hint ? (
          <Text slot="description" className="text-label text-ink-muted">
            {hint}
          </Text>
        ) : null}
        <FieldError className="text-label text-danger">
          {({ validationErrors }) => error ?? validationErrors.join(' ')}
        </FieldError>
        <Popover
          offset={6}
          className="w-(--trigger-width) rounded-md bg-page p-1 shadow-lg ring-1 ring-line outline-none"
        >
          <ListBox
            className="max-h-72 overflow-auto outline-none"
            renderEmptyState={() => (
              <p className="px-3 py-2 text-label text-ink-muted">
                {t('noMatches')}
              </p>
            )}
          >
            {shown.map((item) => (
              <ListBoxItem
                key={item.id}
                id={item.id}
                textValue={item.label}
                className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-sm px-3 py-2 text-ink outline-none hover:bg-card focused:bg-card"
              >
                {({ isSelected }) => (
                  <>
                    {item.label}
                    {isSelected ? (
                      <Icon name="check" size="sm" className="text-brand-ink" />
                    ) : null}
                  </>
                )}
              </ListBoxItem>
            ))}
          </ListBox>
        </Popover>
      </ComboBox>
      {device && !selected ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start whitespace-normal text-left"
          onPress={() => choose(device.id)}
        >
          {t('deviceSuggestion', { zone: device.label })}
        </Button>
      ) : null}
    </div>
  );

  return businessZone ? (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-label text-ink-muted">
        {!selected || selected === INHERIT
          ? inherited
          : timeZoneLabel(selected, locale)}
      </p>
      <Accordion
        defaultExpanded={initial || error ? ['resource-timezone'] : undefined}
      >
        <AccordionItem id="resource-timezone" title={t('advanced')}>
          {picker}
          {selected && selected !== INHERIT ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-2"
              onPress={() => choose(INHERIT)}
            >
              {t('restore')}
            </Button>
          ) : null}
        </AccordionItem>
      </Accordion>
    </div>
  ) : (
    picker
  );
}
