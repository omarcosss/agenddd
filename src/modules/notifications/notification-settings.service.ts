import { Injectable } from '@nestjs/common';
import { DataSource, Not, type EntityManager } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import type { TenantContext } from '../tenants/tenant-context.js';
import { Tenant } from '../tenants/tenant.entity.js';
import { isPgError } from '../tenants/tenants.service.js';
import { NotificationDestination } from './notification-destination.entity.js';
import {
  MAX_ACTIVE_REMINDERS,
  type CreateDestinationDto,
  type CreateReminderRuleDto,
  type DestinationResponse,
  type NotificationSettingsDto,
  type NotificationSettingsResponse,
  type ReminderRuleResponse,
  type UpdateDestinationDto,
  type UpdateReminderRuleDto,
} from './notification-settings.schemas.js';
import { ReminderRule } from './reminder-rule.entity.js';

const UNIQUE_VIOLATION = '23505';

const toDestination = ({
  id,
  channel,
  address,
  label,
  active,
}: NotificationDestination): DestinationResponse => ({
  id,
  channel,
  address,
  label,
  active,
});

const toRule = ({
  id,
  offsetMinutes,
  active,
}: ReminderRule): ReminderRuleResponse => ({ id, offsetMinutes, active });

/** Where the establishment's notices go, how clients are reached, and when they are reminded (RF17, RF18). */
@Injectable()
export class NotificationSettingsService {
  constructor(private readonly dataSource: DataSource) {}

  // --- Destinations ----------------------------------------------------------

  async listDestinations(
    context: TenantContext,
  ): Promise<DestinationResponse[]> {
    const destinations = await this.destinations(context).find({
      order: { createdAt: 'ASC' },
    });
    return destinations.map(toDestination);
  }

  async createDestination(
    context: TenantContext,
    input: CreateDestinationDto,
  ): Promise<DestinationResponse> {
    try {
      return toDestination(await this.destinations(context).create(input));
    } catch (error) {
      if (isPgError(error, UNIQUE_VIOLATION)) {
        throw AppError.conflict('destination.taken');
      }
      throw error;
    }
  }

  async updateDestination(
    context: TenantContext,
    id: string,
    patch: UpdateDestinationDto,
  ): Promise<DestinationResponse> {
    const scope = this.destinations(context);
    if (!(await scope.exists({ id }))) {
      throw AppError.notFound('destination.notFound');
    }
    if (Object.keys(patch).length > 0) {
      await scope.update({ id }, { ...patch, label: patch.label || null });
    }
    return toDestination((await scope.findOne({ id }))!);
  }

  async removeDestination(context: TenantContext, id: string): Promise<void> {
    if ((await this.destinations(context).delete({ id })) === 0) {
      throw AppError.notFound('destination.notFound');
    }
  }

  // --- Reminder rules --------------------------------------------------------

  async listRules(context: TenantContext): Promise<ReminderRuleResponse[]> {
    const rules = await this.rules(context).find({
      order: { offsetMinutes: 'DESC' },
    });
    return rules.map(toRule);
  }

  async createRule(
    context: TenantContext,
    input: CreateReminderRuleDto,
  ): Promise<ReminderRuleResponse> {
    return this.guardRule(
      this.dataSource.transaction(async (manager) => {
        const active = input.active ?? true;
        if (active) {
          await this.assertRoomForActive(manager, context);
        }
        return toRule(
          await this.rules(context, manager).create({ ...input, active }),
        );
      }),
    );
  }

  async updateRule(
    context: TenantContext,
    id: string,
    patch: UpdateReminderRuleDto,
  ): Promise<ReminderRuleResponse> {
    return this.guardRule(
      this.dataSource.transaction(async (manager) => {
        const scope = this.rules(context, manager);
        const current = await scope.findOne({ id });
        if (!current) {
          throw AppError.notFound('reminder.notFound');
        }
        if (patch.active && !current.active) {
          await this.assertRoomForActive(manager, context, id);
        }
        if (Object.keys(patch).length > 0) {
          await scope.update({ id }, patch);
        }
        return toRule((await scope.findOne({ id }))!);
      }),
    );
  }

  async removeRule(context: TenantContext, id: string): Promise<void> {
    if ((await this.rules(context).delete({ id })) === 0) {
      throw AppError.notFound('reminder.notFound');
    }
  }

  // --- Channel order -----------------------------------------------------------

  getSettings(context: TenantContext): NotificationSettingsResponse {
    return { clientChannelPriority: context.tenant.clientChannelPriority };
  }

  async updateSettings(
    context: TenantContext,
    input: NotificationSettingsDto,
  ): Promise<NotificationSettingsResponse> {
    await this.dataSource.manager.update(
      Tenant,
      { id: context.tenant.id },
      { clientChannelPriority: input.clientChannelPriority },
    );
    return { clientChannelPriority: input.clientChannelPriority };
  }

  // --- Plumbing ------------------------------------------------------------------

  private destinations(context: TenantContext) {
    return tenantScope(
      this.dataSource.manager,
      NotificationDestination,
      context.tenant.id,
    );
  }

  private rules(context: TenantContext, manager = this.dataSource.manager) {
    return tenantScope(manager, ReminderRule, context.tenant.id);
  }

  /**
   * At most three active rules per tenant. The tenant row is locked so two
   * requests cannot each see room for the third rule.
   */
  private async assertRoomForActive(
    manager: EntityManager,
    context: TenantContext,
    exceptId?: string,
  ): Promise<void> {
    await manager.query('SELECT 1 FROM "tenant" WHERE "id" = $1 FOR UPDATE', [
      context.tenant.id,
    ]);
    const active = await this.rules(context, manager).count({
      active: true,
      ...(exceptId && { id: Not(exceptId) }),
    });
    if (active >= MAX_ACTIVE_REMINDERS) {
      throw AppError.unprocessable('reminder.tooMany', {
        max: MAX_ACTIVE_REMINDERS,
      });
    }
  }

  private async guardRule<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      if (isPgError(error, UNIQUE_VIOLATION)) {
        throw AppError.conflict('reminder.taken');
      }
      throw error;
    }
  }
}
