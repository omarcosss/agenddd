import { getLocale, getTranslations } from 'next-intl/server';
import { DateTime } from '@/components/DateTime';
import { ActionForm } from '@/components/form/ActionForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Alert } from '@/components/ui/Alert';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { DescriptionItem, DescriptionList } from '@/components/ui/Layout';
import { ServiceCard } from '@/components/ui/ServiceCard';
import { redirect } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getMe } from '@/lib/api/loaders';
import { isSignedIn } from '@/lib/auth/session';
import { getPendingBooking } from '@/lib/booking/pending-booking';
import { addDays } from '@/lib/time';
import { autoConfirmAction, confirmBookingAction } from '../actions';
import { getPublicPage } from '../data';
import { Steps } from '../Steps';
import { AutoConfirm } from './AutoConfirm';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const { tenant } = await getPublicPage(tenantSlug);
  return { title: tenant.name };
}

/** The local day of an instant in a zone, `YYYY-MM-DD`. */
function localDate(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant));
}

/**
 * The last step of the public flow: what was chosen, then who is booking.
 * Everyone confirms with the same button. A visitor who is not signed in
 * signs in or creates an account, and comes back here to book at once.
 */
export default async function ConfirmPublicBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantSlug: string }>;
  searchParams: Promise<{ autoConfirm?: string }>;
}) {
  const { tenantSlug } = await params;
  const { autoConfirm } = await searchParams;
  const t = await getTranslations('publicPage');
  const tBookings = await getTranslations('bookings');
  const { tenant, services } = await getPublicPage(tenantSlug);
  const base = `/b/${tenant.slug}`;
  const pending = await getPendingBooking(tenant.slug);
  const service = services.find(
    (candidate) => candidate.id === pending?.serviceId,
  );
  if (!pending || !service) {
    return redirect({ href: base, locale: await getLocale() });
  }

  // A slot is checked again, so a visitor who took their time learns it was taken.
  let resource: { name: string; timezone: string } | null = null;
  let stillFree = true;
  if (pending.resourceId) {
    const day = localDate(pending.startsAt, tenant.timezone);
    const availability = await api.publicPage.availability(tenant.slug, {
      serviceId: service.id,
      // A day either side covers a resource in another zone.
      date: addDays(day, -1),
      days: 3,
    });
    const match = availability.resources.find(
      (candidate) => candidate.resourceId === pending.resourceId,
    );
    resource = match
      ? { name: match.resourceName, timezone: match.timezone }
      : null;
    stillFree = Boolean(
      match?.slots.some(
        (slot) =>
          new Date(slot.startsAt).getTime() ===
          new Date(pending.startsAt).getTime(),
      ),
    );
  }

  const me = (await isSignedIn()) ? await getMe() : null;
  const ready = me?.user.profileComplete ?? false;
  const quote = service.pricingType === 'quote';
  // A quote request needs a final, manual submit so the client can attach
  // reference images after signing in.
  const auto = autoConfirm === '1' && ready && stillFree && !quote;
  const changeTime = `${base}?${new URLSearchParams({
    serviceId: service.id,
    date: localDate(pending.startsAt, tenant.timezone),
  })}`;

  const confirmForm = (
    <ActionForm
      action={confirmBookingAction.bind(null, tenant.slug)}
      submitLabel={quote ? tBookings('requestQuote') : t('confirm')}
      submitIcon="check"
      submitSize="lg"
      fullWidthSubmit
    >
      {quote ? (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="text-label font-medium">
            {tBookings('referenceImages')}
          </legend>
          <label className="flex flex-col gap-2 text-label">
            <span>{tBookings('addReferenceImages')}</span>
            <input
              name="images"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="block max-w-full rounded-md border border-line p-2 text-label file:me-3 file:cursor-pointer file:rounded-sm file:border-0 file:bg-card file:px-3 file:py-1.5 file:font-medium file:text-ink"
            />
            <span className="text-ink-muted">
              {tBookings('referenceImagesHint')}
            </span>
          </label>
        </fieldset>
      ) : null}
    </ActionForm>
  );

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-8">
      <PageHeader title={tenant.name} eyebrow={<Steps current="confirm" />} />
      <Section
        title={t('summaryTitle')}
        actions={
          <ButtonLink
            href={changeTime}
            variant="ghost"
            size="sm"
            iconStart="arrow-left"
          >
            {t('changeTime')}
          </ButtonLink>
        }
      >
        <ServiceCard service={service} />
        <DescriptionList>
          <DescriptionItem
            term={
              service.schedulingMode === 'order'
                ? tBookings('pickupTitle')
                : tBookings('when')
            }
          >
            <DateTime
              value={pending.startsAt}
              showTimeZone
              timeZone={resource?.timezone ?? tenant.timezone}
            />
          </DescriptionItem>
          {resource ? (
            <DescriptionItem term={t('with')}>{resource.name}</DescriptionItem>
          ) : null}
          {pending.clientNotes ? (
            <DescriptionItem term={tBookings('clientNotes')} wide>
              {pending.clientNotes}
            </DescriptionItem>
          ) : null}
        </DescriptionList>
        {stillFree ? null : (
          <Alert tone="warning" role="alert">
            {t('slotTaken')}
          </Alert>
        )}
        {quote ? <Alert tone="info">{tBookings('quoteHint')}</Alert> : null}
      </Section>

      {stillFree ? (
        <Section
          title={t('confirmTitle')}
          description={
            ready && me
              ? t('bookingAs', { name: me.user.name })
              : t('identifyHint')
          }
        >
          {auto ? (
            <AutoConfirm action={autoConfirmAction.bind(null, tenant.slug)}>
              {confirmForm}
            </AutoConfirm>
          ) : (
            confirmForm
          )}
        </Section>
      ) : null}
    </div>
  );
}
