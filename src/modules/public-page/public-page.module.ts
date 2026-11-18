import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AvailabilityModule } from '../availability/availability.module.js';
import { ServicesModule } from '../services/services.module.js';
import { Tenant } from '../tenants/tenant.entity.js';
import { PublicPageController } from './public-page.controller.js';
import { PublicPageService } from './public-page.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Tenant]),
    AvailabilityModule,
    ServicesModule,
  ],
  controllers: [PublicPageController],
  providers: [PublicPageService],
})
export class PublicPageModule {}
