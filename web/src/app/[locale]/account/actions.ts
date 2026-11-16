'use server';

import { getTranslations } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import { api } from '@/lib/api';
import { runAction, text, type FormState } from '@/lib/forms';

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
