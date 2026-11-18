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
import { openTenantAction } from './tenants/actions';

export default async function HomePage() {
  const t = await getTranslations('home');
  const tNav = await getTranslations('nav');

  if (!(await isSignedIn())) {
    return (
      <div className="flex flex-col items-center gap-6 py-16 text-center max-md:py-8">
        {/* oxlint-disable-next-line nextjs/no-img-element */}
        <img
          src="/brand/agenddd-icon.svg"
          alt=""
          width={72}
          height={72}
          className="size-18"
        />
        <h1 className="font-serif text-display-xl max-sm:text-display-lg">
          {t('heroTitle')}
        </h1>
        <p className="max-w-[46ch] text-body-lg text-ink-muted">
          {t('signedOut')}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink href="/sign-up" size="lg">
            {tNav('signUp')}
          </ButtonLink>
          <ButtonLink href="/sign-in" variant="secondary" size="lg">
            {tNav('signIn')}
          </ButtonLink>
        </div>
      </div>
    );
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
