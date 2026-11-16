import { Injectable } from '@nestjs/common';
import { DataSource, In, type EntityManager } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { Resource } from '../resources/resource.entity.js';
import { isStaff, type TenantContext } from '../tenants/tenant-context.js';
import { isPgError } from '../tenants/tenants.service.js';
import { ServiceCategory } from './service-category.entity.js';
import { serviceShapeProblems } from './service-shape.js';
import { ResourceService, Service } from './service.entity.js';
import type {
  CreateServiceDto,
  ServiceCategorySummary,
  ServiceResponse,
  UpdateServiceDto,
} from './services.schemas.js';

const FOREIGN_KEY_VIOLATION = '23503';

@Injectable()
export class ServicesService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Staff see every service; everyone else only the active ones. Services
   * come grouped by category, in the categories' order, and those without
   * a category last; by name inside each group.
   */
  async list(context: TenantContext): Promise<ServiceResponse[]> {
    const { manager } = this.dataSource;
    const tenantId = context.tenant.id;
    const services = await tenantScope(manager, Service, tenantId).find({
      where: isStaff(context) ? {} : { active: true },
    });
    const categories = await this.categoriesById(manager, tenantId);
    const links = await tenantScope(manager, ResourceService, tenantId).find();
    return services
      .map((service) =>
        toServiceResponse(
          service,
          categoryOf(service, categories),
          links
            .filter((link) => link.serviceId === service.id)
            .map((link) => link.resourceId),
        ),
      )
      .sort(byCategoryThenName);
  }

  async get(context: TenantContext, id: string): Promise<ServiceResponse> {
    const { manager } = this.dataSource;
    const tenantId = context.tenant.id;
    const service = await tenantScope(manager, Service, tenantId).findOne({
      id,
    });
    if (!service || (!service.active && !isStaff(context))) {
      throw AppError.notFound('service.notFound');
    }
    const links = await tenantScope(manager, ResourceService, tenantId).find({
      where: { serviceId: id },
    });
    return toServiceResponse(
      service,
      categoryOf(service, await this.categoriesById(manager, tenantId)),
      links.map((link) => link.resourceId),
    );
  }

  async create(
    context: TenantContext,
    input: CreateServiceDto,
  ): Promise<ServiceResponse> {
    const { resourceIds, ...values } = input;
    const schedulingMode = values.schedulingMode ?? 'slot';
    const id = await this.dataSource.transaction(async (manager) => {
      await this.assertCategory(manager, context, values.categoryId);
      const service = await tenantScope(
        manager,
        Service,
        context.tenant.id,
      ).create({
        ...values,
        schedulingMode,
        // An order has no duration, and a slot no production time.
        durationMinutes:
          schedulingMode === 'order' ? null : (values.durationMinutes ?? null),
        productionTimeMinutes:
          schedulingMode === 'slot' ? 0 : (values.productionTimeMinutes ?? 0),
        priceCents: values.priceCents ?? null,
        categoryId: values.categoryId ?? null,
        currency: values.currency ?? context.tenant.currency,
      });
      await this.replaceResources(manager, context, service.id, resourceIds);
      return service.id;
    });
    return this.get(context, id);
  }

  /** Applies the patch, then checks the result against the same rules as a new service. */
  async update(
    context: TenantContext,
    id: string,
    patch: UpdateServiceDto,
  ): Promise<ServiceResponse> {
    const { resourceIds, ...values } = patch;
    await this.dataSource.transaction(async (manager) => {
      const scope = tenantScope(manager, Service, context.tenant.id);
      const current = await scope.findOne({ id });
      if (!current) {
        throw AppError.notFound('service.notFound');
      }
      await this.assertCategory(manager, context, values.categoryId);
      const next = {
        schedulingMode: values.schedulingMode ?? current.schedulingMode,
        pricingType: values.pricingType ?? current.pricingType,
        priceCents:
          values.priceCents === undefined
            ? current.priceCents
            : values.priceCents,
        durationMinutes:
          values.durationMinutes === undefined
            ? current.durationMinutes
            : values.durationMinutes,
        productionTimeMinutes:
          values.productionTimeMinutes ?? current.productionTimeMinutes,
      };
      if (next.schedulingMode === 'order') {
        next.durationMinutes = null;
      } else {
        next.productionTimeMinutes = 0;
      }
      const resourceCount =
        resourceIds?.length ??
        (await tenantScope(manager, ResourceService, context.tenant.id).count({
          serviceId: id,
        }));
      const [problem] = serviceShapeProblems({ ...next, resourceCount });
      if (problem) {
        throw AppError.unprocessable(`service.${problem.key}`);
      }
      await scope.update(
        { id },
        {
          ...values,
          durationMinutes: next.durationMinutes,
          productionTimeMinutes: next.productionTimeMinutes,
        },
      );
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
      ).delete({ id });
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

  private async categoriesById(
    manager: EntityManager,
    tenantId: string,
  ): Promise<Map<string, ServiceCategory>> {
    const categories = await tenantScope(
      manager,
      ServiceCategory,
      tenantId,
    ).find();
    return new Map(categories.map((category) => [category.id, category]));
  }

  /** Checked here for a clear message; the composite foreign key refuses another tenant's anyway. */
  private async assertCategory(
    manager: EntityManager,
    context: TenantContext,
    categoryId: string | null | undefined,
  ): Promise<void> {
    if (
      categoryId &&
      !(await tenantScope(manager, ServiceCategory, context.tenant.id).exists({
        id: categoryId,
      }))
    ) {
      throw AppError.unprocessable('service.categoryNotFound');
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

function categoryOf(
  service: Service,
  categories: Map<string, ServiceCategory>,
): ServiceCategorySummary | null {
  const category = service.categoryId
    ? categories.get(service.categoryId)
    : undefined;
  return category
    ? { id: category.id, name: category.name, position: category.position }
    : null;
}

/** Categorized services first, in the categories' order, then the rest; by name inside each. */
function byCategoryThenName(a: ServiceResponse, b: ServiceResponse): number {
  const rank = (service: ServiceResponse) =>
    service.category
      ? [0, service.category.position, service.category.name]
      : [1, 0, ''];
  const [groupA, positionA, nameA] = rank(a) as [number, number, string];
  const [groupB, positionB, nameB] = rank(b) as [number, number, string];
  return (
    groupA - groupB ||
    positionA - positionB ||
    nameA.localeCompare(nameB) ||
    a.name.localeCompare(b.name)
  );
}

function toServiceResponse(
  service: Service,
  category: ServiceCategorySummary | null,
  resourceIds: string[],
): ServiceResponse {
  return {
    id: service.id,
    name: service.name,
    schedulingMode: service.schedulingMode,
    pricingType: service.pricingType,
    durationMinutes: service.durationMinutes,
    productionTimeMinutes: service.productionTimeMinutes,
    priceCents: service.priceCents,
    currency: service.currency.trim(),
    active: service.active,
    category,
    resourceIds,
  };
}
