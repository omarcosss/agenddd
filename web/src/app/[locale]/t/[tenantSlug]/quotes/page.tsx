import { getTranslations } from 'next-intl/server';
import { DateTime } from '@/components/DateTime';
import { EmptyState } from '@/components/feedback/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getTenant, orNotFound } from '@/lib/api/loaders';
import { QuoteForm } from '../QuoteForm';

/** Requests waiting for a price, then quotes waiting for the client (RF20). */
export default async function QuotesPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('quotes');
  const tBookings = await getTranslations('bookings');
  const tenant = await getTenant(tenantSlug);
  const [requested, sent] = await orNotFound(
    Promise.all([
      api.bookings.list(tenant.slug, { status: 'quote_requested' }),
      api.bookings.list(tenant.slug, { status: 'quote_sent' }),
    ]),
  );
  const pending = [...requested, ...sent];

  return (
    <>
      <PageHeader title={t('title')} description={t('intro')} />
      {pending.length === 0 ? (
        <EmptyState>{t('empty')}</EmptyState>
      ) : (
        pending.map((booking) => (
          <article
            key={booking.id}
            data-status={booking.status}
            data-mode={booking.mode}
          >
            <h2>
              <Link href={`/t/${tenant.slug}/bookings/${booking.id}`}>
                {t('heading', {
                  service: booking.service.name,
                  client: booking.client.name,
                })}
              </Link>
            </h2>
            <p>
              {tBookings(`statuses.${booking.status}`)}:{' '}
              <DateTime value={booking.startsAt} timeZone={booking.timezone} />
            </p>
            {booking.clientNotes ? <p>{booking.clientNotes}</p> : null}
            <QuoteForm slug={tenant.slug} booking={booking} />
          </article>
        ))
      )}
    </>
  );
}
