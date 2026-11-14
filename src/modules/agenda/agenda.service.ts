import { Injectable } from '@nestjs/common';
import { DataSource, MoreThan } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { ResourcesService } from '../resources/resources.service.js';
import type { TenantContext } from '../tenants/tenant-context.js';
import { AvailabilityException, WorkingHours } from './agenda.entities.js';
import {
  minutesToTime,
  timeToMinutes,
  type CreateExceptionDto,
  type ExceptionResponse,
  type ReplaceWorkingHoursDto,
  type WorkingWindowResponse,
} from './agenda.schemas.js';

/** Working hours and their exceptions (RF04), per resource. */
@Injectable()
export class AgendaService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly resourcesService: ResourcesService,
  ) {}

  async getWorkingHours(
    context: TenantContext,
    resourceId: string,
  ): Promise<WorkingWindowResponse[]> {
    await this.resourcesService.get(context, resourceId);
    const rows = await tenantScope(
      this.dataSource.manager,
      WorkingHours,
      context.tenant.id,
    ).find({
      where: { resourceId },
      order: { weekday: 'ASC', startMinute: 'ASC' },
    });
    return rows.map(toWindowResponse);
  }

  async replaceWorkingHours(
    context: TenantContext,
    resourceId: string,
    input: ReplaceWorkingHoursDto,
  ): Promise<WorkingWindowResponse[]> {
    await this.resourcesService.get(context, resourceId);
    const windows = input.windows
      .map((window) => ({
        weekday: window.weekday,
        startMinute: timeToMinutes(window.start),
        endMinute: timeToMinutes(window.end),
      }))
      .sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute);

    windows.forEach((window, index) => {
      const previous = windows[index - 1];
      if (
        previous &&
        previous.weekday === window.weekday &&
        window.startMinute < previous.endMinute
      ) {
        throw AppError.unprocessable('agenda.overlappingHours');
      }
    });

    await this.dataSource.transaction(async (manager) => {
      const scope = tenantScope(manager, WorkingHours, context.tenant.id);
      await scope.delete({ resourceId });
      for (const window of windows) {
        await scope.create({ resourceId, ...window });
      }
    });
    return windows.map(toWindowResponse);
  }

  /** Exceptions that have not ended yet, soonest first. */
  async listExceptions(
    context: TenantContext,
    resourceId: string,
  ): Promise<ExceptionResponse[]> {
    await this.resourcesService.get(context, resourceId);
    const rows = await tenantScope(
      this.dataSource.manager,
      AvailabilityException,
      context.tenant.id,
    ).find({
      where: { resourceId, endsAt: MoreThan(new Date()) },
      order: { startsAt: 'ASC' },
    });
    return rows.map(toExceptionResponse);
  }

  async createException(
    context: TenantContext,
    resourceId: string,
    input: CreateExceptionDto,
  ): Promise<ExceptionResponse> {
    await this.resourcesService.get(context, resourceId);
    const exception = await tenantScope(
      this.dataSource.manager,
      AvailabilityException,
      context.tenant.id,
    ).create({ resourceId, ...input, reason: input.reason || null });
    return toExceptionResponse(exception);
  }

  async removeException(
    context: TenantContext,
    resourceId: string,
    id: string,
  ): Promise<void> {
    const deleted = await tenantScope(
      this.dataSource.manager,
      AvailabilityException,
      context.tenant.id,
    ).delete({ id, resourceId });
    if (deleted === 0) {
      throw AppError.notFound('agenda.exceptionNotFound');
    }
  }
}

const toWindowResponse = (window: {
  weekday: number;
  startMinute: number;
  endMinute: number;
}): WorkingWindowResponse => ({
  weekday: window.weekday,
  start: minutesToTime(window.startMinute),
  end: minutesToTime(window.endMinute),
});

const toExceptionResponse = (
  exception: AvailabilityException,
): ExceptionResponse => ({
  id: exception.id,
  startsAt: exception.startsAt.toISOString(),
  endsAt: exception.endsAt.toISOString(),
  type: exception.type,
  reason: exception.reason,
});
