import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { localDateOf, MINUTE_MS } from '../../common/time/zoned-time.js';
import { isSlotAvailable } from '../availability/availability.engine.js';
import { AvailabilityService } from '../availability/availability.service.js';
import { DashboardService } from '../dashboard/dashboard.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { Resource } from '../resources/resource.entity.js';
import { ResourceService, Service } from '../services/service.entity.js';
import { Membership } from '../tenants/membership.entity.js';
import { isStaff, type TenantContext } from '../tenants/tenant-context.js';
import { isPgError, TenantsService } from '../tenants/tenants.service.js';
import { User } from '../users/user.entity.js';
import { Booking } from './booking.entity.js';
import type {
  BookingResponse,
  CreateBookingDto,
  ListBookingsQuery,
  RescheduleBookingDto,
} from './bookings.schemas.js';

/** SQLSTATE of a violated exclusion constraint: `booking_no_overlap`. */
const EXCLUSION_VIOLATION = '23P01';
const LIST_LIMIT = 500;

@Injectable()
export class BookingsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly availabilityService: AvailabilityService,
    private readonly tenantsService: TenantsService,
    private readonly notificationsService: NotificationsService,
    private readonly dashboardService: DashboardService,
  ) {}

  /** Staff see every booking of the tenant; everyone else only their own. */
  async list(
    context: TenantContext,
    query: ListBookingsQuery = {},
  ): Promise<BookingResponse[]> {
    const builder = this.detailed(this.dataSource.manager, context)
      .orderBy('booking.startsAt', 'ASC')
      .limit(LIST_LIMIT);
    if (query.from) {
      builder.andWhere('booking.endsAt > :from', { from: query.from });
    }
    if (query.to) {
      builder.andWhere('booking.startsAt < :to', { to: query.to });
    }
    if (query.status) {
      builder.andWhere('booking.status = :status', { status: query.status });
    }
    if (query.resourceId) {
      builder.andWhere('booking.resourceId = :resourceId', {
        resourceId: query.resourceId,
      });
    }
    return (await builder.getRawMany<DetailedRow>()).map(toBookingResponse);
  }

  async get(context: TenantContext, id: string): Promise<BookingResponse> {
    const row = await this.detailed(this.dataSource.manager, context)
      .andWhere('booking.id = :id', { id })
      .getRawOne<DetailedRow>();
    if (!row) {
      throw AppError.notFound('booking.notFound');
    }
    return toBookingResponse(row);
  }

  async create(
    context: TenantContext,
    input: CreateBookingDto,
  ): Promise<BookingResponse> {
    const { tenant } = context;
    const clientId = isStaff(context)
      ? (input.clientId ?? context.userId)
      : context.userId;

    const bookingId = await this.guardOverlap(
      this.dataSource.transaction(async (manager) => {
        const { service, resource } = await this.loadBookable(
          manager,
          context,
          input.serviceId,
          input.resourceId,
        );
        if (clientId === context.userId) {
          await this.tenantsService.ensureClient(manager, tenant.id, clientId);
        } else if (
          !(await tenantScope(manager, Membership, tenant.id).exists({
            userId: clientId,
          }))
        ) {
          throw AppError.unprocessable('booking.clientNotFound');
        }
        await this.assertSlotFree(
          manager,
          context,
          resource,
          service,
          input.startsAt,
        );

        const booking = await tenantScope(manager, Booking, tenant.id).create({
          mode: 'slot',
          resourceId: resource.id,
          serviceId: service.id,
          clientId,
          startsAt: input.startsAt,
          endsAt: new Date(
            input.startsAt.getTime() + slotDuration(service) * MINUTE_MS,
          ),
          // Copied, so later changes to the service do not rewrite history.
          priceCents: service.priceCents,
          currency: service.currency,
        });
        await this.notificationsService.enqueue(
          manager,
          booking,
          'booking_confirmed',
        );
        return booking.id;
      }),
    );
    this.notificationsService.dispatchSoon();
    await this.dashboardService.invalidate(tenant, [input.startsAt]);
    return this.get({ ...context, role: context.role ?? 'client' }, bookingId);
  }

  async reschedule(
    context: TenantContext,
    id: string,
    input: RescheduleBookingDto,
  ): Promise<BookingResponse> {
    const previousStart = await this.guardOverlap(
      this.dataSource.transaction(async (manager) => {
        const booking = await this.loadChangeable(manager, context, id);
        const { service, resource } = await this.loadBookable(
          manager,
          context,
          booking.serviceId,
          input.resourceId ?? booking.resourceId ?? '',
        );
        await this.assertSlotFree(
          manager,
          context,
          resource,
          service,
          input.startsAt,
          booking.id,
        );

        const startsAt = input.startsAt;
        const endsAt = new Date(
          startsAt.getTime() + slotDuration(service) * MINUTE_MS,
        );
        await tenantScope(manager, Booking, context.tenant.id).update(
          { id: booking.id },
          { resourceId: resource.id, startsAt, endsAt },
        );
        await this.notificationsService.enqueue(
          manager,
          {
            id: booking.id,
            tenantId: booking.tenantId,
            clientId: booking.clientId,
            startsAt,
          },
          'booking_rescheduled',
        );
        return booking.startsAt;
      }),
    );
    this.notificationsService.dispatchSoon();
    await this.dashboardService.invalidate(context.tenant, [
      previousStart,
      input.startsAt,
    ]);
    return this.get(context, id);
  }

  async cancel(context: TenantContext, id: string): Promise<BookingResponse> {
    const startsAt = await this.dataSource.transaction(async (manager) => {
      const booking = await this.loadChangeable(manager, context, id);
      await tenantScope(manager, Booking, context.tenant.id).update(
        { id: booking.id },
        { status: 'cancelled', cancelledAt: new Date() },
      );
      await this.notificationsService.enqueue(
        manager,
        booking,
        'booking_cancelled',
      );
      return booking.startsAt;
    });
    this.notificationsService.dispatchSoon();
    await this.dashboardService.invalidate(context.tenant, [startsAt]);
    return this.get(context, id);
  }

  /**
   * A booking the caller may still change: theirs (or any, for staff),
   * confirmed, not started, and for clients outside the notice period.
   * Locked for the rest of the transaction.
   */
  private async loadChangeable(
    manager: EntityManager,
    context: TenantContext,
    id: string,
  ): Promise<Booking> {
    const [booking] = await tenantScope(
      manager,
      Booking,
      context.tenant.id,
    ).find({
      where: { id, ...(!isStaff(context) && { clientId: context.userId }) },
      lock: { mode: 'pessimistic_write' },
    });
    if (!booking) {
      throw AppError.notFound('booking.notFound');
    }
    if (booking.status === 'cancelled') {
      throw AppError.conflict('booking.alreadyCancelled');
    }
    const untilStart = booking.startsAt.getTime() - Date.now();
    if (untilStart <= 0) {
      throw AppError.conflict('booking.alreadyStarted');
    }
    const notice = context.tenant.minBookingNoticeMinutes;
    if (!isStaff(context) && untilStart < notice * MINUTE_MS) {
      throw AppError.unprocessable('booking.changeTooLate', {
        minutes: notice,
      });
    }
    return booking;
  }

  /** The service and resource of a booking, both active, and the resource offering the service. */
  private async loadBookable(
    manager: EntityManager,
    context: TenantContext,
    serviceId: string,
    resourceId: string,
  ): Promise<{ service: Service; resource: Resource }> {
    const tenantId = context.tenant.id;
    const service = await tenantScope(manager, Service, tenantId).findOne({
      id: serviceId,
    });
    if (!service) {
      throw AppError.notFound('service.notFound');
    }
    if (!service.active) {
      throw AppError.unprocessable('booking.serviceInactive');
    }
    const resource = await tenantScope(manager, Resource, tenantId).findOne({
      id: resourceId,
    });
    if (!resource) {
      throw AppError.notFound('resource.notFound');
    }
    if (!resource.active) {
      throw AppError.unprocessable('booking.resourceInactive');
    }
    const eligible = await tenantScope(
      manager,
      ResourceService,
      tenantId,
    ).exists({
      serviceId,
      resourceId,
    });
    if (!eligible) {
      throw AppError.unprocessable('booking.resourceNotEligible');
    }
    return { service, resource };
  }

  /**
   * Checks the requested start against the same engine that answers the
   * availability query: inside working hours, on the slot grid, clear of
   * exceptions and bookings, and (for clients) within the booking rules.
   * This gives precise errors; the exclusion constraint settles races.
   */
  private async assertSlotFree(
    manager: EntityManager,
    context: TenantContext,
    resource: Resource,
    service: Service,
    startsAt: Date,
    ignoreBookingId?: string,
  ): Promise<void> {
    const { tenant } = context;
    const now = new Date();
    const clientRules = !isStaff(context);
    if (clientRules) {
      const ahead = startsAt.getTime() - now.getTime();
      if (ahead < tenant.minBookingNoticeMinutes * MINUTE_MS) {
        throw AppError.unprocessable('booking.tooSoon', {
          minutes: tenant.minBookingNoticeMinutes,
        });
      }
      if (ahead > tenant.maxBookingAdvanceDays * 1440 * MINUTE_MS) {
        throw AppError.unprocessable('booking.tooFar', {
          days: tenant.maxBookingAdvanceDays,
        });
      }
    }
    const input = await this.availabilityService.buildInput(
      manager,
      tenant,
      resource,
      service,
      {
        from: localDateOf(
          startsAt.getTime(),
          AvailabilityService.timeZoneOf(tenant, resource),
        ),
        days: 1,
        now,
        clientRules,
        ignoreBookingId,
      },
    );
    if (!isSlotAvailable(input, startsAt.getTime())) {
      throw AppError.conflict('booking.slotUnavailable');
    }
  }

  /** Two requests for one slot can both pass the check above; the database lets one through. */
  private async guardOverlap<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      if (isPgError(error, EXCLUSION_VIOLATION)) {
        throw AppError.conflict('booking.slotUnavailable');
      }
      throw error;
    }
  }

  /** Bookings the caller may see, joined with what a list or a detail page shows. */
  private detailed(manager: EntityManager, context: TenantContext) {
    const builder = manager
      .createQueryBuilder(Booking, 'booking')
      .innerJoin(
        Service,
        'service',
        'service.tenantId = booking.tenantId AND service.id = booking.serviceId',
      )
      .innerJoin(
        Resource,
        'resource',
        'resource.tenantId = booking.tenantId AND resource.id = booking.resourceId',
      )
      .innerJoin(User, 'client', 'client.id = booking.clientId')
      .where('booking.tenantId = :tenantId', { tenantId: context.tenant.id })
      .select([
        'booking.id AS id',
        'booking.status AS status',
        'booking.startsAt AS "startsAt"',
        'booking.endsAt AS "endsAt"',
        'booking.cancelledAt AS "cancelledAt"',
        `COALESCE(resource.timezone, :tenantTimezone) AS timezone`,
        'service.id AS "serviceId"',
        'service.name AS "serviceName"',
        'service.durationMinutes AS "durationMinutes"',
        'service.priceCents AS "priceCents"',
        'service.currency AS currency',
        'resource.id AS "resourceId"',
        'resource.name AS "resourceName"',
        'client.id AS "clientId"',
        'client.name AS "clientName"',
        'client.email AS "clientEmail"',
      ])
      .setParameter('tenantTimezone', context.tenant.timezone);
    if (!isStaff(context)) {
      builder.andWhere('booking.clientId = :viewerId', {
        viewerId: context.userId,
      });
    }
    return builder;
  }
}

/** The length of a slot of a service. Only slot services are booked here. */
function slotDuration(service: Service): number {
  if (service.durationMinutes === null) {
    throw new Error(
      `Service ${service.id} has no duration to book a slot with`,
    );
  }
  return service.durationMinutes;
}

interface DetailedRow {
  id: string;
  status: BookingResponse['status'];
  startsAt: Date;
  endsAt: Date;
  cancelledAt: Date | null;
  timezone: string;
  serviceId: string;
  serviceName: string;
  durationMinutes: number;
  priceCents: number;
  currency: string;
  resourceId: string;
  resourceName: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
}

const toBookingResponse = (row: DetailedRow): BookingResponse => ({
  id: row.id,
  status: row.status,
  startsAt: new Date(row.startsAt).toISOString(),
  endsAt: new Date(row.endsAt).toISOString(),
  timezone: row.timezone,
  cancelledAt: row.cancelledAt ? new Date(row.cancelledAt).toISOString() : null,
  service: {
    id: row.serviceId,
    name: row.serviceName,
    durationMinutes: row.durationMinutes,
    priceCents: row.priceCents,
    currency: row.currency.trim(),
  },
  resource: { id: row.resourceId, name: row.resourceName },
  client: { id: row.clientId, name: row.clientName, email: row.clientEmail },
});
