import { getTranslations } from 'next-intl/server';
import { tableStyles } from '@/components/ui/styles';
import { ActionForm } from '@/components/form/ActionForm';
import { Field, SelectField } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Accordion, AccordionItem } from '@/components/ui/Accordion';
import { FormDialog } from '@/components/ui/FormDialog';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { Link } from '@/i18n/navigation';
import { Section } from '@/components/layout/Section';
import { api } from '@/lib/api';
import { orNotFound } from '@/lib/api/loaders';
import { requireStaff } from '@/lib/auth/staff';
import {
  TenantBasicsFields,
  TenantMessagingFields,
  TenantOrderFields,
  TenantRulesFields,
} from '../../../tenants/TenantFields';
import {
  addMemberAction,
  removeMemberAction,
  updateTenantBasicsAction,
  updateTenantMessagingAction,
  updateTenantOrdersAction,
  updateTenantRulesAction,
} from '../actions';
import { ShareLink } from '@/components/ui/ShareLink';
import { publicPageUrl } from '@/lib/public-url';
import { MessageTemplates } from './MessageTemplates';
import { PublicPageSwitch } from './PublicPageSwitch';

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
  const tPublic = await getTranslations('publicPage.settings');
  const tenant = await requireStaff(tenantSlug);
  const members = await orNotFound(api.members.list(tenant.slug));
  const owner = tenant.role === 'owner';

  return (
    <>
      <PageHeader title={t('settingsTitle')} />
      {owner ? (
        <nav aria-label={t('settingsSections')} data-settings-nav>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
            <li>
              <Link
                href={`/t/${tenant.slug}/settings/hours`}
                className="flex items-center gap-4 rounded-lg bg-card p-5 font-medium text-ink no-underline transition-colors duration-150 hover:bg-card-hover [&>span:nth-child(2)]:flex-1 [&>svg:last-child]:text-ink-subtle"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-brand-soft text-brand-ink">
                  <Icon name="clock" />
                </span>
                <span>{t('businessHoursLink')}</span>
                <Icon name="chevron-right" />
              </Link>
            </li>
            <li>
              <Link
                href={`/t/${tenant.slug}/settings/notifications`}
                className="flex items-center gap-4 rounded-lg bg-card p-5 font-medium text-ink no-underline transition-colors duration-150 hover:bg-card-hover [&>span:nth-child(2)]:flex-1 [&>svg:last-child]:text-ink-subtle"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-brand-soft text-brand-ink">
                  <Icon name="bell" />
                </span>
                <span>{t('notificationsLink')}</span>
                <Icon name="chevron-right" />
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
      {owner ? (
        <Section
          title={tPublic('title')}
          description={tPublic('description')}
          id="public-page"
        >
          <PublicPageSwitch
            slug={tenant.slug}
            enabled={tenant.publicPageEnabled}
          />
          {tenant.publicPageEnabled ? (
            <ShareLink
              url={await publicPageUrl(tenant.slug, tenant.defaultLocale)}
              title={tenant.name}
              surface="page"
            />
          ) : null}
        </Section>
      ) : null}
      {owner ? (
        <Section title={t('generalTitle')} description={`/${tenant.slug}`}>
          <Accordion defaultExpanded={['basics']}>
            <AccordionItem id="basics" title={t('groupBasics')}>
              <ActionForm
                action={updateTenantBasicsAction.bind(null, tenant.slug)}
                submitLabel={tCommon('save')}
                columns={2}
              >
                <TenantBasicsFields tenant={tenant} />
              </ActionForm>
            </AccordionItem>
            <AccordionItem id="rules" title={t('groupRules')}>
              <ActionForm
                action={updateTenantRulesAction.bind(null, tenant.slug)}
                submitLabel={tCommon('save')}
                columns={2}
              >
                <TenantRulesFields tenant={tenant} />
              </ActionForm>
            </AccordionItem>
            <AccordionItem id="orders" title={t('groupOrders')}>
              <ActionForm
                action={updateTenantOrdersAction.bind(null, tenant.slug)}
                submitLabel={tCommon('save')}
                columns={2}
              >
                <TenantOrderFields tenant={tenant} />
              </ActionForm>
            </AccordionItem>
            <AccordionItem id="messages" title={t('groupMessages')}>
              <div className="flex flex-col gap-8">
                <ActionForm
                  action={updateTenantMessagingAction.bind(null, tenant.slug)}
                  submitLabel={tCommon('save')}
                  columns={2}
                >
                  <TenantMessagingFields tenant={tenant} />
                </ActionForm>
                <MessageTemplates tenant={tenant} />
              </div>
            </AccordionItem>
          </Accordion>
        </Section>
      ) : null}

      <Section title={tMembers('title')}>
        <div className="overflow-x-auto">
          <table className={tableStyles}>
            <thead>
              <tr>
                <th scope="col">{tMembers('name')}</th>
                <th scope="col">{tMembers('email')}</th>
                <th scope="col">{tMembers('role')}</th>
                {owner ? (
                  <th scope="col">
                    <span className="sr-only">{tCommon('actions')}</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.userId}>
                  <th scope="row">
                    <span className="flex flex-wrap items-center gap-3">
                      <Avatar name={member.name} size="sm" />
                      {member.name}
                    </span>
                  </th>
                  <td className="text-ink-muted">{member.email}</td>
                  <td>
                    <Badge
                      tone={member.role === 'client' ? 'neutral' : 'brand'}
                    >
                      {tRoles(member.role)}
                    </Badge>
                  </td>
                  {owner ? (
                    <td className="whitespace-nowrap text-right">
                      <ActionForm
                        action={removeMemberAction.bind(
                          null,
                          tenant.slug,
                          member.userId,
                        )}
                        submitLabel={tCommon('remove')}
                        submitVariant="danger"
                        submitIcon="trash"
                        iconOnly
                        aria-label={`${tCommon('remove')}: ${member.name}`}
                        confirm={{
                          title: tCommon('removeConfirm', {
                            name: member.name,
                          }),
                          body: tMembers('removeBody'),
                        }}
                      />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {owner ? (
          <div>
            <FormDialog
              title={tMembers('addTitle')}
              triggerLabel={tMembers('addTitle')}
              triggerIcon="plus"
            >
              <ActionForm
                action={addMemberAction.bind(null, tenant.slug)}
                submitLabel={tCommon('add')}
                closeOnSuccess
              >
                <Field
                  name="email"
                  type="email"
                  label={tMembers('email')}
                  tip={tMembers('addHint')}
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
            </FormDialog>
          </div>
        ) : null}
      </Section>
    </>
  );
}
