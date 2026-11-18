import { getTranslations } from 'next-intl/server';
import { signOutAction } from '@/app/[locale]/(auth)/actions';
import {
  changeEmailAction,
  changePhoneAction,
  deleteBusinessAction,
  leaveBusinessAction,
  updateProfileAction,
} from '@/app/[locale]/account/actions';
import { ActionForm } from '@/components/form/ActionForm';
import { Field, SelectField } from '@/components/form/Field';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { FormDialog } from '@/components/ui/FormDialog';
import { Icon, type IconName } from '@/components/ui/Icon';
import { buttonStyles } from '@/components/ui/styles';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import type { MembershipSummary } from '@/lib/api/types';
import { getMe } from '@/lib/api/loaders';
import packageJson from '../../../package.json';
import { AccountDialog } from './AccountDialog';
import { LanguageSelect } from './LanguageSelect';

/**
 * The signed-in person's account in a modal, in four tabs: the profile,
 * the preferences of the app, the businesses they own or go to, and about.
 */
export async function AccountMenu() {
  const t = await getTranslations('account');
  const tCommon = await getTranslations('common');
  const tNav = await getTranslations('nav');
  const { user, memberships } = await getMe();

  const sections: {
    id: string;
    label: string;
    icon: IconName;
    content: React.ReactNode;
  }[] = [
    {
      id: 'profile',
      label: t('tabProfile'),
      icon: 'user-circle',
      content: <ProfilePanel user={user} />,
    },
    {
      id: 'preferences',
      label: t('tabPreferences'),
      icon: 'cog',
      content: <LanguageSelect hint={t('languageHint')} />,
    },
    {
      id: 'businesses',
      label: t('tabBusinesses'),
      icon: 'store',
      content: <BusinessesPanel memberships={memberships} />,
    },
    {
      id: 'about',
      label: t('tabAbout'),
      icon: 'info',
      content: <AboutPanel />,
    },
  ];

  return (
    <AccountDialog
      name={user.name}
      title={t('title')}
      closeLabel={tCommon('close')}
      sections={sections}
      footer={
        <form action={signOutAction}>
          <button
            type="submit"
            className={buttonStyles({
              variant: 'ghost',
              size: 'sm',
              className: '-ml-3 text-danger hover:text-danger max-md:ml-0',
            })}
          >
            <Icon name="sign-out" />
            {tNav('signOut')}
          </button>
        </form>
      }
    />
  );
}

type User = Awaited<ReturnType<typeof getMe>>['user'];

async function ProfilePanel({ user }: { user: User }) {
  const t = await getTranslations('account');
  const tAuth = await getTranslations('auth');
  const tCommon = await getTranslations('common');
  return (
    <>
      <dl className="flex flex-col divide-y divide-line rounded-lg border border-line">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
          <dt className="w-20 text-ink-muted">{tAuth('email')}</dt>
          <dd className="mr-auto min-w-0 flex-1 basis-40 truncate">
            {user.email ?? (
              <span className="text-ink-muted">{t('noEmail')}</span>
            )}
          </dd>
          <dd>
            <FormDialog
              title={user.email ? t('changeEmailTitle') : t('addEmailTitle')}
              triggerLabel={user.email ? t('change') : t('addEmail')}
              triggerIcon={user.email ? 'mail' : 'plus'}
              triggerVariant="ghost"
              triggerSize="sm"
            >
              <p className="text-ink-muted">
                {user.email ? t('changeEmailBody') : t('addEmailBody')}
              </p>
              <ActionForm
                action={changeEmailAction}
                submitLabel={tCommon('save')}
                closeOnSuccess
              >
                <Field
                  name="email"
                  type="email"
                  label={t('newEmail')}
                  autoComplete="email"
                  required
                />
                <Field
                  name="password"
                  type="password"
                  label={user.email ? t('currentPassword') : t('newPassword')}
                  hint={user.email ? undefined : t('newPasswordHint')}
                  autoComplete={
                    user.email ? 'current-password' : 'new-password'
                  }
                  minLength={user.email ? undefined : 8}
                  required
                />
              </ActionForm>
            </FormDialog>
          </dd>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
          <dt className="w-20 text-ink-muted">{t('phone')}</dt>
          <dd className="mr-auto min-w-0 flex-1 basis-40 tabular-nums">
            {user.phone ?? (
              <span className="text-ink-muted">{t('noPhone')}</span>
            )}
          </dd>
          <dd>
            <FormDialog
              title={user.phone ? t('changePhoneTitle') : t('addPhone')}
              triggerLabel={user.phone ? t('change') : t('addPhone')}
              triggerIcon={user.phone ? 'phone' : 'plus'}
              triggerVariant="ghost"
              triggerSize="sm"
            >
              <p className="text-ink-muted">{t('changePhoneBody')}</p>
              <ActionForm
                action={changePhoneAction}
                submitLabel={tAuth('sendCode')}
              >
                <Field
                  name="phone"
                  type="tel"
                  label={t('newPhone')}
                  hint={tAuth('phoneHint')}
                  placeholder={tAuth('phonePlaceholder')}
                  autoComplete="tel"
                  inputMode="tel"
                  maxLength={32}
                  required
                />
              </ActionForm>
            </FormDialog>
          </dd>
        </div>
      </dl>
      <ActionForm action={updateProfileAction} submitLabel={tCommon('save')}>
        <Field
          name="name"
          label={tAuth('name')}
          defaultValue={user.name}
          required
          minLength={2}
          maxLength={80}
        />
        <Field
          name="birthDate"
          type="date"
          label={tAuth('birthDate')}
          defaultValue={user.birthDate ?? ''}
          autoComplete="bday"
          required
        />
        <SelectField
          name="locale"
          label={t('locale')}
          defaultValue={user.locale ?? ''}
          options={[
            { value: '', label: t('localeDefault') },
            ...routing.locales.map((locale) => ({
              value: locale,
              label: tCommon(`languages.${locale}`),
            })),
          ]}
        />
        <SelectField
          name="timezone"
          label={t('timezone')}
          hint={t('timezoneHint')}
          defaultValue={user.timezone ?? ''}
          options={[
            { value: '', label: t('timezoneDefault') },
            ...[
              ...new Set([
                ...Intl.supportedValuesOf('timeZone'),
                ...(user.timezone ? [user.timezone] : []),
              ]),
            ].map((zone) => ({
              value: zone,
              label: zone.replaceAll('_', ' '),
            })),
          ]}
        />
      </ActionForm>
    </>
  );
}

async function BusinessesPanel({
  memberships,
}: {
  memberships: MembershipSummary[];
}) {
  const t = await getTranslations('account');
  const tRoles = await getTranslations('roles');
  const owned = memberships.filter(({ role }) => role === 'owner');
  const visited = memberships.filter(({ role }) => role !== 'owner');

  return (
    <>
      <section aria-labelledby="account-owned" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h4 id="account-owned" className="font-semibold">
              {t('ownedTitle')}
            </h4>
            <p className="text-label text-ink-muted">{t('ownedHint')}</p>
          </div>
          <ButtonLink
            href="/tenants/new"
            variant="secondary"
            size="sm"
            iconStart="plus"
          >
            {t('createBusiness')}
          </ButtonLink>
        </div>
        {owned.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-5 py-4 text-ink-muted">
            {t('ownedEmpty')}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {owned.map(({ tenant }) => (
              <li
                key={tenant.id}
                className="flex flex-wrap items-center gap-3 px-5 py-3"
              >
                <BusinessName slug={tenant.slug} name={tenant.name} />
                <ButtonLink
                  href={`/t/${tenant.slug}/settings`}
                  variant="ghost"
                  size="sm"
                  iconStart="cog"
                >
                  {t('manage')}
                </ButtonLink>
                <FormDialog
                  title={t('deleteTitle', { name: tenant.name })}
                  triggerLabel={t('delete')}
                  triggerIcon="trash"
                  triggerVariant="ghost"
                >
                  <p className="text-ink-muted">{t('deleteBody')}</p>
                  <ActionForm
                    action={deleteBusinessAction.bind(
                      null,
                      tenant.slug,
                      tenant.name,
                    )}
                    submitLabel={t('deleteConfirm')}
                    submitVariant="danger"
                    submitIcon="trash"
                  >
                    <Field
                      name="confirmName"
                      label={t('deleteTypeName', { name: tenant.name })}
                      autoComplete="off"
                      required
                    />
                  </ActionForm>
                </FormDialog>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="account-visited"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-col gap-1">
          <h4 id="account-visited" className="font-semibold">
            {t('visitedTitle')}
          </h4>
          <p className="text-label text-ink-muted">{t('visitedHint')}</p>
        </div>
        {visited.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-5 py-4 text-ink-muted">
            {t('visitedEmpty')}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {visited.map(({ tenant, role }) => (
              <li
                key={tenant.id}
                className="flex flex-wrap items-center gap-3 px-5 py-3"
              >
                <BusinessName slug={tenant.slug} name={tenant.name}>
                  <Badge tone={role === 'staff' ? 'brand' : 'neutral'}>
                    {tRoles(role)}
                  </Badge>
                </BusinessName>
                <ActionForm
                  action={leaveBusinessAction.bind(null, tenant.slug)}
                  submitLabel={t('leave')}
                  submitVariant="ghost"
                  submitSize="sm"
                  submitIcon="sign-out"
                  confirm={{
                    title: t('leaveTitle', { name: tenant.name }),
                    body:
                      role === 'staff' ? t('leaveBodyStaff') : t('leaveBody'),
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function BusinessName({
  slug,
  name,
  children,
}: {
  slug: string;
  name: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mr-auto flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
      <span className="flex flex-wrap items-center gap-2">
        <Link href={`/t/${slug}`} className="font-medium">
          {name}
        </Link>
        {children}
      </span>
      <span className="text-label text-ink-muted">/b/{slug}</span>
    </div>
  );
}

async function AboutPanel() {
  const t = await getTranslations('account');
  const tCommon = await getTranslations('common');
  const upcoming: { icon: IconName; title: string; body: string }[] = [
    {
      icon: 'document',
      title: t('aboutTutorials'),
      body: t('aboutTutorialsBody'),
    },
  ];
  return (
    <>
      <div className="flex flex-col items-start gap-3">
        {/* The lockup as supplied: never recolored or redrawn. */}
        {/* oxlint-disable-next-line nextjs/no-img-element */}
        <img
          src="/brand/agenddd-logo.svg"
          alt={tCommon('appName')}
          width={113}
          height={26}
          className="h-[26px] w-auto"
        />
        <p className="text-ink-muted">{t('aboutBody')}</p>
        <p className="text-label text-ink-muted tabular-nums">
          {t('aboutVersion', { version: packageJson.version })}
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        {upcoming.map((item) => (
          <li
            key={item.title}
            className="flex flex-col gap-2 rounded-lg border border-dashed border-line p-5"
          >
            <span className="flex items-center gap-2 font-medium">
              <Icon name={item.icon} />
              {item.title}
              <Badge>{t('soon')}</Badge>
            </span>
            <p className="text-label text-ink-muted">{item.body}</p>
          </li>
        ))}
      </ul>
      <div className="flex flex-col items-start gap-3 border-t border-line pt-6">
        <p className="text-label font-medium text-ink-muted">
          {t('aboutCredits')}
        </p>
        {/* The maker's mark as supplied: never recolored or redrawn. */}
        {/* oxlint-disable-next-line nextjs/no-img-element */}
        <img
          src="/brand/madeby.svg"
          alt={t('aboutCreditsAlt')}
          width={113}
          height={30}
          className="h-[30px] w-auto"
        />
      </div>
    </>
  );
}
