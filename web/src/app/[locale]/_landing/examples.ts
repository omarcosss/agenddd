import type { ServiceResponse } from '@/lib/api';
import type { Locale } from '@/i18n/routing';

/*
 * The services shown on the landing page, taken from the seeded demo
 * businesses. Names live in the catalogs; prices and times are kept here,
 * per locale, so each language shows a currency that reads naturally.
 */

type ExampleKey = 'slot' | 'order';

interface Example {
  schedulingMode: ServiceResponse['schedulingMode'];
  durationMinutes: number | null;
  productionTimeMinutes: number;
  priceCents: number;
}

const DAY = 24 * 60;

const EXAMPLES: Record<
  Locale,
  { currency: string } & Record<ExampleKey, Example>
> = {
  'pt-BR': {
    currency: 'BRL',
    slot: {
      schedulingMode: 'slot',
      durationMinutes: 30,
      productionTimeMinutes: 0,
      priceCents: 25000,
    },
    order: {
      schedulingMode: 'order',
      durationMinutes: null,
      productionTimeMinutes: 2 * DAY,
      priceCents: 15000,
    },
  },
  en: {
    currency: 'USD',
    slot: {
      schedulingMode: 'slot',
      durationMinutes: 60,
      productionTimeMinutes: 0,
      priceCents: 14000,
    },
    order: {
      schedulingMode: 'order',
      durationMinutes: null,
      productionTimeMinutes: 2 * DAY,
      priceCents: 6800,
    },
  },
};

/** An example service, shaped like the API's so the real cards render it. */
export function exampleService(
  locale: string,
  key: ExampleKey,
  name: string,
): ServiceResponse {
  const set = EXAMPLES[locale as Locale] ?? EXAMPLES['pt-BR'];
  return {
    ...set[key],
    id: `example-${key}`,
    name,
    pricingType: 'fixed',
    category: null,
    currency: set.currency,
    active: true,
    resourceIds: [],
  };
}
