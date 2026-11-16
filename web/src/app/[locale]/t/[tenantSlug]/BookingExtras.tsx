import { getTranslations } from 'next-intl/server';
import { SelectField, TextAreaField } from '@/components/form/Field';
import type { MemberResponse } from '@/lib/api';

/**
 * What a booking form asks besides the time: notes for the business and,
 * for the staff, the member the booking is for.
 */
export async function BookingExtras({
  notes,
  members,
}: {
  notes: boolean;
  /** Only for the staff. */
  members?: MemberResponse[];
}) {
  const t = await getTranslations('bookings');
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
      {members ? (
        <SelectField
          name="clientId"
          label={t('client')}
          hint={t('clientHint')}
          defaultValue=""
          options={[
            { value: '', label: t('forMyself') },
            ...members.map((member) => ({
              value: member.userId,
              label: member.email
                ? `${member.name} (${member.email})`
                : member.name,
            })),
          ]}
        />
      ) : null}
    </>
  );
}
