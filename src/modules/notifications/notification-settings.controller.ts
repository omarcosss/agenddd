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
import {
  createDestinationSchema,
  createReminderRuleSchema,
  notificationSettingsSchema,
  updateDestinationSchema,
  updateReminderRuleSchema,
  type CreateDestinationDto,
  type CreateReminderRuleDto,
  type DestinationResponse,
  type NotificationSettingsDto,
  type NotificationSettingsResponse,
  type ReminderRuleResponse,
  type UpdateDestinationDto,
  type UpdateReminderRuleDto,
} from './notification-settings.schemas.js';
import { NotificationSettingsService } from './notification-settings.service.js';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('tenants/:tenantSlug')
export class NotificationSettingsController {
  constructor(private readonly settingsService: NotificationSettingsService) {}

  @Get('notification-destinations')
  @TenantAccess('operate')
  @ApiOperation({
    summary: "Where the establishment's notices go (RF18)",
  })
  listDestinations(
    @CurrentTenant() context: TenantContext,
  ): Promise<DestinationResponse[]> {
    return this.settingsService.listDestinations(context);
  }

  @Post('notification-destinations')
  @TenantAccess('administer')
  @ApiOperation({
    summary: 'Add an e-mail address or phone number that receives the notices',
  })
  createDestination(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: createDestinationSchema }) body: CreateDestinationDto,
  ): Promise<DestinationResponse> {
    return this.settingsService.createDestination(context, body);
  }

  @Patch('notification-destinations/:destinationId')
  @TenantAccess('administer')
  @ApiOperation({ summary: 'Rename a destination, or turn it off and on' })
  updateDestination(
    @CurrentTenant() context: TenantContext,
    @Param('destinationId', { schema: idSchema }) destinationId: string,
    @Body({ schema: updateDestinationSchema }) body: UpdateDestinationDto,
  ): Promise<DestinationResponse> {
    return this.settingsService.updateDestination(context, destinationId, body);
  }

  @Delete('notification-destinations/:destinationId')
  @HttpCode(204)
  @TenantAccess('administer')
  @ApiOperation({ summary: 'Remove a destination' })
  removeDestination(
    @CurrentTenant() context: TenantContext,
    @Param('destinationId', { schema: idSchema }) destinationId: string,
  ): Promise<void> {
    return this.settingsService.removeDestination(context, destinationId);
  }

  @Get('reminder-rules')
  @TenantAccess('operate')
  @ApiOperation({
    summary: 'Reminders sent to clients before a booking (RF17)',
  })
  listRules(
    @CurrentTenant() context: TenantContext,
  ): Promise<ReminderRuleResponse[]> {
    return this.settingsService.listRules(context);
  }

  @Post('reminder-rules')
  @TenantAccess('administer')
  @ApiOperation({
    summary: 'Add a reminder, in minutes before the booking (60 to 10080)',
    description: 'At most three rules can be active at once.',
  })
  createRule(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: createReminderRuleSchema }) body: CreateReminderRuleDto,
  ): Promise<ReminderRuleResponse> {
    return this.settingsService.createRule(context, body);
  }

  @Patch('reminder-rules/:ruleId')
  @TenantAccess('administer')
  @ApiOperation({
    summary:
      'Change a reminder; it applies to every booking it has not reached',
  })
  updateRule(
    @CurrentTenant() context: TenantContext,
    @Param('ruleId', { schema: idSchema }) ruleId: string,
    @Body({ schema: updateReminderRuleSchema }) body: UpdateReminderRuleDto,
  ): Promise<ReminderRuleResponse> {
    return this.settingsService.updateRule(context, ruleId, body);
  }

  @Delete('reminder-rules/:ruleId')
  @HttpCode(204)
  @TenantAccess('administer')
  @ApiOperation({ summary: 'Remove a reminder' })
  removeRule(
    @CurrentTenant() context: TenantContext,
    @Param('ruleId', { schema: idSchema }) ruleId: string,
  ): Promise<void> {
    return this.settingsService.removeRule(context, ruleId);
  }

  @Get('notification-settings')
  @TenantAccess('operate')
  @ApiOperation({ summary: 'The order of channels tried for a client (RF18)' })
  getSettings(
    @CurrentTenant() context: TenantContext,
  ): NotificationSettingsResponse {
    return this.settingsService.getSettings(context);
  }

  @Put('notification-settings')
  @TenantAccess('administer')
  @ApiOperation({
    summary: 'Set the order of channels tried for a client',
    description:
      'The first channel the client has a contact for is used, then the next ones if it fails. WhatsApp has no adapter yet: messages fall through to the next channel.',
  })
  updateSettings(
    @CurrentTenant() context: TenantContext,
    @Body({ schema: notificationSettingsSchema }) body: NotificationSettingsDto,
  ): Promise<NotificationSettingsResponse> {
    return this.settingsService.updateSettings(context, body);
  }
}
