'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';

export function BookingReference({ id }: { id: string }) {
  const t = useTranslations('bookings');
  const [result, setResult] = useState<'idCopied' | 'copyIdFailed'>();

  async function copyId() {
    try {
      await navigator.clipboard.writeText(id);
      setResult('idCopied');
    } catch {
      setResult('copyIdFailed');
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <code className="min-w-0 text-label font-mono">{id}</code>
        <Button
          variant="ghost"
          size="sm"
          iconStart={result === 'idCopied' ? 'check' : 'copy'}
          onPress={copyId}
        >
          {t(result === 'idCopied' ? 'idCopied' : 'copyId')}
        </Button>
      </div>
      <span
        role="status"
        className={
          result === 'copyIdFailed' ? 'text-label text-ink-muted' : 'sr-only'
        }
      >
        {result ? t(result) : ''}
      </span>
    </>
  );
}
