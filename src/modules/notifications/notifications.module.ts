import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingMail } from './booking.mail.js';
import { EmailChannel } from './email.channel.js';
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
} from './notification-channel.js';
import { Notification } from './notification.entity.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Notification])],
  providers: [
    BookingMail,
    EmailChannel,
    {
      // Add WhatsApp or SMS (RF13) by providing another channel here.
      provide: NOTIFICATION_CHANNELS,
      useFactory: (email: EmailChannel): NotificationChannel[] => [email],
      inject: [EmailChannel],
    },
    NotificationsService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
