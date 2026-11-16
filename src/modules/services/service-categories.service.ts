import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { isStaff, type TenantContext } from '../tenants/tenant-context.js';
import { isPgError } from '../tenants/tenants.service.js';
import { ServiceCategory } from './service-category.entity.js';
import type {
  CreateCategoryDto,
  ReorderCategoriesDto,
  ServiceCategoryResponse,
  UpdateCategoryDto,
} from './services.schemas.js';

const UNIQUE_VIOLATION = '23505';

const toResponse = ({
  id,
  name,
  position,
  active,
}: ServiceCategory): ServiceCategoryResponse => ({
  id,
  name,
  position,
  active,
});

/** Optional groups of services (RF15). */
@Injectable()
export class ServiceCategoriesService {
  constructor(private readonly dataSource: DataSource) {}

  private scope(context: TenantContext, manager = this.dataSource.manager) {
    return tenantScope(manager, ServiceCategory, context.tenant.id);
  }

  /** In `position` order. Clients see only the active ones. */
  async list(context: TenantContext): Promise<ServiceCategoryResponse[]> {
    const categories = await this.scope(context).find({
      where: isStaff(context) ? {} : { active: true },
      order: { position: 'ASC', name: 'ASC' },
    });
    return categories.map(toResponse);
  }

  async create(
    context: TenantContext,
    input: CreateCategoryDto,
  ): Promise<ServiceCategoryResponse> {
    const position = input.position ?? (await this.scope(context).count()); // last
    return toResponse(
      await this.guardName(this.scope(context).create({ ...input, position })),
    );
  }

  async update(
    context: TenantContext,
    id: string,
    patch: UpdateCategoryDto,
  ): Promise<ServiceCategoryResponse> {
    if (!(await this.scope(context).exists({ id }))) {
      throw AppError.notFound('category.notFound');
    }
    if (Object.keys(patch).length > 0) {
      await this.guardName(this.scope(context).update({ id }, patch));
    }
    return toResponse((await this.scope(context).findOne({ id }))!);
  }

  /** Numbers the categories 0, 1, 2... in the order given, which must name each of them once. */
  async reorder(
    context: TenantContext,
    input: ReorderCategoriesDto,
  ): Promise<ServiceCategoryResponse[]> {
    await this.dataSource.transaction(async (manager) => {
      const scope = this.scope(context, manager);
      const existing = await scope.find();
      const ids = new Set(input.ids);
      if (
        ids.size !== input.ids.length ||
        ids.size !== existing.length ||
        existing.some((category) => !ids.has(category.id))
      ) {
        throw AppError.unprocessable('category.incompleteOrder');
      }
      for (const [position, id] of input.ids.entries()) {
        await scope.update({ id }, { position });
      }
    });
    return this.list(context);
  }

  /** Its services stay, without a category: the foreign key sets theirs to null. */
  async remove(context: TenantContext, id: string): Promise<void> {
    if ((await this.scope(context).delete({ id })) === 0) {
      throw AppError.notFound('category.notFound');
    }
  }

  private async guardName<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      if (isPgError(error, UNIQUE_VIOLATION)) {
        throw AppError.conflict('category.nameTaken');
      }
      throw error;
    }
  }
}
