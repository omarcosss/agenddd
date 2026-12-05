import 'server-only';
import { cookies } from 'next/headers';

const BOOKING_COOKIE = 'agenddd_pending_booking';
const RETURN_COOKIE = 'agenddd_return_to';
/** Long enough to sign in by phone and fill in a profile. */
const MAX_AGE_SECONDS = 30 * 60;

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: MAX_AGE_SECONDS,
} as const;

/**
 * What a visitor chose on a public page before identifying themselves:
 * kept on the server side of an HttpOnly cookie until they confirm.
 */
export interface PendingBooking {
  slug: string;
  serviceId: string;
  /** Absent for an order. */
  resourceId?: string;
  /** ISO 8601, as the availability returned it. */
  startsAt: string;
  clientNotes?: string;
}

export async function setPendingBooking(booking: PendingBooking) {
  (await cookies()).set({
    ...cookieOptions,
    name: BOOKING_COOKIE,
    value: JSON.stringify(booking),
  });
}

/** The pending booking for this tenant, or `null` when there is none (or it is for another). */
export async function getPendingBooking(
  slug: string,
): Promise<PendingBooking | null> {
  const raw = (await cookies()).get(BOOKING_COOKIE)?.value;
  if (!raw) {
    return null;
  }
  try {
    const value = JSON.parse(raw) as Partial<PendingBooking>;
    if (
      value.slug !== slug ||
      typeof value.serviceId !== 'string' ||
      typeof value.startsAt !== 'string'
    ) {
      return null;
    }
    return {
      slug,
      serviceId: value.serviceId,
      startsAt: value.startsAt,
      resourceId:
        typeof value.resourceId === 'string' ? value.resourceId : undefined,
      clientNotes:
        typeof value.clientNotes === 'string' ? value.clientNotes : undefined,
    };
  } catch {
    return null;
  }
}

export async function clearPendingBooking() {
  (await cookies()).delete(BOOKING_COOKIE);
}

/**
 * Where to go once signed in, instead of home. Only paths of this app:
 * never another origin, so the cookie cannot become an open redirect.
 */
export async function setReturnTo(path: string) {
  if (!path.startsWith('/') || path.startsWith('//')) {
    return;
  }
  (await cookies()).set({ ...cookieOptions, name: RETURN_COOKIE, value: path });
}

/** Reads and forgets the path to return to. */
export async function takeReturnTo(): Promise<string | null> {
  const store = await cookies();
  const path = store.get(RETURN_COOKIE)?.value;
  if (!path) {
    return null;
  }
  store.delete(RETURN_COOKIE);
  return path.startsWith('/') && !path.startsWith('//') ? path : null;
}

/** Forgets what was chosen and where to go: the next person must not get it. */
export async function clearVisitorState() {
  const store = await cookies();
  store.delete(BOOKING_COOKIE);
  store.delete(RETURN_COOKIE);
}
