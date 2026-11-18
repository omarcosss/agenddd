import { CheckIcon } from '@heroicons/react/24/outline';
import { getTranslations } from 'next-intl/server';
import {
  ServicePrice,
  ServiceTime,
} from '@/app/[locale]/t/[tenantSlug]/services/ServiceSummary';
import { Link } from '@/i18n/navigation';
import type { ServiceResponse } from '@/lib/api';
import { Badge } from './Badge';
import { cx } from './cx';
import { Icon } from './Icon';

interface ServiceCardProps {
  service: ServiceResponse;
  /** Where choosing it leads. Without one, the card is the chosen service. */
  href?: string;
}

/**
 * A bookable service in the first step of the booking flow: a radio mark,
 * the name, how long it takes, its category and the price at the trailing
 * edge. The chosen one sits on `brand-soft` with a filled mark.
 */
export async function ServiceCard({ service, href }: ServiceCardProps) {
  const t = await getTranslations('services');
  const chosen = !href;
  const content = (
    <>
      <span
        aria-hidden="true"
        className={cx(
          'mt-px grid size-[22px] shrink-0 place-items-center rounded-full text-on-brand',
          chosen ? 'bg-brand' : 'ring-[1.5px] ring-inset ring-ink-subtle',
        )}
      >
        {chosen ? <CheckIcon className="size-3.5" strokeWidth={2.5} /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{service.name}</span>
        <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <Icon
              name={
                service.schedulingMode === 'order' ? 'shopping-bag' : 'clock'
              }
              size="sm"
            />
            <ServiceTime service={service} />
          </span>
          {service.category ? (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="tag" size="sm" />
              {service.category.name}
            </span>
          ) : null}
        </span>
      </span>
      <span className="flex flex-col items-end gap-2">
        <span className="whitespace-nowrap text-right font-semibold tabular-nums">
          <ServicePrice service={service} />
        </span>
        {service.pricingType === 'quote' && service.priceCents !== null ? (
          <Badge tone="info">{t('pricingTypes.quote')}</Badge>
        ) : null}
      </span>
    </>
  );
  const style =
    'flex w-full items-start gap-4 rounded-lg p-5 text-left text-ink';

  return href ? (
    <Link
      href={href}
      className={cx(
        style,
        'bg-card no-underline transition-colors duration-150 hover:bg-card-hover',
      )}
    >
      {content}
    </Link>
  ) : (
    <div className={cx(style, 'bg-brand-soft')} aria-current="true">
      {content}
    </div>
  );
}
