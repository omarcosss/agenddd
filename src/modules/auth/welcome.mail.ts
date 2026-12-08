import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type { Mailable, MailRenderContext } from '@nestjs/mail';
import { MAIL_LOGO } from '../notifications/mail-brand.js';

export interface WelcomeData {
  name: string;
  email: string;
  /** Where the button leads: the web app's sign-in page. */
  url: string;
}

/** The e-mail that confirms a new account. Its text comes from the `mail.welcome` catalog. */
@Injectable()
export class WelcomeMail implements Mailable<WelcomeData> {
  constructor(private readonly i18nService: I18nService) {}

  render(data: WelcomeData, { locale }: MailRenderContext) {
    const t = (key: string, args?: Record<string, string>) =>
      this.i18nService.translate(`mail.${key}`, { locale, args });
    const subject = t('welcome.subject');
    return {
      subject,
      template: 'welcome',
      attachments: [MAIL_LOGO],
      context: {
        locale,
        title: subject,
        preheader: t('welcome.preheader'),
        heading: t('welcome.heading'),
        paragraphs: [
          { text: t('greeting', { name: data.name }) },
          { text: t('welcome.intro', { email: data.email }) },
          { text: t('welcome.next') },
        ],
        url: data.url,
        cta: t('welcome.cta'),
        ignore: t('welcome.ignore'),
        footer: t('welcome.footer'),
      },
    };
  }
}
