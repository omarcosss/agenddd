import { getLocale, getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { Field } from '@/components/form/Field';
import { PageHeader } from '@/components/layout/PageHeader';
import { Link, redirect } from '@/i18n/navigation';
import { getPendingPhone, maskPhone } from '@/lib/auth/pending-phone';
import { resendCodeAction, verifyCodeAction } from '../../actions';
import { ResendCode } from './ResendCode';

/** The second step: the code that was sent by SMS, with a way to ask for another. */
export default async function CodePage() {
  const t = await getTranslations('auth');
  const pending = await getPendingPhone();
  if (!pending) {
    return redirect({ href: '/sign-in', locale: await getLocale() });
  }

  return (
    <>
      <PageHeader
        title={t('codeTitle')}
        description={t('codeSentTo', { phone: maskPhone(pending.phone) })}
      />
      <ActionForm action={verifyCodeAction} submitLabel={t('verify')}>
        <Field
          name="code"
          label={t('code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={12}
          required
        />
      </ActionForm>
      <ResendCode
        action={resendCodeAction}
        resendAt={pending.resendAt}
        label={t('resend')}
      />
      <p>
        <Link href={pending.mode === 'link' ? '/link-phone' : '/sign-in'}>
          {t('changePhone')}
        </Link>
      </p>
    </>
  );
}
