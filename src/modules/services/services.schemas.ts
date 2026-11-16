import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';
import { currencySchema, idSchema } from '../../common/validation/schemas.js';
import {
  PRICING_TYPES,
  SCHEDULING_MODES,
  type PricingType,
  type SchedulingMode,
} from './service-modes.js';
import { serviceShapeProblems } from './service-shape.js';

const serviceFields = {
  name: z.string().trim().min(1).max(80),
  /** `slot` (the default): booked at a time. `order`: ordered for a date. */
  schedulingMode: z.enum(SCHEDULING_MODES).optional(),
  /** `fixed` (the default): `priceCents` is required. `quote`: the staff price each request. */
  pricingType: z.enum(PRICING_TYPES).optional(),
  /** Required for a slot; ignored for an order. */
  durationMinutes: z.number().int().min(5).max(1440).nullable().optional(),
  /** Integer minor units (cents). Required for a fixed price; a "from" reference for a quote. */
  priceCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
  /** Minimum time between ordering and pickup, for orders. Up to 30 days. */
  productionTimeMinutes: z.number().int().min(0).max(43_200).optional(),
  /** `null` or absent: no category. */
  categoryId: idSchema.nullable().optional(),
  /** Defaults to the tenant's currency. */
  currency: currencySchema.optional(),
  active: z.boolean().optional(),
  /** Resources that can perform this service: at least one for a slot, optional for an order. */
  resourceIds: z.array(idSchema).max(200).default([]),
};

export const createServiceSchema = z
  .object(serviceFields)
  .superRefine((service, context) => {
    for (const problem of serviceShapeProblems({
      schedulingMode: service.schedulingMode ?? 'slot',
      pricingType: service.pricingType ?? 'fixed',
      priceCents: service.priceCents ?? null,
      durationMinutes: service.durationMinutes ?? null,
      resourceCount: service.resourceIds.length,
    })) {
      context.addIssue({
        code: 'custom',
        path: [problem.field],
        message: i18nIssueMessage(`validation.${problem.key}`),
      });
    }
  });
export type CreateServiceDto = z.infer<typeof createServiceSchema>;

/** Every field optional; the result is checked against the same rules once merged. */
export const updateServiceSchema = z
  .object(serviceFields)
  .extend({ resourceIds: z.array(idSchema).max(200) })
  .partial();
export type UpdateServiceDto = z.infer<typeof updateServiceSchema>;

export interface ServiceCategorySummary {
  id: string;
  name: string;
  position: number;
}

export interface ServiceResponse {
  id: string;
  name: string;
  schedulingMode: SchedulingMode;
  pricingType: PricingType;
  /** Minutes between ordering and pickup; 0 for slots. */
  productionTimeMinutes: number;
  /** `null`: the service has no category. */
  category: ServiceCategorySummary | null;
  /** `null` for an order, which has a production time instead. */
  durationMinutes: number | null;
  /** `null` for a quote without a reference price. */
  priceCents: number | null;
  currency: string;
  active: boolean;
  resourceIds: string[];
}

/** A service as it is being typed: nothing is required, nothing is rejected for being unusual. */
export const serviceHintsSchema = z.object({
  /** The service being edited, left out of the comparison with the others. */
  serviceId: idSchema.optional(),
  /** A quote's price is a reference: it is not compared. */
  pricingType: z.enum(PRICING_TYPES).optional(),
  /** An order has no duration: it is not checked. */
  schedulingMode: z.enum(SCHEDULING_MODES).optional(),
  name: z.string().trim().max(80).optional(),
  durationMinutes: z.number().int().min(0).max(100_000).optional(),
  priceCents: z.number().int().min(0).max(1_000_000_000).optional(),
  resourceIds: z.array(idSchema).max(200).default([]),
});
export type ServiceHintsDto = z.infer<typeof serviceHintsSchema>;

/** A suggestion about one field. It never blocks saving and is never applied by itself. */
export interface ServiceHintResponse {
  type:
    | 'price_outlier'
    | 'duration_too_short'
    | 'duration_too_long'
    | 'duration_typical';
  field: 'priceCents' | 'durationMinutes';
  /** In the language of the request. */
  message: string;
}

export interface ServiceHintsResponse {
  hints: ServiceHintResponse[];
}

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  /** Place in the list; new categories go last by default. */
  position: z.number().int().min(0).max(10_000).optional(),
  active: z.boolean().optional(),
});
export type CreateCategoryDto = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = createCategorySchema.partial();
export type UpdateCategoryDto = z.infer<typeof updateCategorySchema>;

/** Every category of the tenant, in the order they should be shown. */
export const reorderCategoriesSchema = z.object({
  ids: z.array(idSchema).min(1).max(200),
});
export type ReorderCategoriesDto = z.infer<typeof reorderCategoriesSchema>;

export interface ServiceCategoryResponse {
  id: string;
  name: string;
  position: number;
  active: boolean;
}
