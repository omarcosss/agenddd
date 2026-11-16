import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { SupportedLocale } from '../../config/env.js';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import {
  saveTemplateSchema,
  templateKindSchema,
  templateLocaleSchema,
  type NotificationTemplateResponse,
  type SaveTemplateDto,
  type TemplateKind,
} from './notification-templates.schemas.js';
import { NotificationTemplatesService } from './notification-templates.service.js';

@ApiTags('notification templates')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/notification-templates')
export class NotificationTemplatesController {
  constructor(
    private readonly templatesService: NotificationTemplatesService,
  ) {}

  @Get()
  @TenantAccess('administer')
  @ApiOperation({
    summary: 'The message of every notification kind and language (RF08)',
  })
  list(
    @CurrentTenant() context: TenantContext,
  ): Promise<NotificationTemplateResponse[]> {
    return this.templatesService.list(context.tenant.id);
  }

  @Post('regenerate')
  @HttpCode(200)
  @TenantAccess('administer')
  @ApiOperation({
    summary:
      'Generate the messages again from the tone of voice; hand-written ones are kept',
  })
  async regenerate(
    @CurrentTenant() context: TenantContext,
  ): Promise<NotificationTemplateResponse[]> {
    await this.templatesService.regenerate(context.tenant);
    return this.templatesService.list(context.tenant.id);
  }

  @Put(':kind/:locale')
  @TenantAccess('administer')
  @ApiOperation({
    summary: 'Write the message of one kind and language by hand',
  })
  async save(
    @CurrentTenant() context: TenantContext,
    @Param('kind', { schema: templateKindSchema }) kind: TemplateKind,
    @Param('locale', { schema: templateLocaleSchema }) locale: SupportedLocale,
    @Body({ schema: saveTemplateSchema }) body: SaveTemplateDto,
  ): Promise<NotificationTemplateResponse[]> {
    await this.templatesService.saveManual(
      context.tenant.id,
      kind,
      locale,
      body.body,
    );
    return this.templatesService.list(context.tenant.id);
  }

  @Delete(':kind/:locale')
  @HttpCode(204)
  @TenantAccess('administer')
  @ApiOperation({
    summary: "Return one kind and language to the system's default message",
  })
  reset(
    @CurrentTenant() context: TenantContext,
    @Param('kind', { schema: templateKindSchema }) kind: TemplateKind,
    @Param('locale', { schema: templateLocaleSchema }) locale: SupportedLocale,
  ): Promise<void> {
    return this.templatesService.reset(context.tenant.id, kind, locale);
  }
}
