import { getTranslations } from 'next-intl/server';
import { Money } from '@/components/Money';
import type { ServiceResponse } from '@/lib/api';

/** How long a service takes: its duration, or for an order, its production time. */
export async function ServiceTime({ service }: { service: ServiceResponse }) {
  const t = await getTranslations('services');
  if (service.schedulingMode === 'slot') {
    return service.durationMinutes === null
      ? null
      : t('durationValue', { minutes: service.durationMinutes });
  }
  const minutes = service.productionTimeMinutes;
  return minutes % 1440 === 0 && minutes > 0
    ? t('productionDays', { days: minutes / 1440 })
    : t('productionHours', { hours: minutes / 60 });
}

/** The price, a quote with its "from" reference, or a quote with none. */
export async function ServicePrice({ service }: { service: ServiceResponse }) {
  const t = await getTranslations('services');
  if (service.pricingType === 'fixed') {
    return service.priceCents === null ? null : (
      <Money cents={service.priceCents} currency={service.currency} />
    );
  }
  return service.priceCents === null ? (
    t('onQuote')
  ) : (
    <>
      {t('from')}{' '}
      <Money cents={service.priceCents} currency={service.currency} />
    </>
  );
}
