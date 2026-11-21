import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { SidebarShell } from '@/components/layout/SidebarShell';
import { TenantNav } from '@/components/layout/TenantNav';
import { Avatar } from '@/components/ui/Avatar';
import { BusinessSelect } from '@/components/ui/BusinessSelect';
import { requireCompleteProfile } from '@/lib/auth/profile';
import { getTenant } from '@/lib/api/loaders';
import { isStaff } from '@/lib/auth/staff';

interface TenantLayoutProps {
  children: ReactNode;
  params: Promise<{ tenantSlug: string }>;
}

/** Everything under `/t/<slug>`: resolves the tenant and shows its navigation beside the page. */
export default async function TenantLayout({
  children,
  params,
}: TenantLayoutProps) {
  const { tenantSlug } = await params;
  const { memberships } = await requireCompleteProfile();
  const tenant = await getTenant(tenantSlug);
  const tRoles = await getTranslations('roles');
  const locale = await getLocale();
  const byName = (list: typeof memberships) =>
    list.toSorted((a, b) => a.tenant.name.localeCompare(b.tenant.name, locale));

  // A client gets no workspace: one narrow column under the business's name.
  if (!isStaff(tenant.role)) {
    return (
      <div className="@container mx-auto flex w-full max-w-[720px] min-w-0 flex-col gap-8">
        {memberships.length > 1 ? (
          <BusinessSelect
            allowCreate={false}
            current={{
              slug: tenant.slug,
              name: tenant.name,
              role: tRoles(tenant.role ?? 'visitor'),
            }}
            options={byName(memberships).map((membership) => ({
              slug: membership.tenant.slug,
              name: membership.tenant.name,
              role: tRoles(membership.role),
            }))}
          />
        ) : (
          <div className="flex items-center gap-3">
            <Avatar name={tenant.name} size="md" />
            <p
              className="min-w-0 truncate text-title font-semibold"
              data-tenant-name
            >
              {tenant.name}
            </p>
          </div>
        )}
        {children}
      </div>
    );
  }
  return (
    <SidebarShell
      aside={
        <>
          <BusinessSelect
            current={{
              slug: tenant.slug,
              name: tenant.name,
              role: tRoles(tenant.role ?? 'visitor'),
            }}
            options={byName(memberships).map((membership) => ({
              slug: membership.tenant.slug,
              name: membership.tenant.name,
              role: tRoles(membership.role),
            }))}
          />
          <TenantNav slug={tenant.slug} role={tenant.role} />
        </>
      }
    >
      <div className="@container mx-auto flex w-full min-w-0 max-w-280 flex-col gap-8">
        {children}
      </div>
    </SidebarShell>
  );
}
