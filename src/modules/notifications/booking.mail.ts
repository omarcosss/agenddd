import { Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import type { Mailable, MailRenderContext } from '@nestjs/mail';
import {
  bookingParagraphs,
  bookingRows,
  bookingValues,
} from './booking-text.js';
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
    const localized = { ...notification, locale };

    return {
      subject: t(`subject.${notification.kind}`, {
        service: notification.service.name,
        date: bookingValues(localized).shortDate,
      }),
      template: 'booking',
      context: {
        locale,
        paragraphs: bookingParagraphs(localized, t).map((text) => ({ text })),
        rows: bookingRows(localized, t),
        footer: t('footer', { business: notification.tenant.name }),
      },
    };
  }
}
