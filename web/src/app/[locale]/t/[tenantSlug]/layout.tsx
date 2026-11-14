import type { ReactNode } from 'react';
import { TenantNav } from '@/components/layout/TenantNav';
import { getTenant } from '@/lib/api/loaders';

interface TenantLayoutProps {
  children: ReactNode;
  params: Promise<{ tenantSlug: string }>;
}

/** Everything under `/t/<slug>`: resolves the tenant and shows its navigation. */
export default async function TenantLayout({
  children,
  params,
}: TenantLayoutProps) {
  const { tenantSlug } = await params;
  const tenant = await getTenant(tenantSlug);
  return (
    <>
      <p data-tenant-name>{tenant.name}</p>
      <TenantNav slug={tenant.slug} role={tenant.role} />
      {children}
    </>
  );
}
