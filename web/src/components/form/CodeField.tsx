'use client';

import {
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import { Icon } from '@/components/ui/Icon';
import { cx } from '@/components/ui/cx';
import { useFormContext } from './ActionForm';

const LENGTH = 6;

interface CodeFieldProps {
  name: string;
  label: string;
}

/**
 * The one-time code as six boxes of the identification flow. Typing moves on,
 * Backspace moves back, and pasting (or an SMS autofill) fills them all. The
 * joined digits travel in a hidden input under `name`.
 */
export function CodeField({ name, label }: CodeFieldProps) {
  const { state } = useFormContext();
  const error = state.fieldErrors?.[name];
  const start = (state.values?.[name] ?? '').replaceAll(/\D/g, '');
  return <CodeBoxes key={start} {...{ name, label, error, start }} />;
}

function CodeBoxes({
  name,
  label,
  error,
  start,
}: CodeFieldProps & { error?: string; start: string }) {
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: LENGTH }, (_, i) => start[i] ?? ''),
  );
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  const focus = (index: number) =>
    boxes.current[Math.min(Math.max(index, 0), LENGTH - 1)]?.focus();

  /** Puts `text` into the boxes from `from`, then focuses the next empty one. */
  function fill(from: number, text: string) {
    const only = text.replaceAll(/\D/g, '');
    if (!only) return;
    const next = [...digits];
    let last = from;
    for (const [offset, digit] of only.split('').entries()) {
      if (from + offset >= LENGTH) break;
      next[from + offset] = digit;
      last = from + offset;
    }
    setDigits(next);
    focus(last + 1);
  }

  function onKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[index]) {
      event.preventDefault();
      focus(index - 1);
    } else if (event.key === 'ArrowLeft') {
      focus(index - 1);
    } else if (event.key === 'ArrowRight') {
      focus(index + 1);
    }
  }

  function onPaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    fill(index, event.clipboardData.getData('text'));
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-col gap-2"
      data-field={name}
    >
      <span className="text-body text-ink-muted" aria-hidden="true">
        {label}
      </span>
      <div className="flex gap-3 max-sm:gap-2">
        {digits.map((digit, index) => (
          <input
            // The position is the identity of a box.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            ref={(element) => {
              boxes.current[index] = element;
            }}
            value={digit}
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            aria-label={`${label} ${index + 1}/${LENGTH}`}
            aria-invalid={error ? true : undefined}
            className={cx(
              'h-14 min-w-0 flex-1 rounded-md bg-card text-center text-title font-medium text-ink tabular-nums outline-none',
              'transition-[box-shadow,background-color] duration-150 hover:bg-card-hover',
              'focus:bg-card focus:ring-2 focus:ring-brand',
              error && 'ring-2 ring-danger',
            )}
            onChange={(event) => {
              const value = event.target.value.replaceAll(/\D/g, '');
              if (value.length === 0) {
                setDigits(digits.map((d, i) => (i === index ? '' : d)));
              } else if (value.length === 2 && digit) {
                // Typed beside the digit already there: the new one replaces it.
                fill(index, value.replace(digit, ''));
              } else {
                fill(index, value);
              }
            }}
            onFocus={(event) => event.target.select()}
            onKeyDown={(event) => onKeyDown(index, event)}
            onPaste={(event) => onPaste(index, event)}
          />
        ))}
      </div>
      <input type="hidden" name={name} value={digits.join('')} />
      {error ? (
        <span
          role="alert"
          className="flex items-start gap-1 text-label text-danger"
        >
          <Icon name="alert" size="sm" className="mt-0.5" />
          <span>{error}</span>
        </span>
      ) : null}
    </div>
  );
}
