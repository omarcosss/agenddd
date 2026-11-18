'use client';

import { cx } from '@/components/ui/cx';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Link, usePathname } from '@/i18n/navigation';

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

/**
 * The links of a navigation, the current one marked `aria-current="page"`:
 * the link whose path is the longest prefix of the page's. A column on wide
 * screens, a scrolling row of tabs on narrow ones.
 */
export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const current = items
    .filter(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <ul className="flex flex-col gap-0.5 max-lg:flex-row max-lg:gap-1 max-lg:px-4 max-lg:pb-0.5">
      {items.map((item) => {
        const active = item.href === current;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'flex h-11 items-center gap-3 whitespace-nowrap rounded-md px-3 text-[15px] font-medium no-underline transition-colors duration-150 max-lg:h-10 max-lg:text-label',
                active
                  ? 'bg-card text-ink'
                  : 'text-ink-muted hover:bg-card hover:text-ink',
              )}
            >
              <Icon
                name={item.icon}
                className={active ? 'text-brand-ink' : undefined}
              />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
