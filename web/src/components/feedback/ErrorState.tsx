'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

interface ErrorStateProps {
  /** Re-renders the segment that failed. */
  retry?: () => void;
}

/** Shown by `error.tsx` boundaries when rendering a route segment failed. */
export function ErrorState({ retry }: ErrorStateProps) {
  const t = useTranslations('common.errors');
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-lg bg-card px-6 py-10 text-center text-ink-muted"
      data-error-state
    >
      <span className="grid size-12 place-items-center rounded-full bg-page">
        <Icon name="alert" />
      </span>
      <h1 className="font-serif text-display-sm text-ink">{t('title')}</h1>
      <p>{t('unexpected')}</p>
      {retry ? (
        <Button variant="secondary" iconStart="refresh" onPress={retry}>
          {t('retry')}
        </Button>
      ) : null}
    </div>
  );
}
