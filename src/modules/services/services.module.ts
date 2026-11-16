import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TenantsModule } from '../tenants/tenants.module.js';
import { ResourceService, Service } from './service.entity.js';
import { ServiceCategoriesController } from './service-categories.controller.js';
import { ServiceCategoriesService } from './service-categories.service.js';
import { ServiceCategory } from './service-category.entity.js';
import { ServiceHintsService } from './service-hints.service.js';
import { ServicesController } from './services.controller.js';
import { ServicesService } from './services.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Service, ResourceService, ServiceCategory]),
    TenantsModule,
  ],
  controllers: [ServicesController, ServiceCategoriesController],
  providers: [ServicesService, ServiceHintsService, ServiceCategoriesService],
  exports: [ServicesService],
})
export class ServicesModule {}
