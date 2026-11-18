import { useTranslations } from 'next-intl';
import { Spinner } from '@/components/ui/Icon';

/** Announced to screen readers while a route segment loads. */
export function LoadingState() {
  const t = useTranslations('common');
  return (
    <p
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 py-6 text-ink-muted"
      data-loading-state
    >
      <Spinner className="text-brand" />
      {t('loading')}
    </p>
  );
}
