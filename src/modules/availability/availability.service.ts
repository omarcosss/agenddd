import { Injectable } from '@nestjs/common';
import { DataSource, In, type EntityManager } from 'typeorm';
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
} from './availability.engine.js';
import type {
  AvailabilityQuery,
  AvailabilityResponse,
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

    const workingHours = await tenantScope(
      manager,
      WorkingHours,
      tenant.id,
    ).find({
      where: { resourceId: resource.id },
    });

    const exceptions = await manager
      .createQueryBuilder(AvailabilityException, 'exception')
      .where('exception.tenantId = :tenantId', { tenantId: tenant.id })
      .andWhere('exception.resourceId = :resourceId', {
        resourceId: resource.id,
      })
      .andWhere(`"exception"."period" && ${overlapsRange}`, period)
      .getMany();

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
      workingHours,
      exceptions: exceptions.map((exception) => ({
        type: exception.type,
        start: exception.startsAt.getTime(),
        end: exception.endsAt.getTime(),
      })),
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
