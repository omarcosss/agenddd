import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppError } from '../../common/errors/app-error.js';
import { ServicesService } from '../services/services.service.js';
import type { TenantContext } from '../tenants/tenant-context.js';
import { Tenant } from '../tenants/tenant.entity.js';
import type { PublicPageResponse } from './public-page.schemas.js';

/**
 * The public booking page of a tenant: what a visitor sees before signing
 * in. A tenant without a public page answers like one that does not exist.
 */
@Injectable()
export class PublicPageService {
  constructor(
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    private readonly servicesService: ServicesService,
  ) {}

  /**
   * A context for an anonymous visitor: no user, no role, so every service
   * applies the client rules (active services only, minimum notice, horizon).
   */
  async visitorContext(slug: string): Promise<TenantContext> {
    const tenant = await this.tenants.findOneBy({ slug });
    if (!tenant?.publicPageEnabled) {
      throw AppError.notFound('tenant.notFound');
    }
    return { tenant, userId: '', role: null };
  }

  async page(slug: string): Promise<PublicPageResponse> {
    const context = await this.visitorContext(slug);
    const { tenant } = context;
    return {
      tenant: {
        name: tenant.name,
        slug: tenant.slug,
        timezone: tenant.timezone,
        currency: tenant.currency.trim(),
        defaultLocale: tenant.defaultLocale,
        businessDescription: tenant.businessDescription,
        theme: tenant.theme,
        maxBookingAdvanceDays: tenant.maxBookingAdvanceDays,
      },
      services: await this.servicesService.list(context),
    };
  }
}
