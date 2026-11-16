import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type { Mailable, MailRenderContext } from '@nestjs/mail';
import { renderTemplate } from '../messaging/template-rules.js';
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
    const { priceCents } = notification.service;
    const price =
      priceCents === null
        ? null
        : new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: notification.service.currency,
          }).format(priceCents / 100);

    return {
      subject: t(`subject.${notification.kind}`, {
        service: notification.service.name,
        date,
      }),
      template: 'booking',
      context: {
        locale,
        paragraphs: (notification.template
          ? this.custom(notification, notification.template, locale)
          : [
              t('greeting', { name: notification.recipient.name }),
              t(`intro.${notification.kind}`),
            ]
        ).map((text) => ({ text })),
        // Rows without a value (no resource, a price still to be quoted) are left out.
        rows: [
          { label: t('label.business'), value: notification.tenant.name },
          { label: t('label.service'), value: notification.service.name },
          { label: t('label.resource'), value: notification.resource?.name },
          { label: t('label.client'), value: notification.client.name },
          { label: t('label.when'), value: when },
          { label: t('label.price'), value: price },
        ].filter((row) => row.value),
        footer: t('footer', { business: notification.tenant.name }),
      },
    };
  }

  /** The tenant's template with its placeholders filled, one paragraph per line. */
  private custom(
    notification: BookingNotification,
    template: string,
    locale: string,
  ): string[] {
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(locale, {
        ...options,
        timeZone: notification.timeZone,
      }).format(notification.startsAt);
    return renderTemplate(template, {
      cliente: notification.client.name,
      servico: notification.service.name,
      recurso: notification.resource?.name ?? '',
      data: format({ dateStyle: 'long' }),
      hora: format({ timeStyle: 'short' }),
    })
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
}
