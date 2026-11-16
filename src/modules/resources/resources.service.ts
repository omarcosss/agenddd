import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { isStaff, type TenantContext } from '../tenants/tenant-context.js';
import { isPgError } from '../tenants/tenants.service.js';
import { Resource } from './resource.entity.js';
import type {
  CreateResourceDto,
  ResourceResponse,
  UpdateResourceDto,
} from './resources.schemas.js';

const FOREIGN_KEY_VIOLATION = '23503';

export const toResourceResponse = ({
  id,
  type,
  name,
  timezone,
  active,
  usesBusinessHours,
}: Resource): ResourceResponse => ({
  id,
  type,
  name,
  timezone,
  active,
  usesBusinessHours,
});

@Injectable()
export class ResourcesService {
  constructor(private readonly dataSource: DataSource) {}

  private scope(context: TenantContext) {
    return tenantScope(this.dataSource.manager, Resource, context.tenant.id);
  }

  /** Staff see every resource; everyone else only the active ones. */
  list(context: TenantContext): Promise<Resource[]> {
    return this.scope(context).find({
      where: isStaff(context) ? {} : { active: true },
      order: { name: 'ASC' },
    });
  }

  async get(context: TenantContext, id: string): Promise<Resource> {
    const resource = await this.scope(context).findOne({ id });
    if (!resource || (!resource.active && !isStaff(context))) {
      throw AppError.notFound('resource.notFound');
    }
    return resource;
  }

  create(context: TenantContext, input: CreateResourceDto): Promise<Resource> {
    return this.scope(context).create(input);
  }

  async update(
    context: TenantContext,
    id: string,
    patch: UpdateResourceDto,
  ): Promise<Resource> {
    await this.get(context, id);
    if (Object.keys(patch).length > 0) {
      await this.scope(context).update({ id }, patch);
    }
    return this.get(context, id);
  }

  async remove(context: TenantContext, id: string): Promise<void> {
    try {
      if ((await this.scope(context).delete({ id })) === 0) {
        throw AppError.notFound('resource.notFound');
      }
    } catch (error) {
      if (isPgError(error, FOREIGN_KEY_VIOLATION)) {
        throw AppError.conflict('resource.hasBookings');
      }
      throw error;
    }
  }
}
