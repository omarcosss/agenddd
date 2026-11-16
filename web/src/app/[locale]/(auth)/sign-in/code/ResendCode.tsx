'use client';

import { useTranslations } from 'next-intl';
import { useActionState, useEffect, useState } from 'react';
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
    <form action={formAction} data-resend-code>
      {state.message ? (
        <p role={state.status === 'error' ? 'alert' : 'status'}>
          {state.message}
        </p>
      ) : null}
      <button type="submit" disabled={waiting || pending} aria-busy={pending}>
        {label}
      </button>
      {seconds !== null && seconds > 0 ? (
        <p data-resend-countdown>{t('resendIn', { seconds })}</p>
      ) : null}
    </form>
  );
}
