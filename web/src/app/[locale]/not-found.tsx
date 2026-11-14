import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link } from '@/i18n/navigation';

export default async function NotFound() {
  const t = await getTranslations('common.errors');
  return (
    <>
      <PageHeader title={t('notFoundTitle')} description={t('notFoundBody')} />
      <Link href="/">{t('backHome')}</Link>
    </>
  );
}
