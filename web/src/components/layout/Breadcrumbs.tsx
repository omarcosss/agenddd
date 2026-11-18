'use client';

import {
  Breadcrumb,
  Breadcrumbs as AriaBreadcrumbs,
} from 'react-aria-components';
import { Link } from '@/i18n/navigation';
import { Icon } from '@/components/ui/Icon';

export interface Crumb {
  label: string;
  /** Omit on the last crumb: it is the page you are on. */
  href?: string;
}

/**
 * The trail above a page title, on React Aria's `Breadcrumbs` (a labelled
 * list). Every crumb but the last links up; the last is the current page.
 * Links go through next-intl so they keep the locale.
 */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <AriaBreadcrumbs className="-ml-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-label text-ink-muted">
      {items.map((item, index) => {
        const current = index === items.length - 1 || !item.href;
        return (
          <Breadcrumb
            key={item.href ?? item.label}
            className="flex items-center gap-1"
          >
            {current || !item.href ? (
              <span
                aria-current={current ? 'page' : undefined}
                className="max-w-[28ch] truncate rounded-sm px-1 py-0.5 font-medium text-ink"
              >
                {item.label}
              </span>
            ) : (
              <Link
                href={item.href}
                className="max-w-[28ch] truncate rounded-sm px-1 py-0.5 text-ink-muted no-underline transition-colors duration-150 hover:text-ink"
              >
                {item.label}
              </Link>
            )}
            {index < items.length - 1 ? (
              <Icon
                name="chevron-right"
                size="sm"
                className="text-ink-subtle"
              />
            ) : null}
          </Breadcrumb>
        );
      })}
    </AriaBreadcrumbs>
  );
}
