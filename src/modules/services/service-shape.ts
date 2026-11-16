import type { PricingType, SchedulingMode } from './service-modes.js';

/** What decides whether a service is complete. */
export interface ServiceShape {
  schedulingMode: SchedulingMode;
  pricingType: PricingType;
  priceCents: number | null;
  durationMinutes: number | null;
  resourceCount: number;
}

export type ServiceShapeProblem =
  | { field: 'priceCents'; key: 'priceRequired' }
  | { field: 'durationMinutes'; key: 'durationRequired' }
  | { field: 'resourceIds'; key: 'resourceRequired' };

/**
 * The rules of RF03, also checked by the database where it can: a fixed
 * price needs a price; a slot needs a duration and at least one resource to
 * book. A quote may carry a "from" price; an order needs neither a duration
 * nor a resource.
 */
export function serviceShapeProblems(
  shape: ServiceShape,
): ServiceShapeProblem[] {
  const problems: ServiceShapeProblem[] = [];
  if (shape.pricingType === 'fixed' && shape.priceCents === null) {
    problems.push({ field: 'priceCents', key: 'priceRequired' });
  }
  if (shape.schedulingMode === 'slot') {
    if (shape.durationMinutes === null || shape.durationMinutes < 1) {
      problems.push({ field: 'durationMinutes', key: 'durationRequired' });
    }
    if (shape.resourceCount < 1) {
      problems.push({ field: 'resourceIds', key: 'resourceRequired' });
    }
  }
  return problems;
}
