import { cx } from './cx';

/*
 * Class builders shared by server and client components. Kept in a module
 * of its own, without 'use client', so server components can call them.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-on-brand hover:bg-brand-hover pressed:bg-brand-pressed active:bg-brand-pressed',
  secondary: 'bg-card text-ink  hover:bg-card-hover',
  ghost: 'bg-transparent text-ink hover:bg-card-hover',
  danger: 'bg-danger-soft text-danger hover:bg-danger-soft-hover',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 rounded-sm text-label',
  md: 'h-11 px-5 rounded-md text-body',
  lg: 'h-13 px-6 rounded-md text-body',
};

/** The design system's Button: 44px, 15px radius, a `body-strong` label. */
export function buttonStyles({
  variant = 'primary',
  size = 'md',
  fullWidth,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}): string {
  return cx(
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap font-medium tracking-[-0.005em] no-underline',
    'transition-[background-color,color,transform] duration-150 ease-out',
    'pressed:scale-[0.98] active:scale-[0.98]',
    'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    'disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45',
    'pending:cursor-progress',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    fullWidth && 'w-full',
    className,
  );
}

/** A square, icon-only button: same geometry as Button. */
export function iconButtonStyles({
  variant = 'ghost',
  size = 'md',
  className,
}: {
  variant?: 'ghost' | 'secondary' | 'danger';
  size?: 'sm' | 'md';
  className?: string;
}): string {
  return cx(
    'inline-grid shrink-0 cursor-pointer place-items-center transition-colors duration-150',
    'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    'disabled:cursor-default disabled:text-ink-subtle',
    size === 'sm' ? 'size-9 rounded-sm' : 'size-11 rounded-md',
    variant === 'secondary' &&
      'bg-field text-ink ring-1 ring-inset ring-line-strong hover:bg-field-hover',
    variant === 'ghost' && 'text-ink hover:bg-card-hover',
    variant === 'danger' && 'text-danger hover:bg-danger-soft',
    className,
  );
}

/** A card: a fill, never a border or a shadow. */
export const cardStyles = 'rounded-lg border border-line p-6 max-sm:p-5';

/** A card that is a link: it darkens one shade under the pointer. */
export const interactiveCardStyles =
  'block rounded-lg bg-card text-ink no-underline transition-colors duration-150 hover:bg-card-hover';

/** The frame every text-like field shares: 44px, 15px radius, white. */
export const fieldFrameStyles = cx(
  'flex min-h-11 w-full items-center rounded-md bg-field ring-1 ring-line ',
  'focus-within:ring-1 focus-within:ring-brand ',
);

/** The input inside a field frame. */
export const inputStyles = cx(
  'h-11 w-full min-w-0 flex-1 rounded-[inherit] bg-transparent px-4 text-body text-ink outline-none',
  'placeholder:text-ink-muted [&[type=number]]:tabular-nums [&[type=time]]:tabular-nums',
  'invalid:text-ink',
);

/**
 * The identification flow's field: a gray, borderless frame with a leading
 * icon. Used only on the sign-in, sign-up and profile screens.
 */
export const authFrameStyles = cx(
  'flex h-14 w-full items-center gap-3 rounded-md bg-card px-4 text-ink-muted',
  'transition-[box-shadow,background-color] duration-150 hover:bg-card-hover',
  'focus-within:bg-card focus-within:text-ink focus-within:ring-2 focus-within:ring-brand',
);

/** The input inside an auth field frame. */
export const authInputStyles = cx(
  'h-full w-full min-w-0 flex-1 bg-transparent text-body-lg text-ink outline-none',
  'placeholder:text-ink-subtle',
);

/** A table inside a card: row dividers only, flush with the card's padding. */
export const tableStyles = cx(
  'w-full text-label',
  '[&_caption]:pb-3 [&_caption]:text-left [&_caption]:text-title [&_caption]:font-semibold',
  '[&_thead_th]:whitespace-nowrap [&_thead_th]:border-b [&_thead_th]:border-line [&_thead_th]:px-4 [&_thead_th]:py-3 [&_thead_th]:text-left [&_thead_th]:text-caption [&_thead_th]:font-medium [&_thead_th]:uppercase [&_thead_th]:text-ink-muted',
  '[&_tbody_th]:text-left [&_tbody_th]:font-medium',
  '[&_tbody>tr>*]:border-b [&_tbody>tr>*]:border-line [&_tbody>tr>*]:px-4 [&_tbody>tr>*]:py-3 [&_tbody>tr>*]:align-middle',
  '[&_tbody>tr:last-child>*]:border-b-0',
  '[&_tr>*:first-child]:pl-0 [&_tr>*:last-child]:pr-0',
);

/** A block of text the client or the staff wrote. */
export const noteStyles =
  'whitespace-pre-line rounded-md bg-page px-5 py-4 text-label';
