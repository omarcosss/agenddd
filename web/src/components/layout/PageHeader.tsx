import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Links or buttons that act on the whole page. */
  actions?: ReactNode;
  className?: string;
}

/** The heading block at the top of every page: one `<h1>`, optional text and actions. */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header className={className} data-page-header>
      <h1>{title}</h1>
      {description ? <p>{description}</p> : null}
      {actions ? <div data-page-actions>{actions}</div> : null}
    </header>
  );
}
