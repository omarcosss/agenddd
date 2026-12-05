import { getFormatter, getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Alert } from '@/components/ui/Alert';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Calendar } from '@/components/ui/Calendar';
import { closedDays } from '@/lib/booking/closed-days';
import { ServiceCard } from '@/components/ui/ServiceCard';
import { api, type ServiceResponse } from '@/lib/api';
import { getMe } from '@/lib/api/loaders';
import { isSignedIn } from '@/lib/auth/session';
import { isStaff } from '@/lib/auth/staff';
import { addDays, todayIn, validDate } from '@/lib/time';
import { BookingExtras } from '../../t/[tenantSlug]/BookingExtras';
import { OrderPicker } from '../../t/[tenantSlug]/OrderPicker';
import { SlotPicker } from '../../t/[tenantSlug]/SlotPicker';
import { chooseTimeAction } from './actions';
import { getPublicPage } from './data';
import { Steps } from './Steps';

/** Days of pickup times shown at once for an order. */
const ORDER_DAYS = 14;

interface PublicPageProps {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ serviceId?: string; date?: string }>;
}

export async function generateMetadata({ params }: PublicPageProps) {
  const { tenantSlug } = await params;
  const { tenant } = await getPublicPage(tenantSlug);
  return {
    title: tenant.name,
    description: tenant.businessDescription ?? undefined,
  };
}

/** Services in runs of the same category, in the order the API gives them. */
function byCategory(services: ServiceResponse[]) {
  const groups: { name: string | null; services: ServiceResponse[] }[] = [];
  for (const service of services) {
    const name = service.category?.name ?? null;
    const last = groups.at(-1);
    if (last && last.name === name) {
      last.services.push(service);
    } else {
      groups.push({ name, services: [service] });
    }
  }
  return groups;
}

/**
 * The public booking page of a business. Anyone can open it: the visitor
 * chooses a service, then a day and a time, and is asked who they are only
 * on the last step. Every step lives in the URL, as on the staff's page.
 */
export default async function PublicBookingPage({
  params,
  searchParams,
}: PublicPageProps) {
  const { tenantSlug } = await params;
  const query = await searchParams;
  const t = await getTranslations('publicPage');
  const tBookings = await getTranslations('bookings');
  const tCommon = await getTranslations('common');
  const format = await getFormatter();
  const { tenant, services } = await getPublicPage(tenantSlug);
  const today = todayIn(tenant.timezone);
  const max = addDays(today, tenant.maxBookingAdvanceDays);
  const asked = validDate(query.date);
  const date = asked && asked >= today && asked <= max ? asked : today;
  const service = services.find(
    (candidate) => candidate.id === query.serviceId,
  );
  const base = `/b/${tenant.slug}`;
  // Someone already in this business gets a way back to their own page.
  const membership = (await isSignedIn())
    ? (await getMe()).memberships.find(
        (candidate) => candidate.tenant.slug === tenant.slug,
      )
    : undefined;
  const tNav = await getTranslations('nav');

  const header = (
    <PageHeader
      title={tenant.name}
      description={tenant.businessDescription ?? undefined}
      eyebrow={
        <div className="flex flex-col items-start gap-3">
          {membership ? (
            <Breadcrumbs
              items={[
                {
                  label: isStaff(membership.role)
                    ? tNav('overview')
                    : tNav('myBookings'),
                  href: `/t/${tenant.slug}`,
                },
                { label: tenant.name },
              ]}
            />
          ) : null}
          <Steps current={service ? 'time' : 'service'} />
        </div>
      }
    />
  );

  if (services.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-8">
        {header}
        <EmptyState icon="tag">{t('noServices')}</EmptyState>
      </div>
    );
  }

  if (!service) {
    const groups = byCategory(services);
    return (
      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-8">
        {header}
        <Section
          title={tBookings('chooseService')}
          description={t('chooseServiceHint')}
          variant="plain"
        >
          <div className="flex flex-col gap-6">
            {groups.map((group, index) => (
              <div
                key={group.name ?? `none-${index}`}
                className="flex flex-col gap-3"
              >
                {groups.length > 1 ? (
                  <h3 className="text-label font-semibold uppercase tracking-wide text-ink-muted">
                    {group.name ?? t('otherServices')}
                  </h3>
                ) : null}
                <ul className="flex flex-col gap-3">
                  {group.services.map((option) => (
                    <li key={option.id}>
                      <ServiceCard
                        service={option}
                        href={`${base}?${new URLSearchParams({ serviceId: option.id, date })}`}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      </div>
    );
  }

  const quote = service.pricingType === 'quote';
  const order = service.schedulingMode === 'order';
  const action = chooseTimeAction.bind(null, tenant.slug, service.id);
  const extras = <BookingExtras notes={order || quote} />;
  const dayLabel = format.dateTime(new Date(`${date}T12:00:00Z`), {
    dateStyle: 'full',
    timeZone: 'UTC',
  });

  // Gray out the days of the window with no free time, for slot services.
  const closed = order
    ? []
    : await closedDays(
        (day, days) =>
          api.publicPage.availability(tenant.slug, {
            serviceId: service.id,
            date: day,
            days,
          }),
        today,
        // Both ends can be picked: today and the last day of the window.
        tenant.maxBookingAdvanceDays + 1,
      );

  const picker = order ? (
    <OrderPicker
      dates={await api.publicPage.orderDates(tenant.slug, {
        serviceId: service.id,
        from: date,
        to: addDays(date, ORDER_DAYS - 1),
      })}
      action={action}
      submitLabel={t('continue')}
    >
      {extras}
    </OrderPicker>
  ) : (
    <SlotPicker
      availability={await api.publicPage.availability(tenant.slug, {
        serviceId: service.id,
        date,
      })}
      action={action}
      submitLabel={t('continue')}
    >
      {extras}
    </SlotPicker>
  );

  return (
    <>
      {header}
      <Section
        title={tBookings('service')}
        variant="plain"
        actions={
          <ButtonLink
            href={`${base}?${new URLSearchParams({ date })}`}
            variant="ghost"
            size="sm"
            iconStart="arrow-left"
          >
            {tBookings('changeService')}
          </ButtonLink>
        }
      >
        <ServiceCard service={service} />
      </Section>
      <div className="grid grid-cols-[minmax(0,380px)_minmax(0,1fr)] items-start gap-6 max-[860px]:grid-cols-1 max-[860px]:[&>*]:max-w-none">
        <Calendar
          selected={date}
          today={today}
          closed={closed}
          max={max}
          path={base}
          query={{ serviceId: service.id }}
          label={tCommon('calendar.label')}
        />
        <Section
          title={order ? tBookings('pickupTitle') : tBookings('slotsTitle')}
          description={dayLabel}
        >
          {quote ? <Alert tone="info">{tBookings('quoteHint')}</Alert> : null}
          {picker}
        </Section>
      </div>
    </>
  );
}
