'use client';

import { useTranslations } from 'next-intl';
import { useActionState, useEffect, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Spinner } from '@/components/ui/Icon';
import { initialFormState, type FormAction } from '@/lib/form-state';

interface ResendCodeProps {
  action: FormAction;
  /** Epoch milliseconds before which another code cannot be asked for. */
  resendAt: number;
  label: string;
}

const secondsUntil = (instant: number) =>
  Math.max(Math.ceil((instant - Date.now()) / 1000), 0);

/**
 * The "send another code" button. It stays disabled, counting down, until
 * the cooldown the API announced is over; the API enforces the same wait.
 */
export function ResendCode({ action, resendAt, label }: ResendCodeProps) {
  const t = useTranslations('auth');
  const [state, formAction, pending] = useActionState(action, initialFormState);
  // Unknown until mounted: the server's clock is not the browser's.
  const [seconds, setSeconds] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setSeconds(secondsUntil(resendAt));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);

  const waiting = seconds === null || seconds > 0;
  return (
    <form
      action={formAction}
      className="-mt-3 flex flex-col gap-1"
      data-resend-code
    >
      {state.message ? (
        <Alert
          tone={state.status === 'error' ? 'danger' : 'success'}
          role={state.status === 'error' ? 'alert' : 'status'}
        >
          {state.message}
        </Alert>
      ) : null}
      <button
        type="submit"
        disabled={waiting || pending}
        aria-busy={pending}
        className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md font-medium text-brand outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-45 disabled:no-underline"
      >
        {pending ? <Spinner /> : null}
        {label}
      </button>
      {seconds !== null && seconds > 0 ? (
        <p
          data-resend-countdown
          className="text-center text-label text-ink-muted tabular-nums"
        >
          {t('resendIn', { seconds })}
        </p>
      ) : null}
    </form>
  );
}
