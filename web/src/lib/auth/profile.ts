import 'server-only';
import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { getMe } from '@/lib/api/loaders';

/**
 * The signed-in user, once their profile has a name and a date of birth.
 * Until then every signed-in page sends them to the form that asks for both.
 */
export async function requireCompleteProfile() {
  const me = await getMe();
  if (!me.user.profileComplete) {
    redirect({ href: '/complete-profile', locale: await getLocale() });
  }
  return me;
}
