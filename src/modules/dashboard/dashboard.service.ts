import { CACHE_MANAGER, type Cache } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import {
  addDays,
  localDateOf,
  MINUTE_MS,
  zonedTimeToInstant,
  type LocalDate,
} from '../../common/time/zoned-time.js';
import { SUPPORTED_LOCALES, type SupportedLocale } from '../../config/env.js';
import { AiError } from '../ai/ai-text-provider.js';
import { AiService } from '../ai/ai.service.js';
import { openWindows } from '../availability/availability.engine.js';
import { AvailabilityService } from '../availability/availability.service.js';
import { Booking } from '../bookings/booking.entity.js';
import { Resource } from '../resources/resource.entity.js';
import type { TenantContext } from '../tenants/tenant-context.js';
import type { Tenant } from '../tenants/tenant.entity.js';
import type {
  DashboardStats,
  DashboardSummaryQuery,
  DashboardSummaryResponse,
} from './dashboard.schemas.js';
import {
  buildNarrativePrompt,
  computeStats,
  isFaithfulNarrative,
  narrativeSchema,
  toNarrativeInput,
  type NarrativeInput,
  type ResourceDay,
} from './dashboard.summary.js';

export const NARRATIVE_TTL_MS = 30 * MINUTE_MS;
/** A failed generation is not tried again on every page view. */
export const NARRATIVE_FAILURE_TTL_MS = 2 * MINUTE_MS;

interface CachedNarrative {
  /** The figures the text was written from: a text about other figures is never shown. */
  figures: string;
  narrative: string | null;
}

const cacheKey = (tenantId: string, date: LocalDate, locale: string) =>
  `dashboard-narrative:${tenantId}:${date}:${locale}`;

/** The day of a business in numbers (RF11), with a short text about them when one is available. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly availabilityService: AvailabilityService,
    private readonly aiService: AiService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  async summary(
    context: TenantContext,
    query: DashboardSummaryQuery,
    locale: SupportedLocale,
    now = new Date(),
  ): Promise<DashboardSummaryResponse> {
    const { tenant } = context;
    const date = query.date ?? localDateOf(now.getTime(), tenant.timezone);
    const stats = await this.stats(tenant, date, now, query.week);
    return {
      date,
      timezone: tenant.timezone,
      stats,
      narrative: query.narrative
        ? await this.narrative(
            tenant.id,
            date,
            toNarrativeInput(tenant.timezone, stats),
            locale,
          )
        : null,
    };
  }

  /** Drops the texts of the given days, after a booking on them was made, moved or cancelled. */
  async invalidate(tenant: Tenant, instants: readonly Date[]): Promise<void> {
    const dates = new Set(
      instants.map((instant) =>
        localDateOf(instant.getTime(), tenant.timezone),
      ),
    );
    await Promise.all(
      [...dates].flatMap((date) =>
        SUPPORTED_LOCALES.map((locale) =>
          this.cache.del(cacheKey(tenant.id, date, locale)),
        ),
      ),
    );
  }

  private async stats(
    tenant: Tenant,
    date: LocalDate,
    now: Date,
    includeWeek = false,
  ): Promise<DashboardStats> {
    const { manager } = this.dataSource;
    const days = includeWeek ? 7 : 1;
    const midnight = (day: LocalDate) =>
      zonedTimeToInstant(day, 0, tenant.timezone);
    const bookingDay =
      "to_char(timezone(:timezone, booking.startsAt), 'YYYY-MM-DD')";
    const [counts, quotes, resources] = await Promise.all([
      manager
        .createQueryBuilder(Booking, 'booking')
        .select(bookingDay, 'date')
        .addSelect('booking.resourceId', 'resourceId')
        .addSelect('booking.status', 'status')
        .addSelect('booking.mode', 'mode')
        .addSelect('COUNT(*)', 'count')
        .where('booking.tenantId = :tenantId', { tenantId: tenant.id })
        .andWhere('booking.startsAt >= :start AND booking.startsAt < :end', {
          start: new Date(midnight(date)),
          end: new Date(midnight(addDays(date, days))),
        })
        .andWhere("booking.status IN ('confirmed', 'cancelled')")
        .setParameter('timezone', tenant.timezone)
        .groupBy(bookingDay)
        .addGroupBy('booking.resourceId')
        .addGroupBy('booking.status')
        .addGroupBy('booking.mode')
        .getRawMany<{
          date: LocalDate;
          resourceId: string | null;
          status: string;
          mode: string;
          count: string;
        }>(),
      manager
        .createQueryBuilder(Booking, 'booking')
        .select('booking.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('booking.tenantId = :tenantId', { tenantId: tenant.id })
        .andWhere("booking.status IN ('quote_requested', 'quote_sent')")
        .groupBy('booking.status')
        .getRawMany<{ status: string; count: string }>(),
      tenantScope(manager, Resource, tenant.id).find({
        where: { active: true },
        order: { name: 'ASC' },
      }),
    ]);

    const countOf = (
      day: LocalDate,
      status: string,
      filter: { resourceId?: string; mode?: string } = {},
    ) =>
      counts
        .filter(
          (row) =>
            row.date === day &&
            row.status === status &&
            (filter.resourceId === undefined ||
              row.resourceId === filter.resourceId) &&
            (filter.mode === undefined || row.mode === filter.mode),
        )
        .reduce((total, row) => total + Number(row.count), 0);

    const resourceDays: ResourceDay[] = [];
    for (const resource of resources) {
      // Load the range once per resource, with room for different time zones.
      const input = await this.availabilityService.buildInput(
        manager,
        tenant,
        resource,
        { durationMinutes: 1 },
        { from: addDays(date, -2), days: days + 4, now, clientRules: false },
      );
      resourceDays.push({
        resourceId: resource.id,
        resourceName: resource.name,
        bookings: countOf(date, 'confirmed', {
          resourceId: resource.id,
          mode: 'slot',
        }),
        open: openWindows(input),
        busy: input.busy,
      });
    }

    const pendingQuotes = quotes.reduce(
      (total, row) => total + Number(row.count),
      0,
    );
    const quotesToPrice = Number(
      quotes.find((row) => row.status === 'quote_requested')?.count ?? 0,
    );
    const forDay = (day: LocalDate) =>
      computeStats(
        { start: midnight(day), end: midnight(addDays(day, 1)) },
        resourceDays,
        {
          confirmed: countOf(day, 'confirmed'),
          cancellations: countOf(day, 'cancelled'),
          ordersDue: countOf(day, 'confirmed', { mode: 'order' }),
          pendingQuotes,
          quotesToPrice,
        },
      );
    const stats = forDay(date);
    if (includeWeek) {
      stats.week = Array.from({ length: days }, (_, index) => {
        const day = addDays(date, index);
        const { bookedMinutes, scheduledMinutes, ordersDue } =
          index === 0 ? stats : forDay(day);
        return { date: day, bookedMinutes, scheduledMinutes, ordersDue };
      });
    }
    return stats;
  }

  /** The cached text, or a new one. `null` whenever there is no text worth showing. */
  private async narrative(
    tenantId: string,
    date: LocalDate,
    input: NarrativeInput,
    locale: SupportedLocale,
  ): Promise<string | null> {
    const key = cacheKey(tenantId, date, locale);
    const figures = JSON.stringify(input);
    const cached = await this.cache.get<CachedNarrative>(key);
    if (cached?.figures === figures) {
      return cached.narrative;
    }

    const narrative = await this.generate(tenantId, input, locale);
    await this.cache.set<CachedNarrative>(
      key,
      { figures, narrative },
      narrative === null ? NARRATIVE_FAILURE_TTL_MS : NARRATIVE_TTL_MS,
    );
    return narrative;
  }

  private async generate(
    tenantId: string,
    input: NarrativeInput,
    locale: SupportedLocale,
  ): Promise<string | null> {
    try {
      const { summary } = await this.aiService.generateJson({
        tenantId,
        purpose: 'dashboard-summary',
        ...buildNarrativePrompt(input, locale),
        schema: narrativeSchema,
      });
      // A text that cites a number it was not given is not shown at all.
      return isFaithfulNarrative(summary, input) ? summary : null;
    } catch (error) {
      if (error instanceof AiError) {
        return null;
      }
      throw error;
    }
  }
}
