import { getTranslations } from 'next-intl/server';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Icon } from '@/components/ui/Icon';

export default async function NotFound() {
  const t = await getTranslations('common.errors');
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg bg-card px-6 py-10 text-center text-ink-muted">
      <span className="grid size-12 place-items-center rounded-full bg-page">
        <Icon name="search" />
      </span>
      <h1 className="font-serif text-display-sm text-ink">
        {t('notFoundTitle')}
      </h1>
      <p>{t('notFoundBody')}</p>
      <ButtonLink href="/" variant="secondary" iconStart="arrow-left">
        {t('backHome')}
      </ButtonLink>
    </div>
  );
}
