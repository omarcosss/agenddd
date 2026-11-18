import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';
import { cardStyles } from './styles';

/*
 * Small building blocks for page content: cards, list rows, description
 * lists and figures. Server components, styled with Tailwind utilities.
 */

/** A card: a gray fill on the white page, no border, no shadow. */
export function Card({
  as: Tag = 'div',
  className,
  children,
  ...rest
}: {
  as?: 'div' | 'section' | 'article' | 'ul' | 'ol';
  className?: string;
  children: ReactNode;
  'aria-label'?: string;
}) {
  return (
    <Tag className={cx(cardStyles, className)} {...rest}>
      {children}
    </Tag>
  );
}

/** Rows separated by hairlines, inside a card. */
export function List({
  as: Tag = 'ul',
  className,
  children,
}: {
  as?: 'ul' | 'ol';
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag className={cx('flex flex-col divide-y divide-line', className)}>
      {children}
    </Tag>
  );
}

/** One row of a List: leading visual, main text, trailing badges and actions. */
export function ListRow({
  className,
  children,
  ...data
}: {
  className?: string;
  children: ReactNode;
  [key: `data-${string}`]: string | boolean | undefined;
}) {
  return (
    <li
      {...data}
      className={cx(
        'flex min-w-0 items-center gap-4 py-4 first:pt-0 last:pb-0 max-sm:flex-wrap',
        className,
      )}
    >
      {children}
    </li>
  );
}

export function ListMain({ children }: { children: ReactNode }) {
  return <div className="min-w-0 flex-1">{children}</div>;
}

/** The name of a row: a link when it leads somewhere. */
export function ListTitle({
  href,
  children,
}: {
  href?: string;
  children: ReactNode;
}) {
  const style = 'block font-medium text-ink';
  return href ? (
    <Link href={href} className={cx(style, 'no-underline hover:underline')}>
      {children}
    </Link>
  ) : (
    <span className={style}>{children}</span>
  );
}

export function ListMeta({ children }: { children: ReactNode }) {
  return (
    <p className="flex flex-wrap gap-x-3 text-label text-ink-muted">
      {children}
    </p>
  );
}

export function ListTrail({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-2 max-sm:w-full">
      {children}
    </div>
  );
}

/** A round icon at the start of a row. */
export function ListIcon({ name }: { name: IconName }) {
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-full bg-page text-ink-muted"
      aria-hidden="true"
    >
      <Icon name={name} size="sm" />
    </span>
  );
}

/** Label and value pairs in a responsive grid. */
export function DescriptionList({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-6 gap-y-5">
      {children}
    </dl>
  );
}

export function DescriptionItem({
  term,
  wide,
  children,
}: {
  term: ReactNode;
  /** Takes the whole row: for notes and messages. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cx('min-w-0', wide && 'col-span-full')}>
      <dt className="mb-1 text-caption font-medium uppercase text-ink-muted">
        {term}
      </dt>
      <dd className="[overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** A figure with its label, inside a card. */
export function Stat({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col-reverse justify-end gap-1 rounded-md bg-page px-5 py-4">
      <dt className="text-label text-ink-muted">{label}</dt>
      <dd className="text-[28px] font-semibold leading-[34px] tracking-[-0.02em] tabular-nums">
        {children}
      </dd>
    </div>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
      {children}
    </dl>
  );
}

/** A heading inside a card, under its section title. */
export function Subhead({ children }: { children: ReactNode }) {
  return <h3 className="text-title font-semibold">{children}</h3>;
}

export function Divider() {
  return <hr className="border-0 border-t border-line" />;
}
