'use client';

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import { useTranslations } from 'next-intl';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Icon';

/**
 * Books the pending choice as soon as the page opens: used when the visitor
 * has just signed in, so they confirm once, and land on the summary.
 */
export function AutoConfirm({
  action,
  children,
}: {
  action: () => Promise<{ error: string }>;
  /** Shown under the reason when booking fails: the button to try again. */
  children: ReactNode;
}) {
  const t = useTranslations('publicPage');
  const [, startTransition] = useTransition();
  const started = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;
    startTransition(async () => {
      // A redirect, the success, resolves to nothing.
      const result = await action();
      if (result?.error) {
        setError(result.error);
      }
    });
  }, [action]);

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
        {children}
      </div>
    );
  }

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
