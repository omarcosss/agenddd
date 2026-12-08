'use client';

import {
  CheckIcon,
  ChevronDownIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import {
  Button as AriaButton,
  Checkbox,
  CheckboxGroup,
  FieldError,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Radio,
  RadioGroup,
  Select,
  SelectValue,
  Text,
  TextArea,
  TextField,
  Tooltip,
  TooltipTrigger,
} from 'react-aria-components';
import { Accordion, AccordionItem } from '@/components/ui/Accordion';
import { cx } from '@/components/ui/cx';
import { Icon, type IconName } from '@/components/ui/Icon';
import {
  authFrameStyles,
  authInputStyles,
  fieldFrameStyles,
  inputStyles,
} from '@/components/ui/styles';
import { formatMoney, parseMoney } from '@/lib/money';
import { useFormContext } from './ActionForm';

/*
 * Form fields on React Aria Components. Each field takes its server error
 * from the form's `validationErrors` (or the form state, for the select),
 * shows it in place of its hint, and keeps what was typed when the action
 * comes back with errors: the field remounts with the submitted value.
 */

const labelStyles = 'text-label font-medium text-ink';
const hintStyles = 'text-label text-ink-muted';

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-start gap-1 text-label text-danger">
      <ExclamationCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </span>
  );
}

/** The error of a React Aria field: native validation or the server's. */
function AriaFieldError() {
  return (
    <FieldError className="block">
      {({ validationErrors }) => (
        <ErrorText>{validationErrors.join(' ')}</ErrorText>
      )}
    </FieldError>
  );
}

/**
 * A longer explanation kept out of the layout: an info button beside the
 * label that opens a tooltip on hover, keyboard focus or press (so it also
 * works by touch). Closes on Escape, blur or leaving.
 */
function LabelTip({ tip }: { tip: string }) {
  const t = useTranslations('common');
  const [open, setOpen] = useState(false);
  return (
    <TooltipTrigger
      isOpen={open}
      onOpenChange={setOpen}
      delay={200}
      closeDelay={100}
    >
      <AriaButton
        aria-label={t('moreInfo')}
        onPress={() => setOpen(true)}
        className="-m-1 grid size-6 cursor-pointer place-items-center rounded-full p-1 text-ink-subtle outline-none transition-colors duration-150 hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Icon name="info" size="sm" />
      </AriaButton>
      <Tooltip
        offset={8}
        className="max-w-[300px] rounded-md bg-ink px-3 py-2 text-label text-page shadow-lg entering:animate-[ag-fade_120ms_ease-out]"
      >
        {tip}
      </Tooltip>
    </TooltipTrigger>
  );
}

/** The label with its optional tip beside it. */
function LabelRow({ tip, children }: { tip?: string; children: ReactNode }) {
  if (!tip) return children;
  return (
    <div className="flex items-center gap-1.5">
      {children}
      <LabelTip tip={tip} />
    </div>
  );
}

/** The value a field starts with: what was submitted, else its default. */
function useInitial(
  name: string,
  defaultValue: string | number | undefined,
): string {
  const { state } = useFormContext();
  return (
    state.values?.[name] ?? (defaultValue == null ? '' : String(defaultValue))
  );
}

type InputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  | 'name'
  | 'id'
  | 'className'
  | 'defaultValue'
  | 'required'
  | 'value'
  | 'onChange'
>;

interface FieldProps extends InputProps {
  name: string;
  label: string;
  hint?: string;
  /** A longer explanation, in a tooltip beside the label. */
  tip?: string;
  /** Keeps the label for assistive technology only, where the layout names the field. */
  hideLabel?: boolean;
  defaultValue?: string | number;
  required?: boolean;
  className?: string;
  /** `auth`: the identification flow's gray field with a leading `icon`. Nowhere else. */
  variant?: 'default' | 'auth';
  icon?: IconName;
  /** Makes the field controlled, with `onValueChange`. */
  value?: string;
  onValueChange?: (value: string) => void;
  /** Keeps the input out of the submission, for a field that submits another value. */
  unnamedInput?: boolean;
}

/** A labelled text-like field: text, email, phone, number, date or time. */
export function Field({
  name,
  label,
  hint,
  tip,
  hideLabel,
  defaultValue,
  required,
  className,
  variant = 'default',
  icon,
  value,
  onValueChange,
  unnamedInput,
  ...input
}: FieldProps) {
  const auth = variant === 'auth';
  const initial = useInitial(name, defaultValue);
  return (
    <TextField
      // A controlled field must not remount, or it loses the focus.
      key={value === undefined ? initial : 'controlled'}
      name={name}
      value={value}
      onChange={onValueChange}
      defaultValue={value === undefined ? initial : undefined}
      isRequired={required}
      className={cx('flex min-w-0 flex-col gap-2', className)}
      data-field={name}
    >
      {({ isInvalid }) => (
        <>
          <LabelRow tip={tip}>
            <Label
              className={
                hideLabel
                  ? 'sr-only'
                  : auth
                    ? 'text-body text-ink-muted'
                    : labelStyles
              }
            >
              {label}
            </Label>
          </LabelRow>
          <div
            className={cx(
              auth ? authFrameStyles : fieldFrameStyles,
              isInvalid &&
                (auth
                  ? 'ring-2 ring-danger focus-within:ring-danger'
                  : 'ring-danger hover:ring-danger focus-within:ring-danger'),
            )}
          >
            {auth && icon ? <Icon name={icon} className="size-6" /> : null}
            <Input
              {...input}
              // The field keeps its name for its errors; an empty one is not submitted.
              name={unnamedInput ? '' : undefined}
              className={auth ? authInputStyles : inputStyles}
            />
          </div>
          {hint && !isInvalid ? (
            <Text slot="description" className={hintStyles}>
              {hint}
            </Text>
          ) : null}
          <AriaFieldError />
        </>
      )}
    </TextField>
  );
}

interface MoneyFieldProps extends Omit<
  FieldProps,
  'type' | 'value' | 'onValueChange' | 'defaultValue' | 'unnamedInput'
> {
  /** The plain decimal, `12.50`. */
  defaultValue?: string;
  /** The largest amount, in whole currency units. */
  max?: number;
}

/**
 * A price field with a mask: digits fill in from the right, formatted for the
 * page's language (`1.250,50`). It submits the plain decimal (`1250.50`), or
 * nothing when left empty.
 */
export function MoneyField({ defaultValue, max, ...props }: MoneyFieldProps) {
  const { state } = useFormContext();
  const initial = state.values?.[props.name] ?? defaultValue ?? '';
  // A failed submission comes back with what was typed.
  return (
    <MoneyFieldInner
      key={initial}
      initial={initial}
      maxCents={max === undefined ? undefined : Math.round(max * 100)}
      {...props}
    />
  );
}

function MoneyFieldInner({
  initial,
  maxCents,
  ...props
}: Omit<MoneyFieldProps, 'defaultValue' | 'max'> & {
  initial: string;
  maxCents?: number;
}) {
  const locale = useLocale();
  const [raw, setRaw] = useState(initial);
  const shown = formatMoney(raw, locale);
  return (
    <>
      <Field
        {...props}
        value={shown}
        onValueChange={(typed) => {
          const next = parseMoney(typed, shown, maxCents);
          if (next !== undefined) setRaw(next);
        }}
        inputMode="numeric"
        placeholder={formatMoney('0', locale)}
        autoComplete="off"
        unnamedInput
      />
      <input type="hidden" name={props.name} value={raw} />
    </>
  );
}

interface TextAreaFieldProps {
  name: string;
  label: string;
  hint?: string;
  tip?: string;
  defaultValue?: string;
  rows?: number;
  maxLength?: number;
  required?: boolean;
  className?: string;
}

/** A labelled multi-line text field. It spans the whole row of a grid form. */
export function TextAreaField({
  name,
  label,
  hint,
  tip,
  defaultValue,
  rows,
  maxLength,
  required,
  className,
}: TextAreaFieldProps) {
  const initial = useInitial(name, defaultValue);
  return (
    <TextField
      key={initial}
      name={name}
      defaultValue={initial}
      isRequired={required}
      maxLength={maxLength}
      className={cx('flex min-w-0 flex-col gap-2', className)}
      data-field={name}
      data-span
    >
      {({ isInvalid }) => (
        <>
          <LabelRow tip={tip}>
            <Label className={labelStyles}>{label}</Label>
          </LabelRow>
          <div
            className={cx(
              fieldFrameStyles,
              isInvalid &&
                'ring-danger hover:ring-danger focus-within:ring-danger',
            )}
          >
            <TextArea
              rows={rows}
              className={cx(inputStyles, 'h-auto min-h-24 resize-y py-3')}
            />
          </div>
          {hint && !isInvalid ? (
            <Text slot="description" className={hintStyles}>
              {hint}
            </Text>
          ) : null}
          <AriaFieldError />
        </>
      )}
    </TextField>
  );
}

export interface Option {
  value: string;
  label: string;
}

interface SelectFieldProps {
  name: string;
  label: string;
  options: Option[];
  hint?: string;
  tip?: string;
  defaultValue?: string;
  required?: boolean;
  className?: string;
  /** For a select that acts at once, such as a filter. */
  onChange?: (value: string) => void;
  /** Makes the select controlled, with `onChange`. */
  value?: string;
}

/**
 * A labelled select on React Aria's Select: the field's frame with a
 * trailing chevron, opening a list box. The value is submitted through a
 * hidden input, so an empty value (`''`, "none") submits as before.
 */
export function SelectField(props: SelectFieldProps) {
  const initial = useInitial(props.name, props.defaultValue);
  return (
    <SelectFieldInner
      key={props.value === undefined ? initial : 'controlled'}
      {...props}
      initial={initial}
    />
  );
}

function SelectFieldInner({
  name,
  label,
  options,
  hint,
  tip,
  required,
  className,
  onChange,
  value: controlled,
  initial,
}: SelectFieldProps & { initial: string }) {
  const { state } = useFormContext();
  const error = state.fieldErrors?.[name];
  const start = options.some((option) => option.value === initial)
    ? initial
    : (options[0]?.value ?? '');
  const [own, setValue] = useState(start);
  const value = controlled ?? own;
  const keyOf = (option: string) => `option:${option}`;

  return (
    <Select
      selectedKey={keyOf(value)}
      onSelectionChange={(key) => {
        if (key === null) return;
        const next = String(key).slice('option:'.length);
        setValue(next);
        onChange?.(next);
      }}
      isRequired={required}
      isInvalid={Boolean(error)}
      className={cx('flex min-w-0 flex-col gap-2', className)}
      data-field={name}
    >
      <input type="hidden" name={name} value={value} />
      <LabelRow tip={tip}>
        <Label className={labelStyles}>{label}</Label>
      </LabelRow>
      <AriaButton
        className={cx(
          fieldFrameStyles,
          'relative cursor-pointer px-4 pr-11 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand',
          error && 'ring-danger',
        )}
      >
        <SelectValue className="min-w-0 flex-1 truncate text-body text-ink" />
        <ChevronDownIcon
          className="absolute right-4 size-5 text-ink-muted"
          aria-hidden
        />
      </AriaButton>
      {hint && !error ? (
        <Text slot="description" className={hintStyles}>
          {hint}
        </Text>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Popover
        offset={6}
        className="min-w-(--trigger-width) overflow-auto rounded-md bg-page p-1 shadow-lg ring-1 ring-line outline-none entering:animate-[ag-fade_120ms_ease-out]"
      >
        <ListBox className="max-h-80 outline-none">
          {options.map((option) => (
            <ListBoxItem
              key={option.value}
              id={keyOf(option.value)}
              textValue={option.label}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2.5 text-body text-ink outline-none hover:bg-card focused:bg-card selected:font-medium"
            >
              {({ isSelected }) => (
                <>
                  <span>{option.label}</span>
                  {isSelected ? (
                    <CheckIcon className="size-4 text-brand-ink" aria-hidden />
                  ) : null}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}

/** The 22px box of a checkbox, or the circle of a radio. */
function Mark({
  shape,
  selected,
  focusVisible,
}: {
  shape: 'box' | 'circle';
  selected: boolean;
  focusVisible?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid size-[22px] shrink-0 place-items-center text-on-brand transition-colors duration-150',
        shape === 'box' ? 'rounded-xs' : 'rounded-full',
        selected
          ? 'bg-brand'
          : 'bg-field ring-[1.5px] ring-inset ring-ink-subtle',
        focusVisible && 'outline-2 outline-offset-2 outline-focus',
      )}
    >
      {selected ? (
        shape === 'box' ? (
          <CheckIcon className="size-4" strokeWidth={2.5} />
        ) : (
          <span className="size-2 rounded-full bg-on-brand" />
        )
      ) : null}
    </span>
  );
}

interface CheckboxFieldProps {
  name: string;
  label: string;
  hint?: string;
  tip?: string;
  defaultChecked?: boolean;
  className?: string;
}

/** A single labelled checkbox. Submits `on` when checked and nothing otherwise. */
export function CheckboxField({
  name,
  label,
  hint,
  tip,
  defaultChecked,
  className,
}: CheckboxFieldProps) {
  const { state } = useFormContext();
  const checked = state.values ? name in state.values : Boolean(defaultChecked);
  return (
    <div className={cx('flex flex-col', className)} data-field={name} data-span>
      <div className="flex items-center gap-1.5">
        <Checkbox
          key={String(checked)}
          name={name}
          value="on"
          defaultSelected={checked}
          className="flex min-h-11 cursor-pointer items-center gap-3 text-ink"
        >
          {({ isSelected, isFocusVisible }) => (
            <>
              <Mark
                shape="box"
                selected={isSelected}
                focusVisible={isFocusVisible}
              />
              {label}
            </>
          )}
        </Checkbox>
        {tip ? <LabelTip tip={tip} /> : null}
      </div>
      {hint ? (
        <p className={cx(hintStyles, '-mt-1.5 ml-[34px]')}>{hint}</p>
      ) : null}
    </div>
  );
}

interface ChoiceGroupProps {
  /** `checkbox` submits every checked value under `name`; `radio` submits one. */
  type: 'checkbox' | 'radio';
  name: string;
  legend: string;
  options: Option[];
  defaultValues?: string[];
  required?: boolean;
  /** `list`: rows of marks. `cards`: white options, for a choice that shapes the rest of the form. */
  appearance?: 'list' | 'cards';
  className?: string;
}

/** A group of radios (React Aria's RadioGroup) or checkboxes (CheckboxGroup) that share one name. */
export function ChoiceGroup({
  type,
  name,
  legend,
  options,
  defaultValues = [],
  required,
  appearance = 'list',
  className,
}: ChoiceGroupProps) {
  const { state } = useFormContext();
  // What was submitted, else the defaults. A group with nothing checked is
  // not submitted at all, so it comes back empty.
  const initial = state.values
    ? (state.selections?.[name] ?? [])
    : defaultValues;
  const key = JSON.stringify(initial);
  const groupStyles = cx('flex flex-col gap-2', className);
  const itemsStyles =
    appearance === 'cards'
      ? 'grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3'
      : 'flex flex-col';
  const itemStyles = (selected: boolean) =>
    appearance === 'cards'
      ? cx(
          'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-4 py-3 text-ink transition-colors duration-150',
          selected
            ? 'bg-brand-soft ring-1 ring-inset ring-brand'
            : 'bg-field ring-1 ring-inset ring-line-strong hover:bg-field-hover',
        )
      : 'flex min-h-11 cursor-pointer items-center gap-3 text-ink';

  if (type === 'radio') {
    return (
      <RadioGroup
        key={key}
        name={name}
        defaultValue={initial[0]}
        isRequired={required}
        className={groupStyles}
        data-field={name}
        data-span
      >
        <Label className={labelStyles}>{legend}</Label>
        <div className={itemsStyles}>
          {options.map((option) => (
            <Radio
              key={option.value}
              value={option.value}
              className={({ isSelected }) => itemStyles(isSelected)}
            >
              {({ isSelected, isFocusVisible }) => (
                <>
                  <Mark
                    shape="circle"
                    selected={isSelected}
                    focusVisible={isFocusVisible}
                  />
                  {option.label}
                </>
              )}
            </Radio>
          ))}
        </div>
        <AriaFieldError />
      </RadioGroup>
    );
  }
  return (
    <CheckboxGroup
      key={key}
      name={name}
      defaultValue={initial}
      className={groupStyles}
      data-field={name}
      data-span
    >
      <Label className={labelStyles}>{legend}</Label>
      <div className={itemsStyles}>
        {options.map((option) => (
          <Checkbox
            key={option.value}
            value={option.value}
            className={({ isSelected }) => itemStyles(isSelected)}
          >
            {({ isSelected, isFocusVisible }) => (
              <>
                <Mark
                  shape="box"
                  selected={isSelected}
                  focusVisible={isFocusVisible}
                />
                {option.label}
              </>
            )}
          </Checkbox>
        ))}
      </div>
      <AriaFieldError />
    </CheckboxGroup>
  );
}

export interface SlotSection {
  /** "Times with Ana", or the day of an order. */
  title: string;
  /** Morning, afternoon, evening: shown once a section has many slots. */
  parts: { label?: string; options: Option[] }[];
}

/**
 * The grid of start times of the booking flow: one React Aria RadioGroup
 * for every resource or day, so only one time can be chosen in all.
 * Selected: `brand` fill. Submits the chosen value as `name`.
 */
export function TimeSlots({
  name,
  label,
  sections,
  collapsible,
}: {
  name: string;
  label: string;
  sections: SlotSection[];
  /** One section open at a time, the first to start; each shows its choice or its count. */
  collapsible?: boolean;
}) {
  const t = useTranslations('bookings');
  const [chosen, setChosen] = useState<string | null>(null);
  // Another day brings other times: a choice that is gone no longer counts.
  const offered = sections.some((section) =>
    section.parts.some((part) =>
      part.options.some((option) => option.value === chosen),
    ),
  );
  const value = offered ? chosen : null;
  const slotClasses = ({
    isSelected,
    isFocusVisible,
  }: {
    isSelected: boolean;
    isFocusVisible: boolean;
  }) =>
    cx(
      'grid h-11 cursor-pointer place-items-center rounded-sm text-label font-medium tabular-nums transition-colors duration-150',
      isSelected
        ? 'bg-brand text-on-brand'
        : 'bg-field text-ink ring-1 ring-inset ring-transparent hover:bg-brand-soft hover:text-brand-ink hover:ring-brand',
      isFocusVisible && 'outline-2 outline-offset-2 outline-focus',
    );
  const parts = (section: SlotSection) =>
    section.parts.map((part) => (
      <div key={part.label ?? 'all'} className="flex flex-col gap-2">
        {part.label ? (
          <p aria-hidden="true" className="text-sm text-ink-muted">
            {part.label}
          </p>
        ) : null}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
          {part.options.map((option) => (
            <Radio
              key={option.value}
              value={option.value}
              className={slotClasses}
            >
              {option.label}
            </Radio>
          ))}
        </div>
      </div>
    ));

  return (
    <RadioGroup
      name={name}
      isRequired
      aria-label={label}
      value={value}
      onChange={setChosen}
      className="flex flex-col gap-6"
      data-field={name}
    >
      {collapsible ? (
        // New sections start over, with the first one open.
        <Accordion
          key={sections.map((section) => section.title).join('|')}
          defaultExpanded={sections[0] ? [sections[0].title] : []}
        >
          {sections.map((section) => {
            const options = section.parts.flatMap((part) => part.options);
            const picked = options.find((option) => option.value === value);
            return (
              <AccordionItem
                key={section.title}
                id={section.title}
                title={section.title}
                summary={
                  picked?.label ?? t('timesCount', { count: options.length })
                }
                highlight={Boolean(picked)}
              >
                <div className="flex flex-col gap-3">{parts(section)}</div>
              </AccordionItem>
            );
          })}
        </Accordion>
      ) : (
        sections.map((section) => (
          <div
            key={section.title}
            role="group"
            aria-label={section.title}
            className="flex flex-col gap-3"
          >
            <p className={labelStyles}>{section.title}</p>
            {parts(section)}
          </div>
        ))
      )}
      <AriaFieldError />
    </RadioGroup>
  );
}
