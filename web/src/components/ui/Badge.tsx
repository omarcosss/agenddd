import type { ReactNode } from 'react';
import { cx } from './cx';

export type BadgeTone =
  'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-sunken text-ink-muted',
  brand: 'bg-brand-soft text-brand-ink',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

interface BadgeProps {
  tone?: BadgeTone;
  /** A leading dot, for statuses. The word always carries the meaning. */
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

/** A short status or category label: a 24px pill in `caption`. */
export function Badge({
  tone = 'neutral',
  dot,
  children,
  className,
}: BadgeProps) {
  return (
    <span
      className={cx(
        'inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-caption font-medium',
        TONES[tone],
        className,
      )}
    >
      {dot ? (
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      ) : null}
      {children}
    </span>
  );
}

/** Booking statuses always use the same tones. */
export const BOOKING_STATUS_TONES = {
  confirmed: 'success',
  quote_requested: 'warning',
  quote_sent: 'info',
  cancelled: 'danger',
  declined: 'neutral',
  expired: 'neutral',
} as const satisfies Record<string, BadgeTone>;

/** "Active" or "Inactive", as a badge. */
export function ActiveBadge({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Badge tone={active ? 'success' : 'neutral'} dot>
      {children}
    </Badge>
  );
}
