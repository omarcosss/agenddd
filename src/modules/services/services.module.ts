import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TenantsModule } from '../tenants/tenants.module.js';
import { ResourceService, Service } from './service.entity.js';
import { ServiceHintsService } from './service-hints.service.js';
import { ServicesController } from './services.controller.js';
import { ServicesService } from './services.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Service, ResourceService]),
    TenantsModule,
  ],
  controllers: [ServicesController],
  providers: [ServicesService, ServiceHintsService],
  exports: [ServicesService],
})
export class ServicesModule {}
