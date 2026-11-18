import { getLocale, getTranslations } from 'next-intl/server';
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

/** The currencies most businesses here use; a saved one outside the list is still offered. */
const COMMON_CURRENCIES = [
  'BRL',
  'USD',
  'EUR',
  'GBP',
  'ARS',
  'BOB',
  'CAD',
  'CLP',
  'COP',
  'MXN',
  'PEN',
  'PYG',
  'UYU',
];

/** The list plus the saved value (and any extras) when the runtime's list lacks them. */
function withCurrent(list: string[], ...wanted: string[]): string[] {
  return [...new Set([...list, ...wanted])];
}

type TenantProps = { tenant?: TenantResponse };

/** Name, place and language: what identifies the business. */
export async function TenantBasicsFields({ tenant }: TenantProps) {
  const t = await getTranslations('tenant');
  const tCommon = await getTranslations('common');
  const locale = await getLocale();
  const timeZones = withCurrent(
    Intl.supportedValuesOf('timeZone'),
    tenant?.timezone ?? 'America/Sao_Paulo',
    'UTC',
  ).map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }));
  const names = new Intl.DisplayNames(locale, { type: 'currency' });
  const currencies = withCurrent(COMMON_CURRENCIES, tenant?.currency ?? 'BRL')
    .map((code) => ({
      value: code,
      label: `${code} · ${names.of(code) ?? code}`,
    }))
    .sort((a, b) => a.value.localeCompare(b.value));
  return (
    <>
      <Field
        name="name"
        label={t('name')}
        defaultValue={tenant?.name}
        required
        minLength={2}
      />
      <SelectField
        name="timezone"
        label={t('timezone')}
        tip={t('timezoneHint')}
        defaultValue={tenant?.timezone ?? 'America/Sao_Paulo'}
        options={timeZones}
        required
      />
      <SelectField
        name="currency"
        label={t('currency')}
        tip={t('currencyHint')}
        defaultValue={tenant?.currency ?? 'BRL'}
        options={currencies}
        required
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
    </>
  );
}

/** When and how far ahead clients can book. */
export async function TenantRulesFields({ tenant }: TenantProps) {
  const t = await getTranslations('tenant');
  return (
    <>
      <Field
        name="slotIntervalMinutes"
        type="number"
        label={t('slotInterval')}
        tip={t('slotIntervalHint')}
        defaultValue={tenant?.slotIntervalMinutes ?? 30}
        min={5}
        max={1440}
        required
      />
      <Field
        name="minBookingNoticeMinutes"
        type="number"
        label={t('minNotice')}
        tip={t('minNoticeHint')}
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
    </>
  );
}

/** Daily capacity and quote validity. */
export async function TenantOrderFields({ tenant }: TenantProps) {
  const t = await getTranslations('tenant');
  return (
    <>
      <Field
        name="orderDailyCapacity"
        type="number"
        label={t('orderDailyCapacity')}
        tip={t('orderDailyCapacityHint')}
        defaultValue={tenant?.orderDailyCapacity ?? ''}
        min={1}
      />
      <Field
        name="quoteValidityDays"
        type="number"
        label={t('quoteValidityDays')}
        tip={t('quoteValidityDaysHint')}
        defaultValue={tenant?.quoteValidityDays ?? 7}
        min={1}
        max={90}
        required
      />
    </>
  );
}

/** How messages to clients sound. Optional. */
export async function TenantMessagingFields({ tenant }: TenantProps) {
  const t = await getTranslations('tenant');
  return (
    <>
      <SelectField
        name="toneOfVoice"
        label={t('toneOfVoice')}
        tip={t('toneHint')}
        defaultValue={tenant?.toneOfVoice ?? 'neutro'}
        options={TONES.map((tone) => ({
          value: tone,
          label: t(`tones.${tone}`),
        }))}
      />
      <TextAreaField
        name="businessDescription"
        label={t('businessDescription')}
        tip={t('businessDescriptionHint')}
        defaultValue={tenant?.businessDescription ?? ''}
        maxLength={300}
        rows={3}
      />
      <CheckboxField
        name="customMessagesEnabled"
        label={t('customMessages')}
        tip={t('customMessagesHint')}
        defaultChecked={tenant?.customMessagesEnabled ?? false}
      />
    </>
  );
}

/** Every group in one form: for creating a business. */
export async function TenantFields({ tenant }: TenantProps) {
  const t = await getTranslations('tenant');
  return (
    <>
      <TenantBasicsFields tenant={tenant} />
      <TenantRulesFields tenant={tenant} />
      <TenantOrderFields tenant={tenant} />
      <fieldset className="flex flex-col gap-5 border-t border-line pt-6 [&>legend]:float-left [&>legend]:w-full [&>legend]:text-title [&>legend]:font-semibold [&>legend+*]:clear-both">
        <legend>{t('messagesLegend')}</legend>
        <TenantMessagingFields tenant={tenant} />
      </fieldset>
    </>
  );
}
