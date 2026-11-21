'use client';

import {
  CheckIcon,
  ChevronDownIcon,
  PlusIcon,
} from '@heroicons/react/16/solid';
import {
  Button as AriaButton,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
} from 'react-aria-components';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Avatar } from './Avatar';

export interface BusinessOption {
  slug: string;
  name: string;
  /** The user's role there, already translated. */
  role: string;
}

interface BusinessSelectProps {
  current: BusinessOption;
  /** Every business the user belongs to, the current one included. */
  options: BusinessOption[];
  /** Adds "New business" to the menu: for people who run businesses. */
  allowCreate?: boolean;
}

/** The current business as a menu to switch to another one, or to create a new one. */
export function BusinessSelect({
  current,
  options,
  allowCreate = true,
}: BusinessSelectProps) {
  const t = useTranslations('nav');
  const router = useRouter();
  const itemStyles =
    'flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2.5 text-body text-ink outline-none hover:bg-card focused:bg-card';

  return (
    <MenuTrigger>
      <AriaButton
        aria-label={t('switchBusiness')}
        className="flex w-full cursor-pointer items-center overflow-hidden rounded-md px-3 py-3 text-left outline-none transition-[padding,background-color] duration-200 hover:bg-card focus-visible:ring-2 focus-visible:ring-brand max-lg:px-0 lg:group-data-[collapsed=true]/shell:px-1.5 motion-reduce:transition-none"
      >
        <Avatar name={current.name} size="sm" />
        <span className="ml-3 flex min-w-0 flex-1 items-center gap-2 overflow-hidden transition-[max-width,margin,opacity] duration-200 lg:group-data-[collapsed=true]/shell:ml-0 lg:group-data-[collapsed=true]/shell:max-w-0 lg:group-data-[collapsed=true]/shell:opacity-0 motion-reduce:transition-none">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold" data-tenant-name>
              {current.name}
            </span>
            <span className="block text-label text-ink-muted">
              {current.role}
            </span>
          </span>
          <ChevronDownIcon className="w-4 shrink-0" aria-hidden />
        </span>
      </AriaButton>
      <Popover
        offset={6}
        className="min-w-[max(var(--trigger-width),240px)] overflow-auto rounded-md bg-page p-1 shadow-lg ring-1 ring-line outline-none entering:animate-[ag-fade_120ms_ease-out]"
      >
        <Menu
          aria-label={t('switchBusiness')}
          className="max-h-80 outline-none"
          onAction={(key) => router.push(String(key))}
        >
          {options.map((option) => (
            <MenuItem
              key={option.slug}
              id={`/t/${option.slug}`}
              textValue={option.name}
              className={itemStyles}
            >
              <Avatar name={option.name} size="xs" />
              <span className="min-w-0 flex-1 truncate">{option.name}</span>
              {option.slug === current.slug ? (
                <CheckIcon className="size-4 text-brand-ink" aria-hidden />
              ) : null}
            </MenuItem>
          ))}
          {allowCreate ? (
            <MenuItem
              id="/tenants/new"
              textValue={t('newBusiness')}
              className={`${itemStyles} mt-1 pt-3  font-semibold text-brand-ink`}
            >
              <PlusIcon className="size-4" aria-hidden />
              {t('newBusiness')}
            </MenuItem>
          ) : null}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
