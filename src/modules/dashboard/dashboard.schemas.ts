import { z } from 'zod';
import {
  booleanQuery,
  localDateSchema,
} from '../../common/validation/schemas.js';

export const dashboardSummaryQuerySchema = z.object({
  /** Local day, `YYYY-MM-DD`. Defaults to today in the tenant's time zone. */
  date: localDateSchema.optional(),
  /** `false` answers with the numbers alone, at once. */
  narrative: booleanQuery.default(true),
  week: booleanQuery.optional(),
});
export type DashboardSummaryQuery = z.infer<typeof dashboardSummaryQuerySchema>;

export interface FreeWindowResponse {
  /** ISO 8601, UTC. */
  startsAt: string;
  endsAt: string;
}

export interface ResourceDayResponse {
  resourceId: string;
  resourceName: string;
  /** Confirmed bookings that start on the day. */
  bookings: number;
  /** Share of the open time that is booked, 0 to 100. */
  occupancyPercent: number;
  bookedMinutes: number;
  scheduledMinutes: number;
  /** Open time with no booking, in order. */
  freeWindows: FreeWindowResponse[];
}

export interface DashboardPlanningDay {
  date: string;
  bookedMinutes: number;
  scheduledMinutes: number;
  ordersDue: number;
}

export interface DashboardStats {
  /** Confirmed bookings and orders that start on the day. */
  totalBookings: number;
  cancellations: number;
  /** Confirmed orders to hand over on the day (RF11). */
  ordersDue: number;
  /** Requests and quotes still waiting on an answer, whatever their day (RF11). */
  pendingQuotes: number;
  quotesToPrice: number;
  bookedMinutes: number;
  scheduledMinutes: number;
  week?: DashboardPlanningDay[];
  occupancyPercent: number;
  resources: ResourceDayResponse[];
}

export interface DashboardSummaryResponse {
  date: string;
  timezone: string;
  stats: DashboardStats;
  /** At most three sentences about the numbers above; `null` when there is none to show. */
  narrative: string | null;
}
