import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** A short line above the title, such as a back link. */
  eyebrow?: ReactNode;
  /** Links or buttons that act on the whole page. */
  actions?: ReactNode;
}

/** The heading block at the top of every page: one serif `<h1>`, optional text and actions. */
export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
}: PageHeaderProps) {
  return (
    <header
      className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4"
      data-page-header
    >
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2">
        {eyebrow ? <div className="flex items-center">{eyebrow}</div> : null}
        <h1 className="font-serif text-display-md max-sm:text-[28px] max-sm:leading-[34px]">
          {title}
        </h1>
        {description ? (
          <p className="max-w-[64ch] text-ink-muted">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2" data-page-actions>
          {actions}
        </div>
      ) : null}
    </header>
  );
}
