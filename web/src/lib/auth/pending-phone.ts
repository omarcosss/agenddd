import 'server-only';
import { cookies } from 'next/headers';

const COOKIE = 'agenddd_pending_phone';
/** A verification lasts 10 minutes at the provider; so does this. */
const MAX_AGE_SECONDS = 600;

/** A phone number waiting for its code: who typed it, what for, and when another code may be asked. */
export interface PendingPhone {
  /** As typed; the API normalizes it. */
  phone: string;
  /** `signin`: opens a session; `link`: adds the number to the signed-in account. */
  mode: 'signin' | 'link';
  /** Epoch milliseconds before which the resend button stays disabled. */
  resendAt: number;
  /**
   * Where a phone change goes back to. Kept here, and not in the return
   * cookie, so it ends with the code it belongs to.
   */
  returnTo?: string;
}

/**
 * The number travels between the phone screen and the code screen in an
 * HttpOnly cookie: never in the URL, never readable by scripts.
 */
export async function setPendingPhone(pending: PendingPhone): Promise<void> {
  (await cookies()).set({
    name: COOKIE,
    value: JSON.stringify(pending),
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function getPendingPhone(): Promise<PendingPhone | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) {
    return null;
  }
  try {
    const value = JSON.parse(raw) as Partial<PendingPhone>;
    return typeof value.phone === 'string' &&
      (value.mode === 'signin' || value.mode === 'link') &&
      typeof value.resendAt === 'number'
      ? {
          phone: value.phone,
          mode: value.mode,
          resendAt: value.resendAt,
          // Only paths of this app, as for the return cookie.
          returnTo:
            typeof value.returnTo === 'string' &&
            value.returnTo.startsWith('/') &&
            !value.returnTo.startsWith('//')
              ? value.returnTo
              : undefined,
        }
      : null;
  } catch {
    return null;
  }
}

export async function clearPendingPhone(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

/** For the screen: everything hidden but the last four digits. */
export function maskPhone(phone: string): string {
  const digits = phone.replaceAll(/\D/g, '');
  return `${'•'.repeat(Math.max(digits.length - 4, 0))}${digits.slice(-4)}`;
}
