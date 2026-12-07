'use server';

import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { api, ApiError } from '@/lib/api';
import { getMe } from '@/lib/api/loaders';
import { isSignedIn } from '@/lib/auth/session';
import {
  clearPendingBooking,
  getPendingBooking,
  setPendingBooking,
  setReturnTo,
  type PendingBooking,
} from '@/lib/booking/pending-booking';
import { optionalText, runAction, text, type FormState } from '@/lib/forms';

const confirmPath = (slug: string) => `/b/${slug}/confirm`;
/** Coming back from signing in, the confirm page books at once. */
const autoConfirmPath = (slug: string) => `${confirmPath(slug)}?autoConfirm=1`;

/**
 * The visitor chose a time: keep the choice and move on to the last step,
 * where they sign in (or create an account) and confirm.
 */
export async function chooseTimeAction(
  slug: string,
  serviceId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  // Slots carry `<resourceId>|<startsAt>`; pickup times `|<startsAt>`.
  const [resourceId, startsAt] = text(formData, 'slot').split('|');
  if (!startsAt) {
    const t = await getTranslations('bookings');
    return { status: 'error', message: t('chooseSlot') };
  }
  await setPendingBooking({
    slug,
    serviceId,
    resourceId: resourceId || undefined,
    startsAt,
    clientNotes: optionalText(formData, 'clientNotes'),
  });
  redirect({ href: confirmPath(slug), locale: await getLocale() });
  return { status: 'success' };
}

/**
 * Where a confirmation goes when the visitor is not ready to book: to sign
 * in or create an account, or to finish the profile of the one they have.
 * `null` when they are ready.
 */
async function notReadyTarget(slug: string): Promise<string | null> {
  const me = (await isSignedIn()) ? await getMe() : null;
  if (me?.user.profileComplete) {
    return null;
  }
  await setReturnTo(autoConfirmPath(slug));
  return me ? '/complete-profile' : '/sign-in';
}

/** Books the pending choice as the signed-in user, and forgets it. */
async function bookPending(
  slug: string,
  pending: PendingBooking,
  images: File[] = [],
) {
  const booking = await api.bookings.create(
    slug,
    {
      serviceId: pending.serviceId,
      resourceId: pending.resourceId,
      startsAt: pending.startsAt,
      clientNotes: pending.clientNotes,
    },
    images,
  );
  await clearPendingBooking();
  return booking;
}

/**
 * The confirm button, shown to everyone. A visitor who is not signed in is
 * sent to sign in or sign up, and comes back here with the booking made.
 */
export async function confirmBookingAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const locale = await getLocale();
  const pending = await getPendingBooking(slug);
  if (!pending) {
    return redirect({ href: `/b/${slug}`, locale });
  }
  return runAction(formData, async () => {
    const target = await notReadyTarget(slug);
    if (target) {
      redirect({ href: target, locale });
    }
    const images = formData
      .getAll('images')
      .filter((item): item is File => item instanceof File && item.size > 0);
    const booking = await bookPending(slug, pending, images);
    redirect({ href: `/t/${slug}/bookings/${booking.id}`, locale });
  });
}

/**
 * Run by the confirm page when the visitor has just signed in: books the
 * pending choice and goes to its summary. When the API refuses (the slot was
 * taken meanwhile, say), its reason comes back for the page to show.
 */
export async function autoConfirmAction(
  slug: string,
): Promise<{ error: string }> {
  const locale = await getLocale();
  const pending = await getPendingBooking(slug);
  if (!pending || (await notReadyTarget(slug))) {
    return redirect({ href: confirmPath(slug), locale });
  }
  let booking: { id: string };
  try {
    booking = await bookPending(slug, pending);
  } catch (error) {
    if (error instanceof ApiError) {
      return { error: error.message };
    }
    throw error;
  }
  return redirect({ href: `/t/${slug}/bookings/${booking.id}`, locale });
}
