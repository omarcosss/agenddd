'use client';

import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
} from 'react-aria-components';
import type { ReactNode } from 'react';
import { Icon, Spinner, type IconName } from './Icon';
import {
  buttonStyles,
  iconButtonStyles,
  type ButtonSize,
  type ButtonVariant,
} from './styles';

interface ButtonProps extends Omit<AriaButtonProps, 'className' | 'children'> {
  /** primary: the one action the screen is for. secondary: the alternative. ghost: low emphasis. danger: destructive. */
  variant?: ButtonVariant;
  /** sm 36px, md 44px (default), lg 52px. */
  size?: ButtonSize;
  fullWidth?: boolean;
  iconStart?: IconName;
  iconEnd?: IconName;
  className?: string;
  children: ReactNode;
}

/**
 * The design system's Button, on React Aria's: verb first, sentence case,
 * two or three words. `isPending` shows a spinner in place of the icon.
 */
export function Button({
  variant,
  size,
  fullWidth,
  iconStart,
  iconEnd,
  className,
  children,
  isPending,
  ...rest
}: ButtonProps) {
  return (
    <AriaButton
      {...rest}
      isPending={isPending}
      className={buttonStyles({ variant, size, fullWidth, className })}
    >
      {isPending ? <Spinner /> : iconStart ? <Icon name={iconStart} /> : null}
      {children}
      {iconEnd ? <Icon name={iconEnd} /> : null}
    </AriaButton>
  );
}

interface IconButtonProps extends Omit<
  AriaButtonProps,
  'className' | 'children'
> {
  icon: IconName;
  /** The accessible name, also shown as the tooltip. */
  label: string;
  variant?: 'ghost' | 'secondary' | 'danger';
  size?: 'sm' | 'md';
  className?: string;
}

/** A square, icon-only Button: calendar arrows, row actions, closing dialogs. */
export function IconButton({
  icon,
  label,
  variant,
  size,
  className,
  isPending,
  ...rest
}: IconButtonProps) {
  return (
    <AriaButton
      {...rest}
      isPending={isPending}
      aria-label={label}
      className={iconButtonStyles({ variant, size, className })}
    >
      {isPending ? <Spinner /> : <Icon name={icon} />}
    </AriaButton>
  );
}
