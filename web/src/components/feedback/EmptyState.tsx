import type { ReactNode } from 'react';

interface EmptyStateProps {
  /** What is missing, in one sentence. */
  children: ReactNode;
  /** A link or button that fixes it. */
  action?: ReactNode;
  className?: string;
}

/** Shown in place of a list or table that has nothing in it. */
export function EmptyState({ children, action, className }: EmptyStateProps) {
  return (
    <div className={className} data-empty-state>
      <p>{children}</p>
      {action}
    </div>
  );
}
