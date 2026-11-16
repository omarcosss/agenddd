import { getTranslations } from 'next-intl/server';
import { DateTime } from '@/components/DateTime';
import { Link } from '@/i18n/navigation';
import type { BookingResponse } from '@/lib/api';

interface BookingsTableProps {
  slug: string;
  bookings: BookingResponse[];
  caption: string;
  className?: string;
}

/** Bookings as a table; each row links to its detail page. */
export async function BookingsTable({
  slug,
  bookings,
  caption,
  className,
}: BookingsTableProps) {
  const t = await getTranslations('bookings');
  const tCommon = await getTranslations('common');
  return (
    <table className={className}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{t('when')}</th>
          <th scope="col">{t('service')}</th>
          <th scope="col">{t('resource')}</th>
          <th scope="col">{t('mode')}</th>
          <th scope="col">{t('client')}</th>
          <th scope="col">{tCommon('status')}</th>
          <th scope="col">{tCommon('actions')}</th>
        </tr>
      </thead>
      <tbody>
        {bookings.map((booking) => (
          <tr
            key={booking.id}
            data-status={booking.status}
            data-mode={booking.mode}
          >
            <td>
              <DateTime value={booking.startsAt} timeZone={booking.timezone} />
            </td>
            <td>{booking.service.name}</td>
            <td>{booking.resource?.name}</td>
            <td>{t(`modes.${booking.mode}`)}</td>
            <td>{booking.client.name}</td>
            <td>{t(`statuses.${booking.status}`)}</td>
            <td>
              <Link href={`/t/${slug}/bookings/${booking.id}`}>
                {t('details')}
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
