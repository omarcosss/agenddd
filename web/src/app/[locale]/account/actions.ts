'use server';

import { getLocale, getTranslations } from 'next-intl/server';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { api } from '@/lib/api';
import { setReturnTo } from '@/lib/booking/pending-booking';
import { runAction, text, type FormState } from '@/lib/forms';
import { startPhoneAction } from '../(auth)/actions';

export async function updateProfileAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    const locale = text(formData, 'locale');
    await api.me.update({
      name: text(formData, 'name'),
      birthDate: text(formData, 'birthDate'),
      locale: routing.locales.find((candidate) => candidate === locale) ?? null,
      timezone: text(formData, 'timezone') || null,
    });
    const t = await getTranslations('common');
    return { status: 'success', message: t('saved') };
  });
}

/** A field exactly as typed, for passwords, where spaces count. */
function rawText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

/** The page the form was sent from, without its locale: `/t/demo/...`. */
async function sentFrom(): Promise<string> {
  const referer = (await headers()).get('referer');
  const path = referer ? new URL(referer).pathname : '/';
  const [, first, ...rest] = path.split('/');
  return routing.locales.some((locale) => locale === first)
    ? `/${rest.join('/')}`
    : path;
}

export async function changeEmailAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.me.changeEmail({
      email: text(formData, 'email'),
      // Not trimmed: spaces can be part of a password.
      password: rawText(formData, 'password'),
    });
    revalidatePath('/[locale]', 'layout');
    const t = await getTranslations('account');
    return { status: 'success', message: t('emailChanged') };
  });
}

/**
 * Sends a code to the new number; once it is confirmed on the code screen,
 * the person comes back to the page they were on.
 */
export async function changePhoneAction(
  state: FormState,
  formData: FormData,
): Promise<FormState> {
  await setReturnTo(await sentFrom());
  return startPhoneAction('link', state, formData);
}

/**
 * After a business leaves the list: from inside it, back to the start;
 * from anywhere else, stay, with the menus redrawn without it.
 */
async function afterBusinessGone(
  slug: string,
  message: string,
): Promise<FormState> {
  const from = await sentFrom();
  if (from === `/t/${slug}` || from.startsWith(`/t/${slug}/`)) {
    redirect({ href: '/', locale: await getLocale() });
  }
  revalidatePath('/[locale]', 'layout');
  return { status: 'success', message };
}

export async function leaveBusinessAction(
  slug: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  return runAction(formData, async () => {
    await api.tenants.leave(slug);
    const t = await getTranslations('account');
    return afterBusinessGone(slug, t('left'));
  });
}

/** Deletes a business the person owns, once they type its name. */
export async function deleteBusinessAction(
  slug: string,
  name: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const t = await getTranslations('account');
  if (text(formData, 'confirmName') !== name.trim()) {
    return {
      status: 'error',
      fieldErrors: { confirmName: t('deleteNameMismatch') },
      values: { confirmName: text(formData, 'confirmName') },
    };
  }
  return runAction(formData, async () => {
    await api.tenants.remove(slug);
    return afterBusinessGone(slug, t('deleted'));
  });
}
