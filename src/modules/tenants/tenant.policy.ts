import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-types.js';
import type { TenantContext, TenantRequest } from './tenant-context.js';
import { TenantsService } from './tenants.service.js';

/**
 * Permissions inside a tenant come from the caller's membership there, not
 * from anything global: an owner of one tenant is a stranger in another.
 * Resolving the context here, in the guard, means no handler of a tenant
 * route can run without one.
 */
@Policy()
export class TenantPolicy {
  constructor(private readonly tenantsService: TenantsService) {}

  async view(user: AuthUser | null, request: TenantRequest): Promise<boolean> {
    return (await this.resolve(user, request)) !== null;
  }

  async operate(
    user: AuthUser | null,
    request: TenantRequest,
  ): Promise<boolean> {
    const role = (await this.resolve(user, request))?.role;
    return role === 'owner' || role === 'staff';
  }

  async administer(
    user: AuthUser | null,
    request: TenantRequest,
  ): Promise<boolean> {
    return (await this.resolve(user, request))?.role === 'owner';
  }

  private async resolve(
    user: AuthUser | null,
    request: TenantRequest,
  ): Promise<TenantContext | null> {
    if (!user) {
      return null;
    }
    request.tenantContext ??= await this.tenantsService.resolveContext(
      request.params.tenantSlug ?? '',
      user.id,
    );
    return request.tenantContext;
  }
}
