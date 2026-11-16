import { getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field, SelectField } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Section } from '@/components/layout/Section';
import { api } from '@/lib/api';
import { getTenant, orNotFound } from '@/lib/api/loaders';
import { TenantFields } from '../../../tenants/TenantFields';
import {
  addMemberAction,
  removeMemberAction,
  updateTenantAction,
} from '../actions';
import { MessageTemplates } from './MessageTemplates';

const ROLES = ['owner', 'staff', 'client'] as const;

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const t = await getTranslations('tenant');
  const tMembers = await getTranslations('members');
  const tRoles = await getTranslations('roles');
  const tCommon = await getTranslations('common');
  const tenant = await getTenant(tenantSlug);
  const members = await orNotFound(api.members.list(tenant.slug));
  const owner = tenant.role === 'owner';

  return (
    <>
      <PageHeader title={t('settingsTitle')} />
      {owner ? (
        <ActionForm
          action={updateTenantAction.bind(null, tenant.slug)}
          submitLabel={tCommon('save')}
        >
          <TenantFields tenant={tenant} />
        </ActionForm>
      ) : null}
      {owner ? <MessageTemplates tenant={tenant} /> : null}

      <Section title={tMembers('title')}>
        <table>
          <thead>
            <tr>
              <th scope="col">{tMembers('name')}</th>
              <th scope="col">{tMembers('email')}</th>
              <th scope="col">{tMembers('role')}</th>
              {owner ? <th scope="col">{tCommon('actions')}</th> : null}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.userId}>
                <th scope="row">{member.name}</th>
                <td>{member.email}</td>
                <td>{tRoles(member.role)}</td>
                {owner ? (
                  <td>
                    <ActionForm
                      action={removeMemberAction.bind(
                        null,
                        tenant.slug,
                        member.userId,
                      )}
                      submitLabel={tCommon('remove')}
                      aria-label={`${tCommon('remove')}: ${member.name}`}
                    />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {owner ? (
          <>
            <h3>{tMembers('addTitle')}</h3>
            <ActionForm
              action={addMemberAction.bind(null, tenant.slug)}
              submitLabel={tCommon('add')}
            >
              <Field
                name="email"
                type="email"
                label={tMembers('email')}
                hint={tMembers('addHint')}
                required
              />
              <SelectField
                name="role"
                label={tMembers('role')}
                defaultValue="staff"
                options={ROLES.map((role) => ({
                  value: role,
                  label: tRoles(role),
                }))}
              />
            </ActionForm>
          </>
        ) : null}
      </Section>
    </>
  );
}
