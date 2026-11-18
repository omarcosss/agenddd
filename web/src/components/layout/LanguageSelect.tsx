'use client';

import { CheckIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import {
  Button as AriaButton,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
  Text,
} from 'react-aria-components';
import { cx } from '@/components/ui/cx';
import { fieldFrameStyles } from '@/components/ui/styles';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

type Locale = (typeof routing.locales)[number];

/**
 * The language of the interface, as a select: choosing one reopens the
 * current page in it, with the same query.
 */
export function LanguageSelect({ hint }: { hint?: string }) {
  const t = useTranslations('common');
  const current = useLocale();
  const pathname = usePathname();
  const query = Object.fromEntries(useSearchParams());
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Select
      selectedKey={current}
      onSelectionChange={(key) => {
        const locale = routing.locales.find((candidate) => candidate === key);
        if (!locale || locale === current) return;
        startTransition(() => {
          router.replace({ pathname, query }, { locale: locale as Locale });
        });
      }}
      isDisabled={pending}
      className="flex max-w-90 min-w-0 flex-col gap-2"
    >
      <Label className="text-label font-medium text-ink">{t('language')}</Label>
      <AriaButton
        className={cx(
          fieldFrameStyles,
          'relative cursor-pointer px-4 pr-11 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-wait disabled:opacity-60',
        )}
      >
        <SelectValue className="min-w-0 flex-1 truncate text-body text-ink" />
        <ChevronDownIcon
          className="absolute right-4 size-5 text-ink-muted"
          aria-hidden
        />
      </AriaButton>
      {hint ? (
        <Text slot="description" className="text-label text-ink-muted">
          {hint}
        </Text>
      ) : null}
      <Popover
        offset={6}
        className="min-w-(--trigger-width) overflow-auto rounded-md bg-page p-1 shadow-lg ring-1 ring-line outline-none entering:animate-[ag-fade_120ms_ease-out]"
      >
        <ListBox className="max-h-80 outline-none">
          {routing.locales.map((locale) => (
            <ListBoxItem
              key={locale}
              id={locale}
              textValue={t(`languages.${locale}`)}
              lang={locale}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2.5 text-body text-ink outline-none hover:bg-card focused:bg-card selected:font-medium"
            >
              {({ isSelected }) => (
                <>
                  <span>{t(`languages.${locale}`)}</span>
                  {isSelected ? (
                    <CheckIcon className="size-4 text-brand-ink" aria-hidden />
                  ) : null}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}
