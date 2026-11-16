import { Inject, Injectable } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import { bookingPlainText } from './booking-text.js';
import type {
  BookingNotification,
  NotificationChannel,
} from './notification-channel.js';
import { SMS_TRANSPORT, type SmsTransport } from './sms-transport.js';

/** Delivers notifications by SMS: the e-mail's text, plain and shortened. */
@Injectable()
export class SmsChannel implements NotificationChannel {
  readonly name = 'sms';

  constructor(
    @Inject(SMS_TRANSPORT) private readonly transport: SmsTransport,
    private readonly i18nService: I18nService,
  ) {}

  async send(notification: BookingNotification): Promise<void> {
    const t = (key: string, args?: Record<string, string>) =>
      this.i18nService.translate(`mail.${key}`, {
        locale: notification.locale,
        args,
      });
    await this.transport.send(
      notification.recipient.address,
      bookingPlainText(notification, t),
    );
  }
}
