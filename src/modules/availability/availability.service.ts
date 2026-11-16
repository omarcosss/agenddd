import { Injectable } from '@nestjs/common';
import { DataSource, In, IsNull, type EntityManager } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import {
  DAY_MS,
  MINUTE_MS,
  type LocalDate,
} from '../../common/time/zoned-time.js';
import {
  AvailabilityException,
  WorkingHours,
} from '../agenda/agenda.entities.js';
import { Booking } from '../bookings/booking.entity.js';
import { Resource } from '../resources/resource.entity.js';
import { ResourceService, Service } from '../services/service.entity.js';
import { isStaff, type TenantContext } from '../tenants/tenant-context.js';
import type { Tenant } from '../tenants/tenant.entity.js';
import {
  computeSlots,
  rangeOf,
  type AvailabilityInput,
  type Schedule,
} from './availability.engine.js';
import { computeOrderDates, daysBetween } from './order-dates.js';
import type {
  AvailabilityQuery,
  AvailabilityResponse,
  OrderDatesQuery,
  OrderDatesResponse,
} from './availability.schemas.js';

export interface BuildInputOptions {
  from: LocalDate;
  days: number;
  now: Date;
  /** Apply the tenant's minimum notice and booking horizon (clients); staff are only kept out of the past. */
  clientRules: boolean;
  /** A booking being rescheduled does not block its own new slot. */
  ignoreBookingId?: string;
}

/** Loads what the availability engine needs, and nothing more, from the database. */
@Injectable()
export class AvailabilityService {
  constructor(private readonly dataSource: DataSource) {}

  /** The zone a resource's hours are written in. */
  static timeZoneOf(tenant: Tenant, resource: Resource): string {
    return resource.timezone ?? tenant.timezone;
  }

  async buildInput(
    manager: EntityManager,
    tenant: Tenant,
    resource: Resource,
    service: Pick<Service, 'durationMinutes'>,
    options: BuildInputOptions,
  ): Promise<AvailabilityInput> {
    const timeZone = AvailabilityService.timeZoneOf(tenant, resource);
    const range = rangeOf({ timeZone, from: options.from, days: options.days });
    const period = { start: new Date(range.start), end: new Date(range.end) };
    const overlapsRange = `tstzrange(:start::timestamptz, :end::timestamptz, '[)')`;

    const own = await this.loadSchedule(
      manager,
      tenant,
      resource.id,
      timeZone,
      period,
    );
    const business = await this.loadSchedule(
      manager,
      tenant,
      null,
      tenant.timezone,
      period,
    );

    // Served by the GiST index behind `booking_no_overlap` (RNF01).
    const bookings = manager
      .createQueryBuilder(Booking, 'booking')
      .where('booking.tenantId = :tenantId', { tenantId: tenant.id })
      .andWhere('booking.resourceId = :resourceId', { resourceId: resource.id })
      .andWhere(`booking.status = 'confirmed'`)
      .andWhere(`"booking"."period" && ${overlapsRange}`, period);
    if (options.ignoreBookingId) {
      bookings.andWhere('booking.id <> :ignored', {
        ignored: options.ignoreBookingId,
      });
    }

    const now = options.now.getTime();
    return {
      timeZone,
      from: options.from,
      days: options.days,
      workingHours: own.workingHours,
      exceptions: own.exceptions,
      business,
      usesBusinessHours: resource.usesBusinessHours,
      // Only slots have a period: orders never match the overlap above.
      busy: (await bookings.getMany()).flatMap((booking) =>
        booking.endsAt
          ? [
              {
                start: booking.startsAt.getTime(),
                end: booking.endsAt.getTime(),
              },
            ]
          : [],
      ),
      // A service without a duration (an order) has no slots.
      durationMinutes: service.durationMinutes ?? 0,
      slotIntervalMinutes: tenant.slotIntervalMinutes,
      notBefore: options.clientRules
        ? now + tenant.minBookingNoticeMinutes * MINUTE_MS
        : now,
      notAfter: options.clientRules
        ? now + tenant.maxBookingAdvanceDays * DAY_MS
        : undefined,
    };
  }

  /**
   * The weekly hours of a resource, or of the establishment when
   * `resourceId` is `null`, and its exceptions that touch `period`. The
   * establishment's are loaded a day wider on each side: its days may not
   * line up with a resource's in another zone.
   */
  async loadSchedule(
    manager: EntityManager,
    tenant: Tenant,
    resourceId: string | null,
    timeZone: string,
    period: { start: Date; end: Date },
  ): Promise<Schedule> {
    const owner = resourceId ?? IsNull();
    const workingHours = await tenantScope(
      manager,
      WorkingHours,
      tenant.id,
    ).find({ where: { resourceId: owner } });
    const margin = resourceId === null ? DAY_MS : 0;
    const exceptions = manager
      .createQueryBuilder(AvailabilityException, 'exception')
      .where('exception.tenantId = :tenantId', { tenantId: tenant.id })
      .andWhere(
        `"exception"."period" && tstzrange(:start::timestamptz, :end::timestamptz, '[)')`,
        {
          start: new Date(period.start.getTime() - margin),
          end: new Date(period.end.getTime() + margin),
        },
      );
    if (resourceId === null) {
      exceptions.andWhere('exception.resourceId IS NULL');
    } else {
      exceptions.andWhere('exception.resourceId = :resourceId', {
        resourceId,
      });
    }
    return {
      timeZone,
      workingHours,
      exceptions: (await exceptions.getMany()).map((exception) => ({
        type: exception.type,
        start: exception.startsAt.getTime(),
        end: exception.endsAt.getTime(),
      })),
    };
  }

  /**
   * When an order may be picked up: after the production time and the
   * minimum notice, and within the booking horizon, for clients; staff are
   * only kept out of the past.
   */
  static orderWindow(
    tenant: Tenant,
    service: Pick<Service, 'productionTimeMinutes'>,
    clientRules: boolean,
    now: Date,
  ): { notBefore: number; notAfter?: number } {
    const instant = now.getTime();
    if (!clientRules) {
      return { notBefore: instant };
    }
    const lead = Math.max(
      service.productionTimeMinutes,
      tenant.minBookingNoticeMinutes,
    );
    return {
      notBefore: instant + lead * MINUTE_MS,
      notAfter: instant + tenant.maxBookingAdvanceDays * DAY_MS,
    };
  }

  /** Confirmed orders per local day of the tenant, in `period`. */
  async confirmedOrdersPerDay(
    manager: EntityManager,
    tenant: Tenant,
    period: { start: Date; end: Date },
  ): Promise<Map<LocalDate, number>> {
    const rows: { day: string; count: string }[] = await manager.query(
      `SELECT to_char("starts_at" AT TIME ZONE $2, 'YYYY-MM-DD') AS "day", count(*) AS "count"
         FROM "booking"
        WHERE "tenant_id" = $1 AND "mode" = 'order' AND "status" = 'confirmed'
          AND "starts_at" >= $3 AND "starts_at" < $4
        GROUP BY 1`,
      [tenant.id, tenant.timezone, period.start, period.end],
    );
    return new Map(rows.map((row) => [row.day, Number(row.count)]));
  }

  /** Days and pickup times of an order service (RF19). */
  async orderDates(
    context: TenantContext,
    query: OrderDatesQuery,
  ): Promise<OrderDatesResponse> {
    const { manager } = this.dataSource;
    const { tenant } = context;
    const service = await tenantScope(manager, Service, tenant.id).findOne({
      id: query.serviceId,
    });
    if (!service || (!service.active && !isStaff(context))) {
      throw AppError.notFound('service.notFound');
    }
    if (service.schedulingMode !== 'order') {
      throw AppError.unprocessable('service.notOrder');
    }
    const days = daysBetween(query.from, query.to);
    const range = rangeOf({
      timeZone: tenant.timezone,
      from: query.from,
      days,
    });
    const period = { start: new Date(range.start), end: new Date(range.end) };
    const dates = computeOrderDates({
      business: await this.loadSchedule(
        manager,
        tenant,
        null,
        tenant.timezone,
        period,
      ),
      from: query.from,
      to: query.to,
      slotIntervalMinutes: tenant.slotIntervalMinutes,
      capacity: tenant.orderDailyCapacity,
      confirmedPerDay: await this.confirmedOrdersPerDay(
        manager,
        tenant,
        period,
      ),
      ...AvailabilityService.orderWindow(
        tenant,
        service,
        !isStaff(context),
        new Date(),
      ),
    });
    return {
      serviceId: service.id,
      timezone: tenant.timezone,
      dates: dates.map((day) => ({
        date: day.date,
        remaining: day.remaining,
        pickupTimes: day.pickupTimes.map((time) =>
          new Date(time).toISOString(),
        ),
      })),
    };
  }

  /** Free slots of a service, per eligible resource (RF05). */
  async query(
    context: TenantContext,
    query: AvailabilityQuery,
  ): Promise<AvailabilityResponse> {
    const { manager } = this.dataSource;
    const { tenant } = context;

    const service = await tenantScope(manager, Service, tenant.id).findOne({
      id: query.serviceId,
    });
    if (!service || (!service.active && !isStaff(context))) {
      throw AppError.notFound('service.notFound');
    }
    const links = await tenantScope(manager, ResourceService, tenant.id).find({
      where: { serviceId: service.id },
    });
    const eligible = links.map((link) => link.resourceId);
    if (query.resourceId && !eligible.includes(query.resourceId)) {
      throw AppError.unprocessable('booking.resourceNotEligible');
    }
    const resources = await tenantScope(manager, Resource, tenant.id).find({
      where: {
        id: In(query.resourceId ? [query.resourceId] : eligible),
        active: true,
      },
      order: { name: 'ASC' },
    });

    const now = new Date();
    const result: AvailabilityResponse = {
      serviceId: service.id,
      date: query.date,
      days: query.days,
      resources: [],
    };
    for (const resource of resources) {
      const input = await this.buildInput(manager, tenant, resource, service, {
        from: query.date,
        days: query.days,
        now,
        clientRules: !isStaff(context),
      });
      result.resources.push({
        resourceId: resource.id,
        resourceName: resource.name,
        timezone: input.timeZone,
        slots: computeSlots(input).map((slot) => ({
          startsAt: new Date(slot.start).toISOString(),
          endsAt: new Date(slot.end).toISOString(),
        })),
      });
    }
    return result;
  }
}
