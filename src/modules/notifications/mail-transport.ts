import {
  FileMailTransport,
  LogMailTransport,
  ResendTransport,
  SendGridTransport,
  SmtpTransport,
  type MailTransport,
} from '@nestjs/mail';
import type { Env } from '../../config/env.js';

/**
 * The transport for this environment. `log` and `file` reach nobody and are
 * for development; credentials of the others are checked by `validateEnv()`.
 */
export function mailTransport(
  env: Pick<
    Env,
    | 'MAIL_TRANSPORT'
    | 'MAIL_DIRECTORY'
    | 'SMTP_URL'
    | 'RESEND_API_KEY'
    | 'SENDGRID_API_KEY'
  >,
): MailTransport {
  switch (env.MAIL_TRANSPORT) {
    case 'file':
      return new FileMailTransport({ directory: env.MAIL_DIRECTORY });
    case 'smtp':
      return new SmtpTransport({ url: env.SMTP_URL!, pool: true });
    case 'resend':
      return new ResendTransport({ apiKey: env.RESEND_API_KEY! });
    case 'sendgrid':
      return new SendGridTransport({ apiKey: env.SENDGRID_API_KEY! });
    case 'log':
      return new LogMailTransport();
  }
}
