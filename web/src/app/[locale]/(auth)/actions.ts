'use server';

import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { endSession, startSession } from '@/lib/auth/session';
import { runAction, text, type FormState } from '@/lib/forms';

/** Read as typed: a password is never trimmed. */
function password(formData: FormData): string {
  const value = formData.get('password');
  return typeof value === 'string' ? value : '';
}

export async function signInAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const session = await api.auth.signIn({
      email: text(formData, 'email'),
      password: password(formData),
    });
    await startSession(session);
    redirect({ href: '/', locale: await getLocale() });
  });
}

export async function signUpAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const locale = await getLocale();
    const session = await api.auth.signUp({
      name: text(formData, 'name'),
      email: text(formData, 'email'),
      password: password(formData),
      // The language they signed up in is the language of their e-mails.
      locale,
    });
    await startSession(session);
    redirect({ href: '/', locale });
  });
}

export async function signOutAction(): Promise<void> {
  const refreshToken = await endSession();
  if (refreshToken) {
    // Best effort: the cookies are gone either way.
    await api.auth.signOut({ refreshToken }).catch(() => undefined);
  }
  redirect({ href: '/', locale: await getLocale() });
}
