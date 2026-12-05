'use client';

import {
  CheckIcon,
  ChevronDownIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';
import { getCountryCallingCode } from 'libphonenumber-js';
import { useTranslations } from 'next-intl';
import { useLayoutEffect, useRef, useState } from 'react';
import {
  Button as AriaButton,
  FieldError,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  Text,
  TextField,
} from 'react-aria-components';
import { cx } from '@/components/ui/cx';
import { authFrameStyles, authInputStyles } from '@/components/ui/styles';
import {
  countryOf,
  DEFAULT_COUNTRY,
  formatPhone,
  toCountry,
  toE164,
  type CountryCode,
  type CountryOption,
} from '@/lib/phone';
import { useFormContext } from './ActionForm';

/** The flag emoji of a country: its two letters as regional indicators. */
const flag = (country: CountryCode) =>
  String.fromCodePoint(
    ...country.split('').map((letter) => 0x1f1a5 + letter.charCodeAt(0)),
  );

const countDigits = (text: string) => text.replaceAll(/\D/g, '').length;

interface PhoneFieldProps {
  /** From `countryOptions`, on the server. */
  countries: CountryOption[];
  label: string;
  hint?: string;
  /** Shown while the default country is selected. */
  placeholder?: string;
}

/**
 * The identification flow's phone field: a country code selector, Brazil to
 * start, beside the number, formatted while it is typed. Submits `phone` as
 * shown and `country`; `toE164` puts them together.
 */
export function PhoneField(props: PhoneFieldProps) {
  const { state } = useFormContext();
  const country = toCountry(state.values?.country);
  const phone = state.values?.phone ?? '';
  // A failed submission comes back with what was typed.
  return (
    <PhoneFieldInner
      key={`${country}${phone}`}
      {...props}
      initialCountry={country}
      initialPhone={phone}
    />
  );
}

function PhoneFieldInner({
  countries,
  label,
  hint,
  placeholder,
  initialCountry,
  initialPhone,
}: PhoneFieldProps & {
  initialCountry: CountryCode;
  initialPhone: string;
}) {
  const t = useTranslations('auth');
  const [country, setCountry] = useState(initialCountry);
  const [phone, setPhone] = useState(initialPhone);
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  // Formatting rewrites the text: put the caret back after the same digit.
  useLayoutEffect(() => {
    if (caret.current === null) {
      return;
    }
    let position = 0;
    for (let left = caret.current; left > 0 && position < phone.length;) {
      if (/\d/.test(phone.charAt(position))) {
        left -= 1;
      }
      position += 1;
    }
    input.current?.setSelectionRange(position, position);
    caret.current = null;
  });

  function type(value: string) {
    const position = input.current?.selectionStart ?? value.length;
    // At the end the browser already leaves the caret where it belongs.
    caret.current =
      position < value.length ? countDigits(value.slice(0, position)) : null;
    const detected = countryOf(value);
    if (detected) {
      setCountry(detected);
    }
    setPhone(formatPhone(value, detected ?? country));
  }

  function choose(next: CountryCode) {
    setCountry(next);
    // A typed country code would contradict the choice: keep only the rest.
    const national = /^\s*\+/.test(phone)
      ? toE164(phone, country).slice(getCountryCallingCode(country).length + 1)
      : phone;
    setPhone(formatPhone(national, next));
  }

  return (
    <TextField
      name="phone"
      type="tel"
      value={phone}
      onChange={type}
      isRequired
      className="flex min-w-0 flex-col gap-2"
      data-field="phone"
    >
      {({ isInvalid }) => {
        const frame = cx(
          authFrameStyles,
          isInvalid && 'ring-2 ring-danger focus-within:ring-danger',
        );
        return (
          <>
            <Label className="text-body text-ink-muted">{label}</Label>
            <div className="flex gap-2">
              <Select
                aria-label={t('countryCode')}
                selectedKey={country}
                onSelectionChange={(key) => choose(toCountry(String(key)))}
              >
                <input type="hidden" name="country" value={country} />
                <AriaButton
                  className={cx(
                    authFrameStyles,
                    'w-auto shrink-0 cursor-pointer gap-2 text-body-lg text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand',
                  )}
                >
                  <span aria-hidden="true">{flag(country)}</span>
                  <span className="tabular-nums">
                    +{getCountryCallingCode(country)}
                  </span>
                  <ChevronDownIcon
                    className="size-4 text-ink-muted"
                    aria-hidden
                  />
                </AriaButton>
                <Popover
                  offset={6}
                  className="w-80 max-w-[calc(100vw-2rem)] overflow-auto rounded-md bg-page p-1 shadow-lg ring-1 ring-line outline-none entering:animate-[ag-fade_120ms_ease-out]"
                >
                  <ListBox
                    items={countries}
                    className="max-h-80 overflow-auto outline-none"
                  >
                    {({ code, name, dial }) => (
                      <ListBoxItem
                        id={code}
                        textValue={name}
                        className="flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2.5 text-body text-ink outline-none hover:bg-card focused:bg-card selected:font-medium"
                      >
                        {({ isSelected }) => (
                          <>
                            <span aria-hidden="true">{flag(code)}</span>
                            <span className="min-w-0 flex-1 truncate">
                              {name}
                            </span>
                            <span className="text-ink-muted tabular-nums">
                              {dial}
                            </span>
                            {isSelected ? (
                              <CheckIcon
                                className="size-4 text-brand-ink"
                                aria-hidden
                              />
                            ) : null}
                          </>
                        )}
                      </ListBoxItem>
                    )}
                  </ListBox>
                </Popover>
              </Select>
              <div className={cx(frame, 'min-w-0 flex-1')}>
                <Input
                  ref={input}
                  className={authInputStyles}
                  placeholder={
                    country === DEFAULT_COUNTRY ? placeholder : undefined
                  }
                  autoComplete="tel-national"
                  inputMode="tel"
                  maxLength={32}
                />
              </div>
            </div>
            {hint && !isInvalid ? (
              <Text slot="description" className="text-label text-ink-muted">
                {hint}
              </Text>
            ) : null}
            <FieldError className="flex items-start gap-1 text-label text-danger">
              {({ validationErrors }) => (
                <>
                  <ExclamationCircleIcon
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden
                  />
                  <span>{validationErrors.join(' ')}</span>
                </>
              )}
            </FieldError>
          </>
        );
      }}
    </TextField>
  );
}
