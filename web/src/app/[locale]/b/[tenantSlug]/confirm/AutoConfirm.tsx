'use client';

import { useEffect, useRef, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Spinner } from '@/components/ui/Icon';

/**
 * Books the pending choice as soon as the page opens: used when the visitor
 * has just signed in, so they confirm once, and land on the summary.
 */
export function AutoConfirm({ action }: { action: () => Promise<void> }) {
  const t = useTranslations('publicPage');
  const [, startTransition] = useTransition();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;
    startTransition(() => action());
  }, [action]);

  return (
    <p
      role="status"
      className="flex items-center gap-3 text-body text-ink-muted"
    >
      <Spinner />
      {t('confirming')}
    </p>
  );
}
