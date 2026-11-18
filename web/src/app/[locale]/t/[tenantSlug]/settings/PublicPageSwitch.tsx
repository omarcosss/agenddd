'use client';

import { useTranslations } from 'next-intl';
import { useOptimistic, useState, useTransition } from 'react';
import { Switch } from 'react-aria-components';
import { Alert } from '@/components/ui/Alert';
import { cx } from '@/components/ui/cx';
import { Spinner } from '@/components/ui/Icon';
import { setPublicPageAction } from '../actions';

interface PublicPageSwitchProps {
  slug: string;
  enabled: boolean;
}

/** On or off at once: the public page has nothing else to save. */
export function PublicPageSwitch({ slug, enabled }: PublicPageSwitchProps) {
  const t = useTranslations('publicPage.settings');
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(enabled);
  const [error, setError] = useState<string | null>(null);

  function change(next: boolean) {
    setError(null);
    startTransition(async () => {
      setOptimistic(next);
      const result = await setPublicPageAction(slug, next);
      if (result.status === 'error') {
        setError(result.message ?? null);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <Switch
        isSelected={optimistic}
        onChange={change}
        isDisabled={pending}
        className="group flex min-h-11 cursor-pointer items-center gap-3 text-ink disabled:cursor-wait"
        data-public-page-switch
      >
        {({ isSelected, isFocusVisible }) => (
          <>
            <span
              aria-hidden="true"
              className={cx(
                'flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150',
                isSelected
                  ? 'bg-brand'
                  : 'bg-field ring-[1.5px] ring-inset ring-ink-subtle',
                isFocusVisible && 'outline-2 outline-offset-2 outline-focus',
              )}
            >
              <span
                className={cx(
                  'size-6 rounded-full shadow-sm transition-transform duration-150',
                  isSelected
                    ? 'translate-x-5 bg-on-brand'
                    : 'translate-x-0 bg-ink-subtle',
                )}
              />
            </span>
            <span className="font-medium">{t('label')}</span>
            {pending ? <Spinner /> : null}
          </>
        )}
      </Switch>
      <p className="text-label text-ink-muted">
        {optimistic ? t('onHint') : t('offHint')}
      </p>
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
    </div>
  );
}
