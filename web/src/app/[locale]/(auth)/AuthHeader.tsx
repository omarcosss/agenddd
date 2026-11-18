import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';

interface AuthHeaderProps {
  title: string;
  description?: ReactNode;
  /** Where "Back" leads; omitted on the first screen. */
  backHref?: string;
}

/** The top of every identification screen: a way back, then the serif title. */
export async function AuthHeader({
  title,
  description,
  backHref,
}: AuthHeaderProps) {
  const t = await getTranslations('common');
  return (
    <header className="flex flex-col gap-2">
      {backHref ? (
        <Link
          href={backHref}
          className="mb-1 inline-flex w-fit items-center gap-1 text-body font-medium text-ink-muted no-underline hover:text-ink"
        >
          <Icon name="chevron-left" size="sm" />
          {t('back')}
        </Link>
      ) : null}
      <h1 className="font-serif text-display-md">{title}</h1>
      {description ? <p className="text-ink-muted">{description}</p> : null}
    </header>
  );
}
