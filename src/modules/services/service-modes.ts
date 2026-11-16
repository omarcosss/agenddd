/** How a service is sold. Kept apart from the entity so the web app can import the types. */

/** `slot`: booked at a time of a resource. `order`: ordered for a date and pickup time. */
export const SCHEDULING_MODES = ['slot', 'order'] as const;
export type SchedulingMode = (typeof SCHEDULING_MODES)[number];

/** `fixed`: the price is known. `quote`: the staff price each request. */
export const PRICING_TYPES = ['fixed', 'quote'] as const;
export type PricingType = (typeof PRICING_TYPES)[number];
