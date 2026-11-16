import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { Role } from '@/lib/api';

interface TenantNavProps {
  slug: string;
  role: Role | null;
  className?: string;
}

/** Navigation inside a tenant. Management links appear for owners and staff only. */
export async function TenantNav({ slug, role, className }: TenantNavProps) {
  const t = await getTranslations('nav');
  const base = `/t/${slug}`;
  const staff = role === 'owner' || role === 'staff';

  const links = [
    { href: base, label: t('overview'), show: true },
    { href: `${base}/bookings`, label: t('bookings'), show: true },
    { href: `${base}/bookings/new`, label: t('newBooking'), show: true },
    { href: `${base}/quotes`, label: t('quotes'), show: staff },
    { href: `${base}/resources`, label: t('resources'), show: staff },
    { href: `${base}/services`, label: t('services'), show: staff },
    { href: `${base}/settings`, label: t('settings'), show: role === 'owner' },
  ];

  return (
    <nav aria-label={t('tenant')} className={className} data-tenant-nav>
      <ul>
        {links
          .filter((link) => link.show)
          .map((link) => (
            <li key={link.href}>
              <Link href={link.href}>{link.label}</Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}
