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
import { idSchema } from '../../common/validation/schemas.js';
import {
  CurrentTenant,
  TenantAccess,
  type TenantContext,
} from '../tenants/tenant-context.js';
import {
  createExceptionSchema,
  replaceWorkingHoursSchema,
  type CreateExceptionDto,
  type ExceptionResponse,
  type ReplaceWorkingHoursDto,
  type WorkingWindowResponse,
} from './agenda.schemas.js';
import { AgendaService } from './agenda.service.js';

@ApiTags('agenda')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/resources/:resourceId')
export class AgendaController {
  constructor(private readonly agendaService: AgendaService) {}

  @Get('working-hours')
  @TenantAccess('view')
  @ApiOperation({
    summary: 'Weekly working hours of a resource, in its local time (RF04)',
  })
  getWorkingHours(
    @CurrentTenant() context: TenantContext,
    @Param('resourceId', { schema: idSchema }) resourceId: string,
  ): Promise<WorkingWindowResponse[]> {
    return this.agendaService.getWorkingHours(context, resourceId);
  }

  @Put('working-hours')
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Replace the weekly working hours of a resource' })
  replaceWorkingHours(
    @CurrentTenant() context: TenantContext,
    @Param('resourceId', { schema: idSchema }) resourceId: string,
    @Body({ schema: replaceWorkingHoursSchema }) body: ReplaceWorkingHoursDto,
  ): Promise<WorkingWindowResponse[]> {
    return this.agendaService.replaceWorkingHours(context, resourceId, body);
  }

  @Get('exceptions')
  @TenantAccess('operate')
  @ApiOperation({
    summary: 'Upcoming exceptions of a resource: blocks and extra hours',
  })
  listExceptions(
    @CurrentTenant() context: TenantContext,
    @Param('resourceId', { schema: idSchema }) resourceId: string,
  ): Promise<ExceptionResponse[]> {
    return this.agendaService.listExceptions(context, resourceId);
  }

  @Post('exceptions')
  @TenantAccess('operate')
  @ApiOperation({
    summary: 'Block time (holiday, time off) or add extra hours',
  })
  createException(
    @CurrentTenant() context: TenantContext,
    @Param('resourceId', { schema: idSchema }) resourceId: string,
    @Body({ schema: createExceptionSchema }) body: CreateExceptionDto,
  ): Promise<ExceptionResponse> {
    return this.agendaService.createException(context, resourceId, body);
  }

  @Delete('exceptions/:exceptionId')
  @HttpCode(204)
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Remove an exception' })
  removeException(
    @CurrentTenant() context: TenantContext,
    @Param('resourceId', { schema: idSchema }) resourceId: string,
    @Param('exceptionId', { schema: idSchema }) exceptionId: string,
  ): Promise<void> {
    return this.agendaService.removeException(context, resourceId, exceptionId);
  }
}
