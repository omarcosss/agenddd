import { Injectable } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import { BookingMail } from './booking.mail.js';
import type {
  BookingNotification,
  NotificationChannel,
} from './notification-channel.js';

/** Delivers notifications by e-mail, through whichever transport `MAIL_TRANSPORT` selects. */
@Injectable()
export class EmailChannel implements NotificationChannel {
  readonly name = 'email';

  constructor(private readonly mailer: Mailer) {}

  async send(notification: BookingNotification): Promise<void> {
    await this.mailer.send(BookingMail, {
      to: {
        name: notification.recipient.name,
        address: notification.recipient.address,
      },
      data: notification,
      locale: notification.locale,
      // The delivery trail retries across restarts; one attempt per dispatch.
      retry: false,
    });
  }
}
