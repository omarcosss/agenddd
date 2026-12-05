import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, type EntityManager } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { Booking } from '../bookings/booking.entity.js';
import { NotificationDestination } from '../notifications/notification-destination.entity.js';
import { ReminderRule } from '../notifications/reminder-rule.entity.js';
import { NotificationTemplatesService } from '../messaging/notification-templates.service.js';
import { User } from '../users/user.entity.js';
import type { MembershipSummary } from '../users/users.schemas.js';
import { Membership } from './membership.entity.js';
import type { TenantContext } from './tenant-context.js';
import { Tenant } from './tenant.entity.js';
import type {
  AddMemberDto,
  CreateClientDto,
  CreateTenantDto,
  MemberResponse,
  Role,
  TenantResponse,
  UpdateTenantDto,
} from './tenants.schemas.js';

const UNIQUE_VIOLATION = '23505';
/** The reminder every new tenant starts with: one day before. */
const DEFAULT_REMINDER_MINUTES = 1440;
const FOREIGN_KEY_VIOLATION = '23503';

export const toTenantResponse = (tenant: Tenant): TenantResponse => ({
  id: tenant.id,
  name: tenant.name,
  slug: tenant.slug,
  timezone: tenant.timezone,
  currency: tenant.currency.trim(),
  defaultLocale: tenant.defaultLocale,
  theme: tenant.theme,
  slotIntervalMinutes: tenant.slotIntervalMinutes,
  minBookingNoticeMinutes: tenant.minBookingNoticeMinutes,
  maxBookingAdvanceDays: tenant.maxBookingAdvanceDays,
  orderDailyCapacity: tenant.orderDailyCapacity,
  quoteValidityDays: tenant.quoteValidityDays,
  toneOfVoice: tenant.toneOfVoice,
  businessDescription: tenant.businessDescription,
  customMessagesEnabled: tenant.customMessagesEnabled,
  publicPageEnabled: tenant.publicPageEnabled,
});

@Injectable()
export class TenantsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    private readonly templatesService: NotificationTemplatesService,
  ) {}

  /** The tenant behind a slug and the caller's role in it. Unknown slugs are a 404. */
  async resolveContext(slug: string, userId: string): Promise<TenantContext> {
    const tenant = await this.tenants.findOneBy({ slug });
    if (!tenant) {
      throw AppError.notFound('tenant.notFound');
    }
    const membership = await tenantScope(
      this.dataSource.manager,
      Membership,
      tenant.id,
    ).findOne({
      userId,
    });
    return { tenant, userId, role: membership?.role ?? null };
  }

  /** Creates a tenant and makes its creator the owner, atomically. */
  async create(input: CreateTenantDto, ownerId: string): Promise<Tenant> {
    try {
      const tenant = await this.dataSource.transaction(async (manager) => {
        const created = await manager.save(
          Tenant,
          manager.create(Tenant, input),
        );
        await tenantScope(manager, Membership, created.id).create({
          userId: ownerId,
          role: 'owner',
        });
        await this.createNotificationDefaults(manager, created.id, ownerId);
        // Read back for the columns the database filled in.
        return manager.findOneByOrFail(Tenant, { id: created.id });
      });
      // Signing a business up never waits for the model.
      this.templatesService.syncInBackground(tenant);
      return tenant;
    } catch (error) {
      if (isPgError(error, UNIQUE_VIOLATION)) {
        throw AppError.conflict('tenant.slugTaken');
      }
      throw error;
    }
  }

  /**
   * A new tenant starts with the owner as the destination of its notices
   * (by e-mail, or by SMS when the owner signed up by phone only) and a
   * reminder one day before each booking.
   */
  private async createNotificationDefaults(
    manager: EntityManager,
    tenantId: string,
    ownerId: string,
  ): Promise<void> {
    const owner = await manager.findOneBy(User, { id: ownerId });
    const contact = owner?.email
      ? { channel: 'email' as const, address: owner.email }
      : owner?.phone
        ? { channel: 'sms' as const, address: owner.phone }
        : null;
    if (contact) {
      await tenantScope(manager, NotificationDestination, tenantId).create({
        ...contact,
        label: owner?.name || null,
      });
    }
    await tenantScope(manager, ReminderRule, tenantId).create({
      offsetMinutes: DEFAULT_REMINDER_MINUTES,
    });
  }

  async update(
    context: TenantContext,
    patch: UpdateTenantDto,
  ): Promise<Tenant> {
    if (Object.keys(patch).length > 0) {
      await this.tenants.update({ id: context.tenant.id }, patch);
    }
    const tenant = await this.tenants.findOneByOrFail({
      id: context.tenant.id,
    });
    await this.templatesService.syncAfterSettingsChange(context.tenant, tenant);
    return tenant;
  }

  /** Every tenant a user belongs to, for the tenant switcher. */
  async listMemberships(userId: string): Promise<MembershipSummary[]> {
    const rows = await this.memberships
      .createQueryBuilder('membership')
      .innerJoin(Tenant, 'tenant', 'tenant.id = membership.tenantId')
      .where('membership.userId = :userId', { userId })
      .andWhere('membership.hiddenAt IS NULL')
      .orderBy('tenant.name', 'ASC')
      .select([
        'membership.role AS role',
        'tenant.id AS id',
        'tenant.slug AS slug',
        'tenant.name AS name',
      ])
      .getRawMany<{ role: Role; id: string; slug: string; name: string }>();
    return rows.map(({ role, id, slug, name }) => ({
      role,
      tenant: { id, slug, name },
    }));
  }

  async listMembers(context: TenantContext): Promise<MemberResponse[]> {
    return this.memberships
      .createQueryBuilder('membership')
      .innerJoin(User, 'user', 'user.id = membership.userId')
      .where('membership.tenantId = :tenantId', { tenantId: context.tenant.id })
      .orderBy('user.name', 'ASC')
      .select([
        'membership.userId AS "userId"',
        'membership.role AS role',
        'user.name AS name',
        'user.email AS email',
        'user.phone AS phone',
      ])
      .getRawMany<MemberResponse>();
  }

  /**
   * Registers a customer by phone number. A number that already has an
   * account is only linked: its name and role stay as they are. A new one
   * gets an account with no way in but the number, which its first sign-in
   * by code takes over.
   */
  async createClient(
    context: TenantContext,
    input: CreateClientDto,
  ): Promise<MemberResponse> {
    const userId = await this.dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(User)
        .values({ phone: input.phone, name: input.name })
        .orIgnore()
        .execute();
      const user = await manager.findOneByOrFail(User, { phone: input.phone });
      // Someone who signed in by phone but never said who they are.
      if (user.name === '') {
        await manager.update(User, { id: user.id }, { name: input.name });
      }
      await manager
        .createQueryBuilder()
        .insert()
        .into(Membership)
        .values({
          tenantId: context.tenant.id,
          userId: user.id,
          role: 'client',
        })
        .orIgnore()
        .execute();
      return user.id;
    });
    const members = await this.listMembers(context);
    return members.find((member) => member.userId === userId)!;
  }

  /** Adds an existing user to the tenant, or changes the role they have. */
  async addMember(
    context: TenantContext,
    input: AddMemberDto,
  ): Promise<MemberResponse> {
    const user = await this.dataSource.manager.findOneBy(User, {
      email: input.email.trim().toLowerCase(),
    });
    if (!user) {
      throw AppError.notFound('member.userNotFound', { email: input.email });
    }
    return this.setRole(context, user.id, input.role, { create: true });
  }

  async setRole(
    context: TenantContext,
    userId: string,
    role: Role,
    { create = false }: { create?: boolean } = {},
  ): Promise<MemberResponse> {
    await this.dataSource.transaction(async (manager) => {
      const scope = tenantScope(manager, Membership, context.tenant.id);
      const current = await scope.findOne({ userId });
      if (!current && !create) {
        throw AppError.notFound('member.notFound');
      }
      if (current?.role === 'owner' && role !== 'owner') {
        await this.assertAnotherOwner(manager, context.tenant.id, userId);
      }
      if (current) {
        await scope.update({ userId }, { role });
      } else {
        await scope.create({ userId, role });
      }
    });
    const members = await this.listMembers(context);
    return members.find((member) => member.userId === userId)!;
  }

  async removeMember(context: TenantContext, userId: string): Promise<void> {
    await this.dataSource
      .transaction(async (manager) => {
        const scope = tenantScope(manager, Membership, context.tenant.id);
        const current = await scope.findOne({ userId });
        if (!current) {
          throw AppError.notFound('member.notFound');
        }
        if (current.role === 'owner') {
          await this.assertAnotherOwner(manager, context.tenant.id, userId);
        }
        await scope.delete({ userId });
      })
      .catch((error: unknown) => {
        throw isPgError(error, FOREIGN_KEY_VIOLATION)
          ? AppError.conflict('member.hasBookings')
          : error;
      });
  }

  /**
   * The caller takes the business off their list. With no booking of theirs
   * there the membership goes; otherwise it stays, as a hidden client one,
   * because those bookings point to it. Either way the business no longer
   * counts on them as staff, and the last owner cannot leave.
   */
  async leave(context: TenantContext): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const scope = tenantScope(manager, Membership, context.tenant.id);
      const current = await scope.findOne({ userId: context.userId });
      if (!current || current.hiddenAt) {
        throw AppError.notFound('member.notFound');
      }
      if (current.role === 'owner') {
        await this.assertAnotherOwner(
          manager,
          context.tenant.id,
          context.userId,
        );
      }
      const booked = await tenantScope(
        manager,
        Booking,
        context.tenant.id,
      ).exists({ clientId: context.userId });
      if (booked) {
        await scope.update(
          { userId: context.userId },
          { role: 'client', hiddenAt: new Date() },
        );
      } else {
        await scope.delete({ userId: context.userId });
      }
    });
  }

  /**
   * Deletes the tenant and everything in it. Bookings go first: they
   * restrict the resources, services and memberships the tenant cascades to.
   */
  async remove(context: TenantContext): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(Booking, { tenantId: context.tenant.id });
      await manager.delete(Tenant, { id: context.tenant.id });
    });
  }

  /**
   * Makes a signed-in visitor a client of the tenant, which is what booking
   * requires: `booking.client_id` references a membership of the same tenant.
   */
  async ensureClient(
    manager: DataSource['manager'],
    tenantId: string,
    userId: string,
  ): Promise<void> {
    await manager
      .createQueryBuilder()
      .insert()
      .into(Membership)
      .values({ tenantId, userId, role: 'client', hiddenAt: null })
      // Booking again brings back a business the person had left.
      .orUpdate(['hidden_at'], ['tenant_id', 'user_id'])
      .execute();
  }

  private async assertAnotherOwner(
    manager: DataSource['manager'],
    tenantId: string,
    userId: string,
  ): Promise<void> {
    const owners = await tenantScope(manager, Membership, tenantId).find({
      where: { role: 'owner' },
      lock: { mode: 'pessimistic_write' },
    });
    if (!owners.some((owner) => owner.userId !== userId)) {
      throw AppError.conflict('member.lastOwner');
    }
  }
}

/** Whether an error is a PostgreSQL error with the given SQLSTATE. */
export function isPgError(error: unknown, code: string): boolean {
  const driverError = (error as { driverError?: { code?: unknown } } | null)
    ?.driverError;
  return driverError?.code === code;
}
