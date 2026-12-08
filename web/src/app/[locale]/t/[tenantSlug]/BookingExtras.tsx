import { getTranslations } from 'next-intl/server';
import { MoneyField, TextAreaField } from '@/components/form/Field';
import type { MemberResponse } from '@/lib/api';
import { ClientField } from './ClientField';

/**
 * What a booking form asks besides the time: notes for the business and,
 * for the staff, whom the booking is for.
 */
export async function BookingExtras({
  notes,
  draftCurrency,
  client,
}: {
  notes: boolean;
  draftCurrency?: string;
  /** Only for the staff. */
  client?: { slug: string; members: MemberResponse[] };
}) {
  const t = await getTranslations('bookings');
  const tQuotes = await getTranslations('quotes');
  return (
    <>
      {notes ? (
        <TextAreaField
          name="clientNotes"
          label={t('clientNotes')}
          hint={t('clientNotesHint')}
          maxLength={1000}
          rows={3}
        />
      ) : null}
      {client ? (
        <ClientField {...client} required={Boolean(draftCurrency)} />
      ) : null}
      {draftCurrency ? (
        <>
          <MoneyField
            name="price"
            label={tQuotes('draftPrice')}
            hint={tQuotes('priceHint', { currency: draftCurrency })}
            max={1_000_000}
          />
          <TextAreaField
            name="internalNotes"
            label={t('internalNotes')}
            hint={tQuotes('draftNotesHint')}
            maxLength={1000}
            rows={3}
          />
        </>
      ) : null}
    </>
  );
}
