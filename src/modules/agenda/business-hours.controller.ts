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

/** The establishment's default hours and its exceptions (RF16), in the tenant's zone. */
@ApiTags('agenda')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug/business-hours')
export class BusinessHoursController {
  constructor(private readonly agendaService: AgendaService) {}

  @Get()
  @TenantAccess('view')
  @ApiOperation({
    summary: "Weekly opening hours of the establishment, in the tenant's zone",
  })
  get(
    @CurrentTenant() context: TenantContext,
  ): Promise<WorkingWindowResponse[]> {
    return this.agendaService.getWorkingHours(context, null);
  }

  @Put()
  @TenantAccess('operate')
  @ApiOperation({
    summary: 'Replace the weekly opening hours of the establishment',
    description:
      'Resources with `usesBusinessHours` open on these hours; the others keep their own.',
  })
  replace(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: replaceWorkingHoursSchema }) body: ReplaceWorkingHoursDto,
  ): Promise<WorkingWindowResponse[]> {
    return this.agendaService.replaceWorkingHours(context, null, body);
  }

  @Get('exceptions')
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Upcoming exceptions of the establishment' })
  listExceptions(
    @CurrentTenant() context: TenantContext,
  ): Promise<ExceptionResponse[]> {
    return this.agendaService.listExceptions(context, null);
  }

  @Post('exceptions')
  @TenantAccess('operate')
  @ApiOperation({
    summary:
      'Close the establishment (holiday, recess) or open it for extra hours',
    description:
      'A block closes every resource. Extra hours open the resources that use the establishment hours.',
  })
  createException(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: createExceptionSchema }) body: CreateExceptionDto,
  ): Promise<ExceptionResponse> {
    return this.agendaService.createException(context, null, body);
  }

  @Delete('exceptions/:exceptionId')
  @HttpCode(204)
  @TenantAccess('operate')
  @ApiOperation({ summary: 'Remove an exception of the establishment' })
  removeException(
    @CurrentTenant() context: TenantContext,
    @Param('exceptionId', { schema: idSchema }) exceptionId: string,
  ): Promise<void> {
    return this.agendaService.removeException(context, null, exceptionId);
  }
}
