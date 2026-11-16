import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { idSchema } from '../../common/validation/schemas.js';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import { ServiceCategoriesService } from './service-categories.service.js';
import {
  createCategorySchema,
  reorderCategoriesSchema,
  updateCategorySchema,
  type CreateCategoryDto,
  type ReorderCategoriesDto,
  type ServiceCategoryResponse,
  type UpdateCategoryDto,
} from './services.schemas.js';

@ApiTags('services')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/service-categories')
export class ServiceCategoriesController {
  constructor(private readonly categoriesService: ServiceCategoriesService) {}

  @Get()
  @TenantAccess('view')
  @ApiOperation({ summary: 'Service categories, in display order (RF15)' })
  list(
    @CurrentTenant() context: TenantContext,
  ): Promise<ServiceCategoryResponse[]> {
    return this.categoriesService.list(context);
  }

  @Post()
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Create a category; it goes last unless placed' })
  create(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: createCategorySchema }) body: CreateCategoryDto,
  ): Promise<ServiceCategoryResponse> {
    return this.categoriesService.create(context, body);
  }

  @Put('order')
  @TenantAccess('operate')
  @ApiOperation({
    summary: 'Reorder the categories',
    description:
      'The body lists every category of the tenant once, in the new order.',
  })
  reorder(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: reorderCategoriesSchema }) body: ReorderCategoriesDto,
  ): Promise<ServiceCategoryResponse[]> {
    return this.categoriesService.reorder(context, body);
  }

  @Patch(':categoryId')
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Rename, move or deactivate a category' })
  update(
    @CurrentTenant() context: TenantContext,
    @Param('categoryId', { schema: idSchema }) categoryId: string,
    @Body({ schema: updateCategorySchema }) body: UpdateCategoryDto,
  ): Promise<ServiceCategoryResponse> {
    return this.categoriesService.update(context, categoryId, body);
  }

  @Delete(':categoryId')
  @HttpCode(204)
  @TenantAccess('operate')
  @ApiOperation({
    summary: 'Delete a category; its services stay, without a category',
  })
  remove(
    @CurrentTenant() context: TenantContext,
    @Param('categoryId', { schema: idSchema }) categoryId: string,
  ): Promise<void> {
    return this.categoriesService.remove(context, categoryId);
  }
}
