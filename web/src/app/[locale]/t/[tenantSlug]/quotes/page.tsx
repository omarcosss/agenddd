import { getTranslations } from 'next-intl/server';
import { DateTime } from '@/components/DateTime';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Section } from '@/components/layout/Section';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, BOOKING_STATUS_TONES } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { orNotFound } from '@/lib/api/loaders';
import { requireStaff } from '@/lib/auth/staff';
import { BookingConfirmation } from '../BookingConfirmation';
import { QuoteImages } from '../QuoteImages';
import { QuoteForm } from '../QuoteForm';

/** Requests waiting for a price, then quotes waiting for the client (RF20). */
export default async function QuotesPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('quotes');
  const tDashboard = await getTranslations('dashboard');
  const tBookings = await getTranslations('bookings');
  const tenant = await requireStaff(tenantSlug);
  const [requested, sent] = await orNotFound(
    Promise.all([
      api.bookings.list(tenant.slug, { status: 'quote_requested' }),
      api.bookings.list(tenant.slug, { status: 'quote_sent' }),
    ]),
  );
  const queues = [
    {
      id: 'quotes-to-price',
      title: tDashboard('quotesToPrice'),
      bookings: requested,
    },
    {
      id: 'awaiting-customer',
      title: tDashboard('awaitingCustomer'),
      bookings: sent,
    },
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('intro')}
        actions={
          <ButtonLink
            href={`/t/${tenant.slug}/bookings/new?mode=quote`}
            iconStart="plus"
          >
            {t('newTitle')}
          </ButtonLink>
        }
      />
      {queues.map(({ id, title, bookings }) => (
        <Section key={id} id={id} title={title} variant="plain">
          {bookings.length === 0 ? (
            <EmptyState icon="document">{t('empty')}</EmptyState>
          ) : (
            bookings.map((booking) => (
              <article
                key={booking.id}
                className="flex flex-col gap-6 rounded-lg bg-card p-6 max-sm:p-5"
                data-status={booking.status}
                data-mode={booking.mode}
              >
                <header className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={BOOKING_STATUS_TONES[booking.status]} dot>
                      {booking.quoteDraft
                        ? t('draftStatus')
                        : tBookings(`statuses.${booking.status}`)}
                    </Badge>
                    <BookingConfirmation
                      booking={booking}
                      business={tenant.name}
                      quote
                    />
                  </div>
                  <h2 className="text-title-lg font-semibold">
                    <Link
                      href={`/t/${tenant.slug}/bookings/${booking.id}`}
                      className="block font-medium text-ink no-underline hover:underline"
                    >
                      {t('heading', {
                        service: booking.service.name,
                        client: booking.client.name,
                      })}
                    </Link>
                  </h2>
                  <p className="flex flex-wrap items-center gap-2 text-ink-muted">
                    <Icon name="calendar" size="sm" />
                    <DateTime
                      value={booking.startsAt}
                      timeZone={booking.timezone}
                      showTimeZone
                    />
                  </p>
                </header>
                {booking.clientNotes ? (
                  <p className="whitespace-pre-line rounded-md bg-page px-5 py-4 text-label">
                    {booking.clientNotes}
                  </p>
                ) : null}
                <QuoteImages slug={tenant.slug} booking={booking} />
                <QuoteForm slug={tenant.slug} booking={booking} />
              </article>
            ))
          )}
        </Section>
      ))}
    </>
  );
}
