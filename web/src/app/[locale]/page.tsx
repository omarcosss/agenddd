import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { Link } from '@/i18n/navigation';
import { requireCompleteProfile } from '@/lib/auth/profile';
import { isSignedIn } from '@/lib/auth/session';
import { openTenantAction } from './tenants/actions';

export default async function HomePage() {
  const t = await getTranslations('home');
  const tRoles = await getTranslations('roles');

  if (!(await isSignedIn())) {
    return <PageHeader title={t('title')} description={t('signedOut')} />;
  }
  const { memberships } = await requireCompleteProfile();

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={<Link href="/tenants/new">{t('createBusiness')}</Link>}
      />
      <Section title={t('yourBusinesses')}>
        {memberships.length === 0 ? (
          <EmptyState>{t('noBusinesses')}</EmptyState>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">{t('business')}</th>
                <th scope="col">{t('role')}</th>
              </tr>
            </thead>
            <tbody>
              {memberships.map(({ tenant, role }) => (
                <tr key={tenant.id}>
                  <th scope="row">
                    <Link href={`/t/${tenant.slug}`}>{tenant.name}</Link>
                  </th>
                  <td>{tRoles(role)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
      <Section title={t('openBusiness')}>
        <ActionForm action={openTenantAction} submitLabel={t('open')}>
          <Field
            name="slug"
            label={t('address')}
            hint={t('openBusinessHint')}
            required
          />
        </ActionForm>
      </Section>
    </>
  );
}
