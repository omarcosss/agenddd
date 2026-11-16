import { CACHE_MANAGER, type Cache } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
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
    const stats = await this.stats(tenant, date, now);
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
  ): Promise<DashboardStats> {
    const { manager } = this.dataSource;
    const day = {
      start: zonedTimeToInstant(date, 0, tenant.timezone),
      end: zonedTimeToInstant(addDays(date, 1), 0, tenant.timezone),
    };

    const counts = await manager
      .createQueryBuilder(Booking, 'booking')
      .select('booking.resourceId', 'resourceId')
      .addSelect('booking.status', 'status')
      .addSelect('booking.mode', 'mode')
      .addSelect('COUNT(*)', 'count')
      .where('booking.tenantId = :tenantId', { tenantId: tenant.id })
      .andWhere('booking.startsAt >= :start AND booking.startsAt < :end', {
        start: new Date(day.start),
        end: new Date(day.end),
      })
      .groupBy('booking.resourceId')
      .addGroupBy('booking.status')
      .addGroupBy('booking.mode')
      .getRawMany<{
        resourceId: string | null;
        status: string;
        mode: string;
        count: string;
      }>();
    const countOf = (
      status: string,
      filter: { resourceId?: string; mode?: string } = {},
    ) =>
      counts
        .filter(
          (row) =>
            row.status === status &&
            (filter.resourceId === undefined ||
              row.resourceId === filter.resourceId) &&
            (filter.mode === undefined || row.mode === filter.mode),
        )
        .reduce((total, row) => total + Number(row.count), 0);
    const pendingQuotes = await tenantScope(manager, Booking, tenant.id).count({
      status: In(['quote_requested', 'quote_sent']),
    });

    const resources = await tenantScope(manager, Resource, tenant.id).find({
      where: { active: true },
      order: { name: 'ASC' },
    });
    const days: ResourceDay[] = [];
    for (const resource of resources) {
      // A resource may keep its hours in another zone: load a day on each side, then clip.
      const input = await this.availabilityService.buildInput(
        manager,
        tenant,
        resource,
        { durationMinutes: 1 },
        { from: addDays(date, -1), days: 3, now, clientRules: false },
      );
      days.push({
        resourceId: resource.id,
        resourceName: resource.name,
        bookings: countOf('confirmed', { resourceId: resource.id }),
        open: openWindows(input),
        busy: input.busy,
      });
    }
    return computeStats(day, days, {
      confirmed: countOf('confirmed'),
      cancellations: countOf('cancelled'),
      ordersDue: countOf('confirmed', { mode: 'order' }),
      pendingQuotes,
    });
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
