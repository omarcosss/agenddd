import { getTranslations } from 'next-intl/server';
import {
  CheckboxField,
  Field,
  SelectField,
  TextAreaField,
} from '@/components/form/Field';
import { routing } from '@/i18n/routing';
import type { TenantResponse, ToneOfVoice } from '@/lib/api';

const TONES = [
  'formal',
  'neutro',
  'descontraido_direto',
  'descontraido_acolhedor',
] as const satisfies readonly ToneOfVoice[];

/** The settings fields shared by the create and edit forms of a tenant. */
export async function TenantFields({ tenant }: { tenant?: TenantResponse }) {
  const t = await getTranslations('tenant');
  const tCommon = await getTranslations('common');
  return (
    <>
      <Field
        name="name"
        label={t('name')}
        defaultValue={tenant?.name}
        required
        minLength={2}
      />
      <Field
        name="timezone"
        label={t('timezone')}
        hint={t('timezoneHint')}
        defaultValue={tenant?.timezone ?? 'America/Sao_Paulo'}
        required
      />
      <Field
        name="currency"
        label={t('currency')}
        hint={t('currencyHint')}
        defaultValue={tenant?.currency ?? 'BRL'}
        required
        minLength={3}
        maxLength={3}
      />
      <SelectField
        name="defaultLocale"
        label={t('defaultLocale')}
        defaultValue={tenant?.defaultLocale ?? routing.defaultLocale}
        options={routing.locales.map((locale) => ({
          value: locale,
          label: tCommon(`languages.${locale}`),
        }))}
      />
      <Field
        name="slotIntervalMinutes"
        type="number"
        label={t('slotInterval')}
        defaultValue={tenant?.slotIntervalMinutes ?? 30}
        min={5}
        max={1440}
        required
      />
      <Field
        name="minBookingNoticeMinutes"
        type="number"
        label={t('minNotice')}
        hint={t('minNoticeHint')}
        defaultValue={tenant?.minBookingNoticeMinutes ?? 60}
        min={0}
        required
      />
      <Field
        name="maxBookingAdvanceDays"
        type="number"
        label={t('maxAdvance')}
        defaultValue={tenant?.maxBookingAdvanceDays ?? 90}
        min={1}
        required
      />
      <Field
        name="orderDailyCapacity"
        type="number"
        label={t('orderDailyCapacity')}
        hint={t('orderDailyCapacityHint')}
        defaultValue={tenant?.orderDailyCapacity ?? ''}
        min={1}
      />
      <Field
        name="quoteValidityDays"
        type="number"
        label={t('quoteValidityDays')}
        hint={t('quoteValidityDaysHint')}
        defaultValue={tenant?.quoteValidityDays ?? 7}
        min={1}
        max={90}
        required
      />
      <fieldset>
        <legend>{t('messagesLegend')}</legend>
        <SelectField
          name="toneOfVoice"
          label={t('toneOfVoice')}
          hint={t('toneHint')}
          defaultValue={tenant?.toneOfVoice ?? 'neutro'}
          options={TONES.map((tone) => ({
            value: tone,
            label: t(`tones.${tone}`),
          }))}
        />
        <TextAreaField
          name="businessDescription"
          label={t('businessDescription')}
          hint={t('businessDescriptionHint')}
          defaultValue={tenant?.businessDescription ?? ''}
          maxLength={300}
          rows={3}
        />
        <CheckboxField
          name="customMessagesEnabled"
          label={t('customMessages')}
          hint={t('customMessagesHint')}
          defaultChecked={tenant?.customMessagesEnabled ?? false}
        />
      </fieldset>
    </>
  );
}
