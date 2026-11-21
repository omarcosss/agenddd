'use client';

import { useTranslations } from 'next-intl';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { cx } from '@/components/ui/cx';
import { SIDEBAR_COOKIE } from '@/lib/sidebar';

interface SidebarContextValue {
  collapsed: boolean;
  toggle: () => void;
}

const SidebarContext = createContext<SidebarContextValue>({
  collapsed: false,
  toggle: () => {},
});

/** Where the shortcut must stay out of the way: anything the person types in. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  );
}

/**
 * Holds whether the sidebar is folded, for the header's toggle and the
 * workspace beside it. The choice is kept in a cookie (the server reads it,
 * so the first paint is right) and `[` toggles it.
 */
export function SidebarProvider({
  initialCollapsed,
  children,
}: {
  /** What the server read from the cookie. */
  initialCollapsed: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  const toggle = useCallback(() => {
    setCollapsed((value) => {
      const next = !value;
      document.cookie = `${SIDEBAR_COOKIE}=${next ? 'collapsed' : 'open'}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        event.key !== '[' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.defaultPrevented ||
        isTyping(event.target) ||
        !document.querySelector('[data-sidebar-shell]')
      ) {
        return;
      }
      toggle();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);

  const value = useMemo(() => ({ collapsed, toggle }), [collapsed, toggle]);
  return <SidebarContext value={value}>{children}</SidebarContext>;
}

/**
 * The workspace grid: a sidebar beside the page that folds into a rail of
 * icons. The width animates as one grid track (so the page beside it
 * follows). Below `lg` the sidebar is a row of tabs and never collapses.
 * Parts of the sidebar restyle themselves for the rail with the
 * `group-data-[collapsed=true]/shell` variant.
 */
export function SidebarShell({
  aside,
  children,
}: {
  /** The sidebar's content, drawn by the server. */
  aside: ReactNode;
  children: ReactNode;
}) {
  const { collapsed } = useContext(SidebarContext);
  return (
    <div
      data-sidebar-shell
      data-collapsed={collapsed}
      className={cx(
        'group/shell grid w-full grid-cols-1 items-start gap-6',
        'lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-10 lg:data-[collapsed=true]:grid-cols-[44px_minmax(0,1fr)]',
        'lg:transition-[grid-template-columns] lg:duration-200 lg:ease-out motion-reduce:transition-none',
      )}
    >
      <aside className="sticky top-0 flex min-w-0 flex-col gap-5 max-lg:static max-lg:gap-3">
        {aside}
      </aside>
      {children}
    </div>
  );
}

/**
 * The button that folds the sidebar into a rail and back: a quiet icon in
 * the header, beside the logo, as in macOS apps. It is only shown (by a rule
 * in globals.css) on wide screens where a sidebar is on the page.
 */
export function SidebarToggle() {
  const { collapsed, toggle } = useContext(SidebarContext);
  const t = useTranslations('nav');
  const label = collapsed ? t('expandSidebar') : t('collapseSidebar');
  return (
    <div data-sidebar-toggle className="group/item relative hidden">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        aria-keyshortcuts="["
        aria-label={label}
        className="grid size-8 cursor-pointer place-items-center rounded-md text-ink-subtle outline-none transition-[color,background-color] duration-150 hover:bg-card hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-5"
          aria-hidden="true"
        >
          <rect x="3" y="4.5" width="18" height="15" rx="3.5" />
          <path d="M9.5 4.5v15" />
          <path
            d="M3.75 8a3.5 3.5 0 0 1 3.5-3.5H9.5v15H7.25a3.5 3.5 0 0 1-3.5-3.5z"
            fill="currentColor"
            stroke="none"
            className={cx(
              'transition-opacity duration-200',
              collapsed ? 'opacity-0' : 'opacity-20',
            )}
          />
        </svg>
      </button>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-full z-40 mt-1.5 whitespace-nowrap rounded-md bg-ink px-3 py-1.5 text-label text-page opacity-0 shadow-lg transition-opacity duration-150 group-hover/item:opacity-100 group-hover/item:delay-500 group-has-[:focus-visible]/item:opacity-100"
      >
        {label} <kbd className="ml-1.5 font-sans opacity-70">[</kbd>
      </span>
    </div>
  );
}

/**
 * A label that appears beside an icon of the rail on hover or keyboard
 * focus. Only in the rail: expanded, the icon already has its text.
 */
export function RailTip({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'pointer-events-none absolute left-full top-1/2 z-40 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-3 py-1.5 text-label text-page opacity-0 shadow-lg transition-opacity duration-150',
        'lg:group-data-[collapsed=true]/shell:block',
        'group-hover/item:opacity-100 group-hover/item:delay-300 group-has-[:focus-visible]/item:opacity-100',
      )}
    >
      {children}
    </span>
  );
}
