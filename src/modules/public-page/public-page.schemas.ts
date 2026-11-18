import type { ServiceResponse } from '../services/services.schemas.js';

/** What anyone may know about a tenant whose public page is on. */
export interface PublicTenantResponse {
  name: string;
  slug: string;
  timezone: string;
  currency: string;
  defaultLocale: string;
  businessDescription: string | null;
  theme: Record<string, string>;
  /** Clients cannot book further ahead than this. */
  maxBookingAdvanceDays: number;
}

export interface PublicPageResponse {
  tenant: PublicTenantResponse;
  /** The active services, grouped by category in the categories' order. */
  services: ServiceResponse[];
}
