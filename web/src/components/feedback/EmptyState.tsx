import type { ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import { Icon, type IconName } from '@/components/ui/Icon';

interface EmptyStateProps {
  /** What is missing, in one sentence. */
  children: ReactNode;
  /** A link or button that fixes it. */
  action?: ReactNode;
  icon?: IconName;
  /** Less padding, and white, for use inside a card. */
  compact?: boolean;
  className?: string;
}

/** Shown in place of a list or table that has nothing in it. */
export function EmptyState({
  children,
  action,
  icon = 'calendar-days',
  compact,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cx(
        'flex flex-col items-center gap-3 rounded-lg text-center text-ink-muted',
        compact ? 'bg-page p-6' : 'bg-card px-6 py-10',
        className,
      )}
      data-empty-state
    >
      <span
        className={cx(
          'grid size-12 place-items-center rounded-full',
          compact ? 'bg-card' : 'bg-page',
        )}
      >
        <Icon name={icon} />
      </span>
      <p className="max-w-[44ch]">{children}</p>
      {action}
    </div>
  );
}
