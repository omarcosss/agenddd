'use client';

import { useTranslations } from 'next-intl';

interface ErrorStateProps {
  /** Re-renders the segment that failed. */
  retry?: () => void;
  className?: string;
}

/** Shown by `error.tsx` boundaries when rendering a route segment failed. */
export function ErrorState({ retry, className }: ErrorStateProps) {
  const t = useTranslations('common.errors');
  return (
    <div role="alert" className={className} data-error-state>
      <h1>{t('title')}</h1>
      <p>{t('unexpected')}</p>
      {retry ? (
        <button type="button" onClick={retry}>
          {t('retry')}
        </button>
      ) : null}
    </div>
  );
}
