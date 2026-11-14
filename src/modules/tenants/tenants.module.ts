import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Membership } from './membership.entity.js';
import { Tenant } from './tenant.entity.js';
import { TenantPolicy } from './tenant.policy.js';
import { TenantsController } from './tenants.controller.js';
import { TenantsService } from './tenants.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Tenant, Membership])],
  controllers: [TenantsController],
  providers: [TenantsService, TenantPolicy],
  exports: [TenantsService],
})
export class TenantsModule {}
