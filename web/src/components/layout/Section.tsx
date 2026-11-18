import { useId, type ReactNode } from 'react';
import { cx } from '@/components/ui/cx';
import { cardStyles } from '@/components/ui/styles';

interface SectionProps {
  title: string;
  /** One or two sentences under the title. */
  description?: ReactNode;
  /** Buttons or links beside the title. */
  actions?: ReactNode;
  /** `card` sits on a gray fill; `plain` is for sections that hold cards themselves. */
  variant?: 'card' | 'plain';
  /** A destructive section: its title turns `danger`. */
  danger?: boolean;
  /** For links to the section, such as `#reschedule`. */
  id?: string;
  children?: ReactNode;
  className?: string;
}

/** A titled region of a page: a `<section>` labelled by its serif `<h2>`. */
export function Section({
  title,
  description,
  actions,
  variant = 'card',
  danger,
  id,
  children,
  className,
}: SectionProps) {
  const headingId = useId();
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cx(
        'flex min-w-0 scroll-mt-20 flex-col gap-5',
        variant === 'card' && cardStyles,
        className,
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1">
          <h2
            id={headingId}
            className={cx(
              'font-serif text-display-sm',
              danger && 'text-danger',
            )}
          >
            {title}
          </h2>
          {description ? (
            <p className="max-w-[72ch] text-label text-ink-muted">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-3">{actions}</div>
        ) : null}
      </div>
      {children}
    </section>
  );
}
