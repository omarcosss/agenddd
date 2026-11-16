import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ResourcesModule } from '../resources/resources.module.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { AgendaController } from './agenda.controller.js';
import { AvailabilityException, WorkingHours } from './agenda.entities.js';
import { AgendaService } from './agenda.service.js';
import { BusinessHoursController } from './business-hours.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([WorkingHours, AvailabilityException]),
    ResourcesModule,
    TenantsModule,
  ],
  controllers: [AgendaController, BusinessHoursController],
  providers: [AgendaService],
})
export class AgendaModule {}
