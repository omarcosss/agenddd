import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { DataSource, type EntityManager } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { idSchema } from '../../common/validation/schemas.js';
import {
  addDays,
  DAY_MS,
  localDateOf,
  MINUTE_MS,
  zonedTimeToInstant,
} from '../../common/time/zoned-time.js';
import type { Env } from '../../config/env.js';
import { isSlotAvailable } from '../availability/availability.engine.js';
import { AvailabilityService } from '../availability/availability.service.js';
import { computeOrderDates } from '../availability/order-dates.js';
import { DashboardService } from '../dashboard/dashboard.service.js';
import type { NotificationKind } from '../notifications/notification.entity.js';
import {
  NotificationsService,
  type NotifiableBooking,
} from '../notifications/notifications.service.js';
import { Resource } from '../resources/resource.entity.js';
import { ResourceService, Service } from '../services/service.entity.js';
import { Membership } from '../tenants/membership.entity.js';
import { isStaff, type TenantContext } from '../tenants/tenant-context.js';
import type { Tenant } from '../tenants/tenant.entity.js';
import { isPgError, TenantsService } from '../tenants/tenants.service.js';
import { User } from '../users/user.entity.js';
import { Booking } from './booking.entity.js';
import type {
  BookingResponse,
  BookingStatus,
  CancelBookingDto,
  CreateBookingDto,
  DeclineDto,
  ListBookingsQuery,
  RescheduleBookingDto,
  SendQuoteDto,
} from './bookings.schemas.js';
import {
  compressQuoteImage,
  MAX_QUOTE_IMAGE_BYTES,
  MAX_QUOTE_IMAGES,
} from './quote-images.js';

/** SQLSTATE of a violated exclusion constraint: `booking_no_overlap`. */
const EXCLUSION_VIOLATION = '23P01';
const LIST_LIMIT = 500;
const EXPIRY_BATCH = 100;

/** The local days a transaction changed, to refresh their figures once it commits. */
interface Changed {
  tenant: Tenant;
  days: Date[];
}

type Placement = Pick<Booking, 'mode' | 'resourceId' | 'startsAt' | 'endsAt'>;

/**
 * Bookings of both kinds (RF06, RF20): a slot of a resource, held by the
 * exclusion constraint, or an order for a date, held by the day's capacity
 * under an advisory lock. A service on a quote starts as a request that
 * holds nothing; the staff send a price, and accepting it takes the slot or
 * the place in the day, checked again at that moment.
 */
@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);
  private readonly workerEnabled: boolean;

  constructor(
    private readonly dataSource: DataSource,
    private readonly availabilityService: AvailabilityService,
    private readonly tenantsService: TenantsService,
    private readonly notificationsService: NotificationsService,
    private readonly dashboardService: DashboardService,
    config: ConfigService<Env, true>,
  ) {
    this.workerEnabled = config.get('NOTIFICATIONS_WORKER_ENABLED', {
      infer: true,
    });
  }

  /** Staff see every booking of the tenant; everyone else only their own. */
  async list(
    context: TenantContext,
    query: ListBookingsQuery = {},
  ): Promise<BookingResponse[]> {
    const builder = this.detailed(this.dataSource.manager, context)
      .orderBy('booking.startsAt', query.order === 'desc' ? 'DESC' : 'ASC')
      .limit(LIST_LIMIT);
    if (query.from) {
      builder.andWhere('COALESCE(booking.endsAt, booking.startsAt) > :from', {
        from: query.from,
      });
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
    if (query.clientId) {
      builder.andWhere('booking.clientId = :clientId', {
        clientId: query.clientId,
      });
    }
    if (query.q) {
      if (idSchema.safeParse(query.q).success) {
        builder.andWhere('booking.id = :bookingId', { bookingId: query.q });
      } else {
        const literal = query.q.replace(/[!%_]/g, '!$&');
        builder.andWhere(
          `(CAST(booking.id AS text) LIKE :prefix ESCAPE '!'
            OR client.name ILIKE :name ESCAPE '!'
            OR service.name ILIKE :name ESCAPE '!')`,
          { prefix: `${literal.toLowerCase()}%`, name: `%${literal}%` },
        );
      }
    }
    const rows = await builder.getRawMany<DetailedRow>();
    return rows.map((row) => toBookingResponse(row, isStaff(context)));
  }

  async get(context: TenantContext, id: string): Promise<BookingResponse> {
    const row = await this.detailed(this.dataSource.manager, context)
      .andWhere('booking.id = :id', { id })
      .getRawOne<DetailedRow>();
    if (!row) {
      throw AppError.notFound('booking.notFound');
    }
    return toBookingResponse(row, isStaff(context));
  }

  /**
   * A fixed price is confirmed at once, holding the slot or a place in the
   * day; a quote becomes a request that holds nothing yet.
   */
  async create(
    context: TenantContext,
    input: CreateBookingDto,
    {
      quoteDraft = false,
      draftPriceCents,
    }: { quoteDraft?: boolean; draftPriceCents?: number } = {},
    uploads: Buffer[] = [],
  ): Promise<BookingResponse> {
    const { tenant } = context;
    const staff = isStaff(context);
    if (quoteDraft && !staff) throw AppError.forbidden('booking.staffOnly');
    if (quoteDraft && !input.clientId)
      throw AppError.unprocessable('booking.clientNotFound');
    if (uploads.length > MAX_QUOTE_IMAGES) {
      throw AppError.unprocessable('booking.referenceImageLimit');
    }
    const referenceImages: Buffer[] = [];
    for (const upload of uploads) {
      if (upload.length > MAX_QUOTE_IMAGE_BYTES) {
        throw AppError.unprocessable('booking.invalidQuoteImage');
      }
      referenceImages.push(await compressQuoteImage(upload));
    }
    const clientId = staff
      ? (input.clientId ?? context.userId)
      : context.userId;

    // Without a public page the business takes bookings only through its staff.
    if (!staff && !tenant.publicPageEnabled) {
      throw AppError.forbidden('tenant.bookingClosed');
    }

    const bookingId = await this.commit(context, async (manager, changed) => {
      const service = await this.loadService(manager, context, input.serviceId);
      if (clientId === context.userId) {
        await this.tenantsService.ensureClient(manager, tenant.id, clientId);
      } else if (
        !(await tenantScope(manager, Membership, tenant.id).exists({
          userId: clientId,
        }))
      ) {
        throw AppError.unprocessable('booking.clientNotFound');
      }

      const quote = quoteDraft || service.pricingType === 'quote';
      if (referenceImages.length && !quote) {
        throw AppError.unprocessable('booking.referenceImagesOnlyForQuotes');
      }
      const placement = await this.place(manager, context, service, {
        startsAt: input.startsAt,
        resourceId: input.resourceId,
        clientRules: !staff,
        // A request for a quote holds nothing: capacity counts when it is accepted.
        holdsCapacity: !quote,
      });
      const booking = await tenantScope(manager, Booking, tenant.id).create({
        ...placement,
        serviceId: service.id,
        clientId,
        status: quote ? 'quote_requested' : 'confirmed',
        quoteDraft,
        scheduledAt: new Date(),
        // Copied, so later changes to the service do not rewrite history.
        priceCents: quote
          ? quoteDraft
            ? (draftPriceCents ?? null)
            : null
          : service.priceCents,
        currency: service.currency,
        clientNotes: input.clientNotes || null,
        internalNotes: staff ? input.internalNotes || null : null,
        referenceImages,
      });
      if (!quoteDraft) {
        await this.notify(
          manager,
          booking,
          quote ? 'booking_quote_requested' : 'booking_confirmed',
        );
      }
      changed.days.push(booking.startsAt);
      return booking.id;
    });
    return this.get({ ...context, role: context.role ?? 'client' }, bookingId);
  }

  /** Moves a confirmed booking: a slot to another free slot, an order to another pickup time. */
  async reschedule(
    context: TenantContext,
    id: string,
    input: RescheduleBookingDto,
  ): Promise<BookingResponse> {
    const staff = isStaff(context);
    await this.commit(context, async (manager, changed) => {
      const booking = await this.loadChangeable(manager, context, id);
      if (booking.status !== 'confirmed') {
        throw AppError.conflict('booking.notConfirmed');
      }
      const service = await this.loadService(
        manager,
        context,
        booking.serviceId,
        { allowInactive: true },
      );
      const placement = await this.place(manager, context, service, {
        startsAt: input.startsAt,
        resourceId: input.resourceId ?? booking.resourceId,
        clientRules: !staff,
        holdsCapacity: true,
        ignoreBookingId: booking.id,
      });
      await tenantScope(manager, Booking, context.tenant.id).update(
        { id: booking.id },
        { ...placement, scheduledAt: new Date() },
      );
      await this.notify(
        manager,
        { ...notifiable(booking), startsAt: placement.startsAt },
        'booking_rescheduled',
      );
      changed.days.push(booking.startsAt, placement.startsAt);
    });
    return this.get(context, id);
  }

  /**
   * Clients cancel their confirmed bookings outside the notice period, and
   * withdraw their requests for a quote at any time; the staff cancel any.
   */
  async cancel(
    context: TenantContext,
    id: string,
    input: CancelBookingDto,
  ): Promise<BookingResponse> {
    await this.commit(context, async (manager, changed) => {
      const booking = await this.loadChangeable(manager, context, id);
      const actor = await manager.findOneOrFail(User, {
        where: { id: context.userId },
        select: { id: true, name: true },
      });
      await tenantScope(manager, Booking, context.tenant.id).update(
        { id: booking.id },
        {
          status: 'cancelled',
          cancelledAt: new Date(),
          cancelledById: actor.id,
          cancelledByName: actor.name,
          cancellationReason: input.reason || null,
        },
      );
      if (!booking.quoteDraft)
        await this.notify(manager, booking, 'booking_cancelled');
      changed.days.push(booking.startsAt);
    });
    return this.get(context, id);
  }

  async quoteImage(
    context: TenantContext,
    id: string,
    position: number,
  ): Promise<Buffer> {
    const row = await this.detailed(this.dataSource.manager, context)
      .select('"booking"."quote_images"[:position]', 'image')
      .andWhere('booking.id = :id AND booking.quotedAt IS NOT NULL', { id })
      .setParameter('position', position)
      .getRawOne<{ image: Buffer | null }>();
    if (!row?.image) throw AppError.notFound('booking.quoteImageNotFound');
    return row.image;
  }

  async referenceImage(
    context: TenantContext,
    id: string,
    position: number,
  ): Promise<Buffer> {
    const row = await this.detailed(this.dataSource.manager, context)
      .addSelect('"booking"."reference_images"[:position]', 'image')
      .andWhere('booking.id = :id AND booking.quoteDraft = false', { id })
      .setParameter('position', position)
      .getRawOne<{ image: Buffer | null }>();
    if (!row?.image) throw AppError.notFound('booking.referenceImageNotFound');
    return row.image;
  }

  /** Staff: price a request, or replace a quote already sent. */
  async sendQuote(
    context: TenantContext,
    id: string,
    input: SendQuoteDto,
    uploads: Buffer[] = [],
  ): Promise<BookingResponse> {
    const { tenant } = context;
    if (uploads.length > MAX_QUOTE_IMAGES) {
      throw AppError.unprocessable('booking.quoteImageLimit');
    }
    const images: Buffer[] = [];
    for (const upload of uploads) images.push(await compressQuoteImage(upload));
    await this.commit(context, async (manager, changed) => {
      const booking = await this.lock(manager, context, id);
      if (
        booking.status !== 'quote_requested' &&
        booking.status !== 'quote_sent'
      ) {
        throw AppError.conflict('booking.notAwaitingQuote');
      }
      let quoteImages: Buffer[] | undefined;
      if (input.replaceImages || images.length) {
        const existing = input.replaceImages
          ? []
          : ((
              await manager
                .createQueryBuilder(Booking, 'booking')
                .select('booking.quoteImages', 'images')
                .where('booking.id = :id AND booking.tenantId = :tenantId', {
                  id,
                  tenantId: tenant.id,
                })
                .getRawOne<{ images: Buffer[] }>()
            )?.images ?? []);
        if (existing.length + images.length > MAX_QUOTE_IMAGES) {
          throw AppError.unprocessable('booking.quoteImageLimit');
        }
        quoteImages = [...existing, ...images];
      }
      const service = await this.loadService(
        manager,
        context,
        booking.serviceId,
        { allowInactive: true },
      );
      // A new time is checked like a staff booking; capacity waits for the answer.
      const placement: Partial<Placement> = input.startsAt
        ? await this.place(manager, context, service, {
            startsAt: input.startsAt,
            resourceId: booking.resourceId ?? null,
            clientRules: false,
            holdsCapacity: false,
            ignoreBookingId: booking.id,
          })
        : {};
      const now = new Date();
      const validityDays = input.validityDays ?? tenant.quoteValidityDays;
      await tenantScope(manager, Booking, tenant.id).update(
        { id: booking.id },
        {
          ...placement,
          status: 'quote_sent',
          quoteDraft: false,
          priceCents: input.priceCents,
          quoteMessage: input.message || null,
          ...(quoteImages ? { quoteImages } : {}),
          quotedAt: now,
          quoteExpiresAt: new Date(now.getTime() + validityDays * DAY_MS),
        },
      );
      const startsAt = placement.startsAt ?? booking.startsAt;
      await this.notify(
        manager,
        { ...notifiable(booking), startsAt },
        'booking_quote_sent',
      );
      changed.days.push(booking.startsAt, startsAt);
    });
    return this.get(context, id);
  }

  /**
   * The client accepts the quote: the booking is confirmed, and only now
   * takes its slot or its place in the day. Production time, capacity and
   * the slot are checked again in this transaction, and the exclusion
   * constraint settles a race for a slot.
   */
  async acceptQuote(
    context: TenantContext,
    id: string,
  ): Promise<BookingResponse> {
    await this.commit(context, async (manager, changed) => {
      const booking = await this.lock(manager, context, id, { ownOnly: true });
      this.assertOpenQuote(booking);
      const service = await this.loadService(
        manager,
        context,
        booking.serviceId,
        { allowInactive: true },
      );
      await this.place(manager, context, service, {
        startsAt: booking.startsAt,
        resourceId: booking.resourceId ?? null,
        clientRules: true,
        holdsCapacity: true,
        ignoreBookingId: booking.id,
      });
      await tenantScope(manager, Booking, context.tenant.id).update(
        { id: booking.id },
        { status: 'confirmed', scheduledAt: new Date() },
      );
      await this.notify(manager, booking, 'booking_confirmed');
      changed.days.push(booking.startsAt);
    });
    return this.get(context, id);
  }

  /** The client declines the quote they were sent. */
  async declineQuote(
    context: TenantContext,
    id: string,
  ): Promise<BookingResponse> {
    await this.commit(context, async (manager, changed) => {
      const booking = await this.lock(manager, context, id, { ownOnly: true });
      this.assertOpenQuote(booking);
      await this.decline(manager, context, booking, 'client');
      changed.days.push(booking.startsAt);
    });
    return this.get(context, id);
  }

  /** Staff: turn down a request for a quote, with an optional reason. */
  async declineRequest(
    context: TenantContext,
    id: string,
    input: DeclineDto,
  ): Promise<BookingResponse> {
    await this.commit(context, async (manager, changed) => {
      const booking = await this.lock(manager, context, id);
      if (booking.status !== 'quote_requested') {
        throw AppError.conflict('booking.notAwaitingQuote');
      }
      await this.decline(manager, context, booking, 'staff', {
        quoteMessage: input.message || null,
      });
      changed.days.push(booking.startsAt);
    });
    return this.get(context, id);
  }

  @Interval('quotes-expiry', 60_000)
  protected async expireOnSchedule(): Promise<void> {
    if (this.workerEnabled) {
      await this.expireQuotes();
    }
  }

  /**
   * Quotes sent and not answered by `quote_expires_at` expire. Claimed with
   * `FOR UPDATE SKIP LOCKED`, so several instances never expire one twice,
   * and a quote being accepted at that moment is left to that transaction.
   */
  async expireQuotes(now = new Date()): Promise<number> {
    const expired = await this.dataSource.transaction(async (manager) => {
      const result: unknown = await manager.query(
        `UPDATE "booking" SET "status" = 'expired', "updated_at" = now()
          WHERE "id" IN (
                SELECT "id" FROM "booking"
                 WHERE "status" = 'quote_sent' AND "quote_expires_at" <= $1
                 ORDER BY "quote_expires_at"
                 LIMIT $2
                   FOR UPDATE SKIP LOCKED)
          RETURNING "id", "tenant_id" AS "tenantId", "client_id" AS "clientId", "starts_at" AS "startsAt"`,
        [now, EXPIRY_BATCH],
      );
      const rows = rowsOf<NotifiableBooking>(result);
      for (const booking of rows) {
        await this.notificationsService.enqueue(
          manager,
          booking,
          'booking_quote_expired',
        );
      }
      return rows.length;
    });
    if (expired > 0) {
      this.notificationsService.dispatchSoon();
      this.logger.log(`Expired ${expired} quote(s)`);
    }
    return expired;
  }

  // --- Placement -------------------------------------------------------------

  /**
   * Where and when a booking of `service` goes, checked against the same
   * engines that answer the availability and order-date queries.
   *
   * - A slot needs an eligible resource and a free slot.
   * - An order needs an offered pickup time and, when it holds capacity,
   *   room in the day, counted under an advisory lock on (tenant, day), so
   *   that simultaneous orders cannot pass the limit together.
   */
  private async place(
    manager: EntityManager,
    context: TenantContext,
    service: Service,
    request: {
      startsAt: Date;
      resourceId?: string | null;
      clientRules: boolean;
      holdsCapacity: boolean;
      ignoreBookingId?: string;
    },
  ): Promise<Placement> {
    const { startsAt } = request;
    if (service.schedulingMode === 'slot') {
      if (!request.resourceId) {
        throw AppError.unprocessable('booking.resourceRequired');
      }
      const resource = await this.loadResource(
        manager,
        context,
        service,
        request.resourceId,
      );
      await this.assertSlotFree(
        manager,
        context,
        resource,
        service,
        startsAt,
        request.clientRules,
        request.ignoreBookingId,
      );
      return {
        mode: 'slot',
        resourceId: resource.id,
        startsAt,
        endsAt: new Date(
          startsAt.getTime() + (service.durationMinutes ?? 0) * MINUTE_MS,
        ),
      };
    }

    // For order mode, resourceId is optional
    const resource = request.resourceId
      ? await this.loadResource(manager, context, service, request.resourceId)
      : null;
    await this.assertPickupTime(
      manager,
      context,
      service,
      startsAt,
      request.clientRules,
    );
    if (request.holdsCapacity) {
      await this.assertCapacity(
        manager,
        context.tenant,
        startsAt,
        request.ignoreBookingId,
      );
    }
    return {
      mode: 'order',
      resourceId: resource?.id ?? null,
      startsAt,
      endsAt: null,
    };
  }

  /**
   * Checks a slot's start against the engine that answers the availability
   * query: inside the hours, on the grid, clear of exceptions and bookings,
   * and (for clients) within the booking rules. This gives precise errors;
   * the exclusion constraint settles races.
   */
  private async assertSlotFree(
    manager: EntityManager,
    context: TenantContext,
    resource: Resource,
    service: Service,
    startsAt: Date,
    clientRules: boolean,
    ignoreBookingId?: string,
  ): Promise<void> {
    const { tenant } = context;
    const now = new Date();
    if (clientRules) {
      const ahead = startsAt.getTime() - now.getTime();
      if (ahead < tenant.minBookingNoticeMinutes * MINUTE_MS) {
        throw AppError.unprocessable('booking.tooSoon', {
          minutes: tenant.minBookingNoticeMinutes,
        });
      }
      if (ahead > tenant.maxBookingAdvanceDays * DAY_MS) {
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

  /**
   * An order's pickup time: after the production time and the minimum
   * notice (for clients), and one of the times `GET order-dates` offers.
   */
  private async assertPickupTime(
    manager: EntityManager,
    context: TenantContext,
    service: Service,
    startsAt: Date,
    clientRules: boolean,
  ): Promise<void> {
    const { tenant } = context;
    const now = new Date();
    const window = AvailabilityService.orderWindow(
      tenant,
      service,
      clientRules,
      now,
    );
    const instant = startsAt.getTime();
    if (instant < window.notBefore) {
      if (!clientRules) {
        throw AppError.conflict('booking.alreadyStarted');
      }
      const leadMinutes = (window.notBefore - now.getTime()) / MINUTE_MS;
      throw AppError.unprocessable('booking.orderTooSoon', {
        hours: Math.ceil(leadMinutes / 60),
      });
    }
    if (window.notAfter !== undefined && instant > window.notAfter) {
      throw AppError.unprocessable('booking.tooFar', {
        days: tenant.maxBookingAdvanceDays,
      });
    }
    const day = localDateOf(instant, tenant.timezone);
    const [offered] = computeOrderDates({
      business: await this.availabilityService.loadSchedule(
        manager,
        tenant,
        null,
        tenant.timezone,
        dayPeriod(tenant, day),
      ),
      from: day,
      to: day,
      slotIntervalMinutes: tenant.slotIntervalMinutes,
      capacity: null,
      confirmedPerDay: new Map(),
      ...window,
    });
    if (!offered?.pickupTimes.includes(instant)) {
      throw AppError.conflict('booking.pickupUnavailable');
    }
  }

  /**
   * Room for one more confirmed order on the local day of `startsAt`. The
   * lock lasts until the transaction ends, so counting and the write that
   * follows happen as one step for that day.
   */
  private async assertCapacity(
    manager: EntityManager,
    tenant: Tenant,
    startsAt: Date,
    ignoreBookingId?: string,
  ): Promise<void> {
    if (tenant.orderDailyCapacity === null) {
      return;
    }
    const day = localDateOf(startsAt.getTime(), tenant.timezone);
    await manager.query(
      'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
      [tenant.id, day],
    );
    const period = dayPeriod(tenant, day);
    const [row] = rowsOf<{ count: string }>(
      await manager.query(
        `SELECT count(*) AS "count" FROM "booking"
          WHERE "tenant_id" = $1 AND "mode" = 'order' AND "status" = 'confirmed'
            AND "starts_at" >= $2 AND "starts_at" < $3
            AND "id" IS DISTINCT FROM $4`,
        [tenant.id, period.start, period.end, ignoreBookingId ?? null],
      ),
    );
    if (Number(row?.count ?? 0) >= tenant.orderDailyCapacity) {
      throw AppError.conflict('booking.dayFull');
    }
  }

  // --- Loading ---------------------------------------------------------------

  private async loadService(
    manager: EntityManager,
    context: TenantContext,
    serviceId: string,
    { allowInactive = false } = {},
  ): Promise<Service> {
    const service = await tenantScope(
      manager,
      Service,
      context.tenant.id,
    ).findOne({ id: serviceId });
    if (!service) {
      throw AppError.notFound('service.notFound');
    }
    if (!service.active && !allowInactive) {
      throw AppError.unprocessable('booking.serviceInactive');
    }
    return service;
  }

  /** An active resource of the tenant that offers the service. */
  private async loadResource(
    manager: EntityManager,
    context: TenantContext,
    service: Service,
    resourceId: string | null | undefined,
  ): Promise<Resource> {
    if (!resourceId) {
      throw AppError.unprocessable('booking.resourceRequired');
    }
    const tenantId = context.tenant.id;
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
    ).exists({ serviceId: service.id, resourceId });
    if (!eligible) {
      throw AppError.unprocessable('booking.resourceNotEligible');
    }
    return resource;
  }

  /**
   * A booking the caller may see, locked for the rest of the transaction.
   * `ownOnly`: only the booking's client may act, even among the staff.
   */
  private async lock(
    manager: EntityManager,
    context: TenantContext,
    id: string,
    { ownOnly = false } = {},
  ): Promise<Booking> {
    const mine = ownOnly || !isStaff(context);
    const [booking] = await tenantScope(
      manager,
      Booking,
      context.tenant.id,
    ).find({
      where: {
        id,
        ...(mine && { clientId: context.userId, quoteDraft: false }),
      },
      lock: { mode: 'pessimistic_write' },
    });
    if (!booking) {
      throw AppError.notFound('booking.notFound');
    }
    return booking;
  }

  /**
   * A booking the caller may still change or cancel. Requests for a quote
   * can always be withdrawn; a confirmed booking only before it starts and,
   * for clients, outside the notice period.
   */
  private async loadChangeable(
    manager: EntityManager,
    context: TenantContext,
    id: string,
  ): Promise<Booking> {
    const booking = await this.lock(manager, context, id);
    if (booking.status === 'cancelled') {
      throw AppError.conflict('booking.alreadyCancelled');
    }
    if (
      booking.status === 'quote_requested' ||
      booking.status === 'quote_sent'
    ) {
      return booking;
    }
    if (booking.status !== 'confirmed') {
      throw AppError.conflict('booking.notCancellable');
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

  private assertOpenQuote(booking: Booking): void {
    if (booking.status !== 'quote_sent') {
      throw AppError.conflict('booking.quoteNotSent');
    }
    if (
      booking.quoteExpiresAt &&
      booking.quoteExpiresAt.getTime() <= Date.now()
    ) {
      throw AppError.conflict('booking.quoteExpired');
    }
  }

  /** The client hears when the staff declined; the establishment when the client did. */
  private async decline(
    manager: EntityManager,
    context: TenantContext,
    booking: Booking,
    by: 'client' | 'staff',
    extra: Partial<Pick<Booking, 'quoteMessage'>> = {},
  ): Promise<void> {
    await tenantScope(manager, Booking, context.tenant.id).update(
      { id: booking.id },
      { ...extra, status: 'declined' },
    );
    if (booking.quoteDraft) return;
    await this.notificationsService.enqueue(
      manager,
      notifiable(booking),
      'booking_quote_declined',
      { audiences: [by === 'staff' ? 'client' : 'establishment'] },
    );
  }

  // --- Plumbing --------------------------------------------------------------

  private notify(
    manager: EntityManager,
    booking: NotifiableBooking,
    kind: NotificationKind,
  ): Promise<void> {
    return this.notificationsService.enqueue(manager, booking, kind);
  }

  /**
   * Runs `work` in a transaction and turns a lost race for a slot into a
   * clear error. Once it commits, sends what was queued and refreshes the
   * figures of the days it touched.
   */
  private async commit<T>(
    context: TenantContext,
    work: (manager: EntityManager, changed: Changed) => Promise<T>,
  ): Promise<T> {
    const changed: Changed = { tenant: context.tenant, days: [] };
    let result: T;
    try {
      result = await this.dataSource.transaction((manager) =>
        work(manager, changed),
      );
    } catch (error) {
      // Two requests for one slot can both pass the checks; the database lets one through.
      if (isPgError(error, EXCLUSION_VIOLATION)) {
        throw AppError.conflict('booking.slotUnavailable');
      }
      throw error;
    }
    this.notificationsService.dispatchSoon();
    await this.dashboardService.invalidate(changed.tenant, changed.days);
    return result;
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
      .leftJoin(
        Resource,
        'resource',
        'resource.tenantId = booking.tenantId AND resource.id = booking.resourceId',
      )
      .innerJoin(User, 'client', 'client.id = booking.clientId')
      .where('booking.tenantId = :tenantId', { tenantId: context.tenant.id })
      .select([
        'booking.id AS id',
        'booking.status AS status',
        'booking.mode AS mode',
        'booking.startsAt AS "startsAt"',
        'booking.endsAt AS "endsAt"',
        'booking.cancelledAt AS "cancelledAt"',
        'booking.cancelledById AS "cancelledById"',
        'booking.cancelledByName AS "cancelledByName"',
        'booking.cancellationReason AS "cancellationReason"',
        'booking.priceCents AS "priceCents"',
        'booking.currency AS currency',
        'booking.clientNotes AS "clientNotes"',
        'booking.internalNotes AS "internalNotes"',
        'cardinality("booking"."quote_images") AS "quoteImageCount"',
        'cardinality("booking"."reference_images") AS "referenceImageCount"',
        'booking.quoteDraft AS "quoteDraft"',
        'booking.quoteMessage AS "quoteMessage"',
        'booking.quotedAt AS "quotedAt"',
        'booking.quoteExpiresAt AS "quoteExpiresAt"',
        `COALESCE(resource.timezone, :tenantTimezone) AS timezone`,
        'service.id AS "serviceId"',
        'service.name AS "serviceName"',
        'service.durationMinutes AS "durationMinutes"',
        'service.schedulingMode AS "schedulingMode"',
        'service.pricingType AS "pricingType"',
        'resource.id AS "resourceId"',
        'resource.name AS "resourceName"',
        'client.id AS "clientId"',
        'client.name AS "clientName"',
        'client.email AS "clientEmail"',
      ])
      .setParameter('tenantTimezone', context.tenant.timezone);
    if (!isStaff(context)) {
      builder.andWhere(
        'booking.clientId = :viewerId AND booking.quoteDraft = false',
        {
          viewerId: context.userId,
        },
      );
    }
    return builder;
  }
}

/** What a notification needs to know about a booking. */
const notifiable = (booking: Booking): NotifiableBooking => ({
  id: booking.id,
  tenantId: booking.tenantId,
  clientId: booking.clientId,
  startsAt: booking.startsAt,
});

/** The instants of a local day of the tenant. */
function dayPeriod(tenant: Tenant, day: string): { start: Date; end: Date } {
  return {
    start: new Date(zonedTimeToInstant(day, 0, tenant.timezone)),
    end: new Date(zonedTimeToInstant(addDays(day, 1), 0, tenant.timezone)),
  };
}

/** `UPDATE ... RETURNING` resolves to `[rows, count]` with the pg driver; plain `SELECT` to `rows`. */
function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result) && Array.isArray(result[0])) {
    return result[0] as T[];
  }
  return Array.isArray(result) ? (result as T[]) : [];
}

interface DetailedRow {
  id: string;
  status: BookingStatus;
  mode: BookingResponse['mode'];
  startsAt: Date;
  endsAt: Date | null;
  cancelledAt: Date | null;
  cancelledById: string | null;
  cancelledByName: string | null;
  cancellationReason: string | null;
  priceCents: number | null;
  currency: string;
  clientNotes: string | null;
  internalNotes: string | null;
  quoteMessage: string | null;
  quoteDraft: boolean;
  quoteImageCount: number;
  referenceImageCount: number;
  quotedAt: Date | null;
  quoteExpiresAt: Date | null;
  timezone: string;
  serviceId: string;
  serviceName: string;
  durationMinutes: number | null;
  schedulingMode: BookingResponse['service']['schedulingMode'];
  pricingType: BookingResponse['service']['pricingType'];
  resourceId: string | null;
  resourceName: string | null;
  clientId: string;
  clientName: string;
  clientEmail: string | null;
}

const iso = (value: Date | null) =>
  value === null ? null : new Date(value).toISOString();

function toBookingResponse(row: DetailedRow, staff: boolean): BookingResponse {
  return {
    id: row.id,
    status: row.status,
    mode: row.mode,
    startsAt: new Date(row.startsAt).toISOString(),
    endsAt: iso(row.endsAt),
    timezone: row.timezone,
    cancelledAt: iso(row.cancelledAt),
    cancelledBy:
      row.cancelledById !== null && row.cancelledByName !== null
        ? { id: row.cancelledById, name: row.cancelledByName }
        : null,
    cancellationReason: row.cancellationReason,
    priceCents: row.priceCents,
    currency: row.currency.trim(),
    clientNotes: row.clientNotes,
    referenceImageCount: row.referenceImageCount ?? 0,
    internalNotes: staff ? row.internalNotes : null,
    quoteDraft: row.quoteDraft ?? false,
    quote:
      row.quotedAt || row.quoteMessage
        ? {
            message: row.quoteMessage,
            imageCount: row.quoteImageCount ?? 0,
            quotedAt: iso(row.quotedAt),
            expiresAt: iso(row.quoteExpiresAt),
          }
        : null,
    service: {
      id: row.serviceId,
      name: row.serviceName,
      durationMinutes: row.durationMinutes,
      schedulingMode: row.schedulingMode,
      pricingType: row.pricingType,
    },
    resource:
      row.resourceId && row.resourceName
        ? { id: row.resourceId, name: row.resourceName }
        : null,
    client: { id: row.clientId, name: row.clientName, email: row.clientEmail },
  };
}
