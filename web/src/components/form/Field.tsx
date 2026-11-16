'use client';

import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { useFormContext } from './ActionForm';

interface FieldShellProps {
  name: string;
  label: string;
  hint?: string;
  className?: string;
  children: (ids: {
    id: string;
    describedBy: string | undefined;
    error: string | undefined;
  }) => ReactNode;
}

/** Label, hint and error message around a control, wired up for assistive technology. */
function FieldShell({
  name,
  label,
  hint,
  className,
  children,
}: FieldShellProps) {
  const id = useId();
  const { state } = useFormContext();
  const error = state.fieldErrors?.[name];
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div
      className={className}
      data-field={name}
      data-invalid={error ? true : undefined}
    >
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy, error })}
      {hint ? <p id={hintId}>{hint}</p> : null}
      {error ? (
        <p id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

type InputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'name' | 'id' | 'className'
>;

interface FieldProps extends InputProps {
  name: string;
  label: string;
  hint?: string;
  className?: string;
}

/** A labelled `<input>`. Keeps what the user typed when the form comes back with errors. */
export function Field({
  name,
  label,
  hint,
  className,
  defaultValue,
  ...input
}: FieldProps) {
  const { state } = useFormContext();
  return (
    <FieldShell name={name} label={label} hint={hint} className={className}>
      {({ id, describedBy, error }) => (
        <input
          {...input}
          id={id}
          name={name}
          defaultValue={state.values?.[name] ?? defaultValue}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
      )}
    </FieldShell>
  );
}

interface TextAreaFieldProps {
  name: string;
  label: string;
  hint?: string;
  defaultValue?: string;
  rows?: number;
  maxLength?: number;
  required?: boolean;
  className?: string;
}

/** A labelled `<textarea>`, for text of more than one line. */
export function TextAreaField({
  name,
  label,
  hint,
  className,
  defaultValue,
  ...textarea
}: TextAreaFieldProps) {
  const { state } = useFormContext();
  return (
    <FieldShell name={name} label={label} hint={hint} className={className}>
      {({ id, describedBy, error }) => (
        <textarea
          {...textarea}
          id={id}
          name={name}
          defaultValue={state.values?.[name] ?? defaultValue}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
      )}
    </FieldShell>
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
  defaultValue?: string;
  required?: boolean;
  className?: string;
}

/** A labelled `<select>`. */
export function SelectField({
  name,
  label,
  options,
  hint,
  defaultValue,
  required,
  className,
}: SelectFieldProps) {
  const { state } = useFormContext();
  return (
    <FieldShell name={name} label={label} hint={hint} className={className}>
      {({ id, describedBy, error }) => (
        <select
          id={id}
          name={name}
          required={required}
          defaultValue={state.values?.[name] ?? defaultValue}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

interface CheckboxFieldProps {
  name: string;
  label: string;
  hint?: string;
  defaultChecked?: boolean;
  className?: string;
}

/** A single labelled checkbox. Submits `on` when checked and nothing otherwise. */
export function CheckboxField({
  name,
  label,
  hint,
  defaultChecked,
  className,
}: CheckboxFieldProps) {
  const id = useId();
  const { state } = useFormContext();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className={className} data-field={name}>
      <input
        id={id}
        type="checkbox"
        name={name}
        defaultChecked={state.values ? name in state.values : defaultChecked}
        aria-describedby={hintId}
      />
      <label htmlFor={id}>{label}</label>
      {hint ? <p id={hintId}>{hint}</p> : null}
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
  className?: string;
}

/** A `<fieldset>` of checkboxes or radio buttons that share one name. */
export function ChoiceGroup({
  type,
  name,
  legend,
  options,
  defaultValues = [],
  required,
  className,
}: ChoiceGroupProps) {
  const groupId = useId();
  const { state } = useFormContext();
  const error = state.fieldErrors?.[name];
  const errorId = error ? `${groupId}-error` : undefined;

  return (
    <fieldset
      className={className}
      data-field={name}
      data-invalid={error ? true : undefined}
      aria-describedby={errorId}
    >
      <legend>{legend}</legend>
      {options.map((option, index) => {
        const id = `${groupId}-${index}`;
        return (
          <div key={option.value} data-choice>
            <input
              id={id}
              type={type}
              name={name}
              value={option.value}
              required={type === 'radio' ? required : undefined}
              defaultChecked={defaultValues.includes(option.value)}
            />
            <label htmlFor={id}>{option.label}</label>
          </div>
        );
      })}
      {error ? (
        <p id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
