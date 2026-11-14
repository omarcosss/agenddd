import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type { Mailable, MailRenderContext } from '@nestjs/mail';
import type { BookingNotification } from './notification-channel.js';

/** The e-mail for every booking event. All of its text comes from the `mail` catalog. */
@Injectable()
export class BookingMail implements Mailable<BookingNotification> {
  constructor(private readonly i18nService: I18nService) {}

  render(
    notification: BookingNotification,
    { locale = notification.locale }: MailRenderContext,
  ) {
    const t = (key: string, args?: Record<string, string>) =>
      this.i18nService.translate(`mail.${key}`, { locale, args });

    // RNF06: stored in UTC, written in the zone of the place the booking happens.
    const when = new Intl.DateTimeFormat(locale, {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: notification.timeZone,
    }).format(notification.startsAt);
    const date = new Intl.DateTimeFormat(locale, {
      dateStyle: 'short',
      timeZone: notification.timeZone,
    }).format(notification.startsAt);
    // RNF07: integer cents, formatted with the ISO currency code.
    const price = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: notification.service.currency,
    }).format(notification.service.priceCents / 100);

    return {
      subject: t(`subject.${notification.kind}`, {
        service: notification.service.name,
        date,
      }),
      template: 'booking',
      context: {
        locale,
        greeting: t('greeting', { name: notification.recipient.name }),
        intro: t(`intro.${notification.kind}`),
        rows: [
          { label: t('label.business'), value: notification.tenant.name },
          { label: t('label.service'), value: notification.service.name },
          { label: t('label.resource'), value: notification.resource.name },
          { label: t('label.client'), value: notification.client.name },
          { label: t('label.when'), value: when },
          { label: t('label.price'), value: price },
        ],
        footer: t('footer', { business: notification.tenant.name }),
      },
    };
  }
}
