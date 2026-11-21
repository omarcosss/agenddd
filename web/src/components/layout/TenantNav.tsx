import { getTranslations } from 'next-intl/server';
import type { Role } from '@/lib/api';
import { NavLinks, type NavItem } from './NavLinks';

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

  const links: (NavItem & { show: boolean })[] = [
    { href: base, label: t('overview'), icon: 'squares', show: true },
    {
      href: `${base}/calendar`,
      label: t('calendar'),
      icon: 'calendar-days',
      show: staff,
    },
    {
      href: `${base}/bookings`,
      label: t('bookings'),
      icon: 'clipboard',
      show: true,
    },
    {
      href: `${base}/bookings/new`,
      label: t('newBooking'),
      icon: 'plus',
      show: true,
    },
    {
      href: `${base}/quotes`,
      label: t('quotes'),
      icon: 'document',
      show: staff,
    },
    {
      href: `${base}/resources`,
      label: t('resources'),
      icon: 'users',
      show: staff,
    },
    {
      href: `${base}/services`,
      label: t('services'),
      icon: 'tag',
      show: staff,
    },
    {
      href: `${base}/settings`,
      label: t('settings'),
      icon: 'cog',
      show: role === 'owner',
    },
  ];

  return (
    <nav
      aria-label={t('tenant')}
      className={[
        'max-lg:-mx-4 max-lg:overflow-x-auto max-lg:[scrollbar-width:none]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      data-tenant-nav
    >
      <NavLinks
        items={links
          .filter((link) => link.show)
          .map(({ href, label, icon }) => ({ href, label, icon }))}
      />
    </nav>
  );
}
