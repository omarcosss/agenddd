import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import type { Tenant } from './tenant.entity.js';
import { TenantPolicy } from './tenant.policy.js';
import { STAFF_ROLES, type Role } from './tenants.schemas.js';

/**
 * Who is acting, and in which tenant. Resolved once per request by
 * `TenantPolicy` from the `:tenantSlug` route parameter and the signed-in
 * user, and handed to services, which scope every query by `tenant.id`.
 */
export interface TenantContext {
  tenant: Tenant;
  userId: string;
  /** `null` for a signed-in user who is not (yet) a member. */
  role: Role | null;
}

export const isStaff = (context: Pick<TenantContext, 'role'>): boolean =>
  context.role !== null && STAFF_ROLES.includes(context.role);

/** The shape of a request to a `tenants/:tenantSlug/...` route. */
export interface TenantRequest {
  params: { tenantSlug?: string };
  tenantContext?: TenantContext;
}

const tenantRequest = (context: ExecutionContext): [TenantRequest] => [
  context.switchToHttp().getRequest<TenantRequest>(),
];

/**
 * Declares what a `tenants/:tenantSlug/...` route requires of the caller:
 *
 * - `view`: any signed-in user (clients, and visitors about to book);
 * - `operate`: owner or staff of the tenant;
 * - `administer`: owner of the tenant.
 *
 * A route without it (or `@Public()`) is denied by the authorization guard.
 */
export const TenantAccess = (ability: 'view' | 'operate' | 'administer') =>
  Can(TenantPolicy, ability, tenantRequest);

/** The `TenantContext` that `@TenantAccess()` resolved for this request. */
export const CurrentTenant = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TenantContext => {
    const { tenantContext } = context
      .switchToHttp()
      .getRequest<TenantRequest>();
    if (!tenantContext) {
      throw new Error('@CurrentTenant() needs @TenantAccess() on the route');
    }
    return tenantContext;
  },
);
