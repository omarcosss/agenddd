import { getLocale, getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { redirect } from '@/i18n/navigation';
import { requireCompleteProfile } from '@/lib/auth/profile';
import { isSignedIn } from '@/lib/auth/session';
import { isStaff } from '@/lib/auth/staff';
import { Landing } from './_landing/Landing';
import { openTenantAction } from './tenants/actions';

/** Signed out, `/` is the landing page: give it a description to share. */
export async function generateMetadata() {
  const t = await getTranslations('landing');
  return { description: t('metaDescription') };
}

export default async function HomePage() {
  const t = await getTranslations('home');

  if (!(await isSignedIn())) {
    return <Landing />;
  }
  const { memberships } = await requireCompleteProfile();
  const locale = await getLocale();
  // Straight into a business: the dashboard for one you run, your bookings
  // otherwise. Businesses you run come first, then alphabetical.
  const [first] = memberships.toSorted(
    (a, b) =>
      Number(isStaff(b.role)) - Number(isStaff(a.role)) ||
      a.tenant.name.localeCompare(b.tenant.name, locale),
  );
  if (first) redirect({ href: `/t/${first.tenant.slug}`, locale });

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('businessesIntro')}
        actions={
          <ButtonLink href="/tenants/new" iconStart="plus">
            {t('createBusiness')}
          </ButtonLink>
        }
      />
      <EmptyState icon="store">{t('noBusinesses')}</EmptyState>
      <Section title={t('openBusiness')} description={t('openBusinessHint')}>
        <ActionForm
          action={openTenantAction}
          submitLabel={t('open')}
          submitVariant="secondary"
          layout="inline"
        >
          <Field
            name="slug"
            label={t('address')}
            placeholder="studio-demo"
            required
          />
        </ActionForm>
      </Section>
    </>
  );
}
