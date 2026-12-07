import { getFormatter, getLocale, getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Alert } from '@/components/ui/Alert';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Calendar } from '@/components/ui/Calendar';
import { CALENDAR_DAYS, closedDays } from '@/lib/booking/closed-days';
import { ServiceCard } from '@/components/ui/ServiceCard';
import { redirect } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getTenant } from '@/lib/api/loaders';
import { addDays, todayIn, validDate } from '@/lib/time';
import { createBookingAction, createQuoteDraftAction } from '../../actions';
import { BookingExtras } from '../../BookingExtras';
import { OrderPicker } from '../../OrderPicker';
import { SlotPicker } from '../../SlotPicker';

/** Days of pickup times shown at once for an order. */
const ORDER_DAYS = 14;

interface NewBookingPageProps {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ serviceId?: string; date?: string; mode?: string }>;
}

/**
 * One decision per step, all in the URL so a step can be linked and
 * reloaded: first the service, then the day on the calendar beside its
 * times, then the details and the button. A slot offers the free slots of
 * the day; an order the pickup times of two weeks from that day; a service
 * on a quote does the same, but asks for a quote instead of booking.
 */
export default async function NewBookingPage({
  params,
  searchParams,
}: NewBookingPageProps) {
  const { tenantSlug } = await params;
  const query = await searchParams;
  const t = await getTranslations('bookings');
  const tQuotes = await getTranslations('quotes');
  const quoteDraft = query.mode === 'quote';
  const title = quoteDraft ? tQuotes('newTitle') : t('newTitle');
  const tCommon = await getTranslations('common');
  const format = await getFormatter();
  const tenant = await getTenant(tenantSlug);
  const tNav = await getTranslations('nav');
  const crumbs = (
    <Breadcrumbs
      items={[
        { label: tNav('overview'), href: `/t/${tenant.slug}` },
        {
          label: tNav(quoteDraft ? 'quotes' : 'bookings'),
          href: `/t/${tenant.slug}/${quoteDraft ? 'quotes' : 'bookings'}`,
        },
        { label: title },
      ]}
    />
  );
  const staff = tenant.role === 'owner' || tenant.role === 'staff';
  if (!staff) {
    // A client books through the guided flow of the public page.
    redirect({
      href:
        !quoteDraft && tenant.publicPageEnabled
          ? {
              pathname: `/b/${tenant.slug}`,
              query: Object.fromEntries(
                Object.entries({
                  serviceId: query.serviceId,
                  date: query.date,
                }).filter(([, value]) => value !== undefined),
              ),
            }
          : `/t/${tenant.slug}`,
      locale: await getLocale(),
    });
  }
  const services = (await api.services.list(tenant.slug)).filter(
    (service) => service.active,
  );
  const today = todayIn(tenant.timezone);
  const asked = validDate(query.date);
  const date = asked && asked >= today ? asked : today;
  const service = services.find(
    (candidate) => candidate.id === query.serviceId,
  );
  const base = `/t/${tenant.slug}/bookings/new`;
  const modeQuery: Record<string, string> = quoteDraft ? { mode: 'quote' } : {};
  const stepUrl = (params: Record<string, string>) =>
    `${base}?${new URLSearchParams({ ...modeQuery, ...params })}`;

  if (services.length === 0) {
    return (
      <>
        <PageHeader title={title} eyebrow={crumbs} />
        <EmptyState icon="tag">{t('noServices')}</EmptyState>
      </>
    );
  }

  if (!service) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader title={title} eyebrow={crumbs} />
        <Section
          title={t('chooseService')}
          description={t('chooseServiceHint')}
          variant="plain"
        >
          <ul className="flex flex-col gap-3">
            {services.map((option) => (
              <li key={option.id}>
                <ServiceCard
                  service={option}
                  href={stepUrl({ serviceId: option.id, date })}
                />
              </li>
            ))}
          </ul>
        </Section>
      </div>
    );
  }

  const quote = service.pricingType === 'quote';
  const order = service.schedulingMode === 'order';
  const submitLabel = quoteDraft
    ? tQuotes('saveDraft')
    : quote
      ? t('requestQuote')
      : t('book');
  const action = (
    quoteDraft ? createQuoteDraftAction : createBookingAction
  ).bind(null, tenant.slug, service.id);
  const extras = (
    <BookingExtras
      notes={!quoteDraft && (order || quote)}
      draftCurrency={quoteDraft ? service.currency : undefined}
      client={
        staff
          ? {
              slug: tenant.slug,
              members: await api.members.list(tenant.slug),
            }
          : undefined
      }
    />
  );
  const dayLabel = format.dateTime(new Date(`${date}T12:00:00Z`), {
    dateStyle: 'full',
    timeZone: 'UTC',
  });

  // Gray out the days of the window with no free time, for slot services.
  const closed = order
    ? []
    : await closedDays(
        (day, days) =>
          api.availability.query(tenant.slug, {
            serviceId: service.id,
            date: day,
            days,
          }),
        today,
        staff ? CALENDAR_DAYS : tenant.maxBookingAdvanceDays,
      );

  const picker = order ? (
    <OrderPicker
      dates={await api.orderDates(tenant.slug, {
        serviceId: service.id,
        from: date,
        to: addDays(date, ORDER_DAYS - 1),
      })}
      action={action}
      submitLabel={submitLabel}
    >
      {extras}
    </OrderPicker>
  ) : (
    <SlotPicker
      availability={await api.availability.query(tenant.slug, {
        serviceId: service.id,
        date,
      })}
      action={action}
      submitLabel={submitLabel}
    >
      {extras}
    </SlotPicker>
  );

  return (
    <>
      <PageHeader title={title} eyebrow={crumbs} />
      <Section
        title={t('service')}
        variant="plain"
        actions={
          <ButtonLink
            href={stepUrl({ date })}
            variant="ghost"
            size="sm"
            iconStart="arrow-left"
          >
            {t('changeService')}
          </ButtonLink>
        }
      >
        <ServiceCard service={service} />
      </Section>
      <div className="grid grid-cols-[minmax(0,380px)_minmax(0,1fr)] items-start gap-6 @max-[860px]:grid-cols-1 @max-[860px]:[&>*]:max-w-none">
        <Calendar
          selected={date}
          today={today}
          closed={closed}
          max={staff ? undefined : addDays(today, tenant.maxBookingAdvanceDays)}
          path={base}
          query={{ ...modeQuery, serviceId: service.id }}
          label={tCommon('calendar.label')}
        />
        <Section
          title={order ? t('pickupTitle') : t('slotsTitle')}
          description={dayLabel}
        >
          {quoteDraft || quote ? (
            <Alert tone="info">
              {quoteDraft ? tQuotes('draftHint') : t('quoteHint')}
            </Alert>
          ) : null}
          {picker}
        </Section>
      </div>
    </>
  );
}
