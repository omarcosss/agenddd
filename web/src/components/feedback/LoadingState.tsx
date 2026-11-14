import { useTranslations } from 'next-intl';

/** Announced to screen readers while a route segment loads. */
export function LoadingState({ className }: { className?: string }) {
  const t = useTranslations('common');
  return (
    <p
      role="status"
      aria-live="polite"
      className={className}
      data-loading-state
    >
      {t('loading')}
    </p>
  );
}
