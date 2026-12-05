'use server';

import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { api, type UserResponse } from '@/lib/api';
import {
  clearPendingPhone,
  getPendingPhone,
  setPendingPhone,
  type PendingPhone,
} from '@/lib/auth/pending-phone';
import { endSession, startSession } from '@/lib/auth/session';
import { clearVisitorState, takeReturnTo } from '@/lib/booking/pending-booking';
import { runAction, text, type FormState } from '@/lib/forms';
import { toCountry, toE164 } from '@/lib/phone';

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
    redirect({
      href: await afterSignIn(session.user),
      locale: await getLocale(),
    });
  });
}

/**
 * Where someone goes once signed in: whatever their account still lacks,
 * then where they were going (a booking on a public page), or home.
 */
async function afterSignIn(user: UserResponse): Promise<string> {
  if (!user.profileComplete) {
    return '/complete-profile';
  }
  const returnTo = await takeReturnTo();
  if (returnTo) {
    return returnTo;
  }
  // Accounts created by e-mail are asked, once per sign-in, to add a phone.
  return user.phone ? '/' : '/link-phone';
}

/** Sends a code to the typed number and moves on to the code screen. */
export async function startPhoneAction(
  mode: PendingPhone['mode'],
  _state: FormState,
  formData: FormData,
  returnTo?: string,
): Promise<FormState> {
  return runAction(formData, async () => {
    const phone = toE164(
      text(formData, 'phone'),
      toCountry(text(formData, 'country')),
    );
    const { resendAfterSeconds } =
      mode === 'link'
        ? await api.me.phoneStart({ phone })
        : await api.auth.phoneStart({ phone });
    await setPendingPhone({
      phone,
      mode,
      resendAt: Date.now() + resendAfterSeconds * 1000,
      returnTo,
    });
    redirect({ href: '/sign-in/code', locale: await getLocale() });
  });
}

export async function resendCodeAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const pending = await getPendingPhone();
    const t = await getTranslations('auth');
    if (!pending) {
      return { status: 'error', message: t('codeExpired') };
    }
    const { phone, mode, returnTo } = pending;
    const { resendAfterSeconds } =
      mode === 'link'
        ? await api.me.phoneStart({ phone })
        : await api.auth.phoneStart({ phone });
    await setPendingPhone({
      phone,
      mode,
      resendAt: Date.now() + resendAfterSeconds * 1000,
      returnTo,
    });
    return { status: 'success', message: t('resent') };
  });
}

/** Checks the code: opens the session, or adds the number to the account already signed in. */
export async function verifyCodeAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const pending = await getPendingPhone();
    const locale = await getLocale();
    if (!pending) {
      return redirect({ href: '/sign-in', locale });
    }
    const code = text(formData, 'code').replaceAll(/\s/g, '');
    let user: UserResponse;
    if (pending.mode === 'link') {
      user = await api.me.phoneVerify({ phone: pending.phone, code });
    } else {
      const session = await api.auth.phoneVerify({
        phone: pending.phone,
        code,
        locale,
      });
      await startSession(session);
      ({ user } = session);
    }
    await clearPendingPhone();
    const back = user.profileComplete ? pending.returnTo : undefined;
    redirect({ href: back ?? (await afterSignIn(user)), locale });
  });
}

/** Name and date of birth, asked once after the first sign-in. */
export async function completeProfileAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const user = await api.me.update({
      name: text(formData, 'name'),
      birthDate: text(formData, 'birthDate'),
    });
    redirect({ href: await afterSignIn(user), locale: await getLocale() });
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
    redirect({ href: await afterSignIn(session.user), locale });
  });
}

export async function signOutAction(): Promise<void> {
  const refreshToken = await endSession();
  await clearVisitorState();
  await clearPendingPhone();
  if (refreshToken) {
    // Best effort: the cookies are gone either way.
    await api.auth.signOut({ refreshToken }).catch(() => undefined);
  }
  redirect({ href: '/', locale: await getLocale() });
}
