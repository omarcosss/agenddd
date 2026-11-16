import { Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module.js';
import { AvailabilityController } from './availability.controller.js';
import { AvailabilityService } from './availability.service.js';
import { OrderDatesController } from './order-dates.controller.js';

@Module({
  imports: [TenantsModule],
  controllers: [AvailabilityController, OrderDatesController],
  providers: [AvailabilityService],
  exports: [AvailabilityService],
})
export class AvailabilityModule {}
