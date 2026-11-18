import 'server-only';
import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { getTenant } from '@/lib/api/loaders';
import type { Role } from '@/lib/api';

/** Owners and staff run the business; everyone else is a client of it. */
export const isStaff = (role: Role | null | undefined): boolean =>
  role === 'owner' || role === 'staff';

/**
 * The tenant of a management page. A client has no business being there, so
 * they are sent to their own home instead of an error from the API.
 */
export async function requireStaff(slug: string) {
  const tenant = await getTenant(slug);
  if (!isStaff(tenant.role)) {
    redirect({ href: `/t/${slug}`, locale: await getLocale() });
  }
  return tenant;
}
