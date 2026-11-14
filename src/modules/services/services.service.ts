import { Injectable } from '@nestjs/common';
import { DataSource, In, type EntityManager } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { Resource } from '../resources/resource.entity.js';
import { isStaff, type TenantContext } from '../tenants/tenant-context.js';
import { isPgError } from '../tenants/tenants.service.js';
import { ResourceService, Service } from './service.entity.js';
import type {
  CreateServiceDto,
  ServiceResponse,
  UpdateServiceDto,
} from './services.schemas.js';

const FOREIGN_KEY_VIOLATION = '23503';

@Injectable()
export class ServicesService {
  constructor(private readonly dataSource: DataSource) {}

  /** Staff see every service; everyone else only the active ones. */
  async list(context: TenantContext): Promise<ServiceResponse[]> {
    const { manager } = this.dataSource;
    const services = await tenantScope(
      manager,
      Service,
      context.tenant.id,
    ).find({
      where: isStaff(context) ? {} : { active: true },
      order: { name: 'ASC' },
    });
    const links = await tenantScope(
      manager,
      ResourceService,
      context.tenant.id,
    ).find();
    return services.map((service) =>
      toServiceResponse(
        service,
        links
          .filter((link) => link.serviceId === service.id)
          .map((link) => link.resourceId),
      ),
    );
  }

  async get(context: TenantContext, id: string): Promise<ServiceResponse> {
    const { manager } = this.dataSource;
    const service = await tenantScope(
      manager,
      Service,
      context.tenant.id,
    ).findOne({ id });
    if (!service || (!service.active && !isStaff(context))) {
      throw AppError.notFound('service.notFound');
    }
    const links = await tenantScope(
      manager,
      ResourceService,
      context.tenant.id,
    ).find({
      where: { serviceId: id },
    });
    return toServiceResponse(
      service,
      links.map((link) => link.resourceId),
    );
  }

  async create(
    context: TenantContext,
    input: CreateServiceDto,
  ): Promise<ServiceResponse> {
    const { resourceIds, ...values } = input;
    const id = await this.dataSource.transaction(async (manager) => {
      const service = await tenantScope(
        manager,
        Service,
        context.tenant.id,
      ).create({
        ...values,
        currency: values.currency ?? context.tenant.currency,
      });
      await this.replaceResources(manager, context, service.id, resourceIds);
      return service.id;
    });
    return this.get(context, id);
  }

  async update(
    context: TenantContext,
    id: string,
    patch: UpdateServiceDto,
  ): Promise<ServiceResponse> {
    const { resourceIds, ...values } = patch;
    await this.dataSource.transaction(async (manager) => {
      const scope = tenantScope(manager, Service, context.tenant.id);
      if (!(await scope.exists({ id }))) {
        throw AppError.notFound('service.notFound');
      }
      if (Object.keys(values).length > 0) {
        await scope.update({ id }, values);
      }
      if (resourceIds) {
        await this.replaceResources(manager, context, id, resourceIds);
      }
    });
    return this.get(context, id);
  }

  async remove(context: TenantContext, id: string): Promise<void> {
    try {
      const deleted = await tenantScope(
        this.dataSource.manager,
        Service,
        context.tenant.id,
      ).delete({
        id,
      });
      if (deleted === 0) {
        throw AppError.notFound('service.notFound');
      }
    } catch (error) {
      if (isPgError(error, FOREIGN_KEY_VIOLATION)) {
        throw AppError.conflict('service.hasBookings');
      }
      throw error;
    }
  }

  private async replaceResources(
    manager: EntityManager,
    context: TenantContext,
    serviceId: string,
    resourceIds: string[],
  ): Promise<void> {
    const unique = [...new Set(resourceIds)];
    // Checked here for a clear message; the composite foreign keys of
    // `resource_service` refuse another tenant's resource regardless.
    const found = await tenantScope(manager, Resource, context.tenant.id).count(
      {
        id: In(unique),
      },
    );
    if (found !== unique.length) {
      throw AppError.unprocessable('service.resourceNotFound');
    }
    const links = tenantScope(manager, ResourceService, context.tenant.id);
    await links.delete({ serviceId });
    for (const resourceId of unique) {
      await links.create({ serviceId, resourceId });
    }
  }
}

function toServiceResponse(
  service: Service,
  resourceIds: string[],
): ServiceResponse {
  return {
    id: service.id,
    name: service.name,
    durationMinutes: service.durationMinutes,
    priceCents: service.priceCents,
    currency: service.currency.trim(),
    active: service.active,
    resourceIds,
  };
}
