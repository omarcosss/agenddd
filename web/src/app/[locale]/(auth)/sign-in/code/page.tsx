import { getLocale, getTranslations } from 'next-intl/server';
import { ActionForm } from '@/components/form/ActionForm';
import { CodeField } from '@/components/form/CodeField';
import { redirect } from '@/i18n/navigation';
import { getPendingPhone, maskPhone } from '@/lib/auth/pending-phone';
import { resendCodeAction, verifyCodeAction } from '../../actions';
import { AuthHeader } from '../../AuthHeader';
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
      <AuthHeader
        title={t('identTitle')}
        description={t('codeSentTo', { phone: maskPhone(pending.phone) })}
        backHref={pending.mode === 'link' ? '/link-phone' : '/sign-in'}
      />
      <ActionForm
        action={verifyCodeAction}
        submitLabel={t('verify')}
        submitSize="lg"
        fullWidthSubmit
        className="gap-8"
      >
        <CodeField name="code" label={t('codeLabel')} />
      </ActionForm>
      <ResendCode
        action={resendCodeAction}
        resendAt={pending.resendAt}
        label={t('resend')}
      />
    </>
  );
}
