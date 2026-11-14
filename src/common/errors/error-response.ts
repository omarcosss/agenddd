import { z } from 'zod';

/** The body of every error response of the API. */
export const errorResponseSchema = z.object({
  statusCode: z.number().int(),
  /** Stable, machine-readable identifier, e.g. `booking.slotUnavailable`. */
  code: z.string(),
  /** Human-readable, in the language of the request. */
  message: z.string(),
  /** Present on validation failures: one entry per invalid field. */
  errors: z
    .array(z.object({ path: z.string(), message: z.string() }))
    .optional(),
});

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
