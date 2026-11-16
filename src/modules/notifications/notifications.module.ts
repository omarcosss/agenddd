import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { Env } from '../../config/env.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { BookingMail } from './booking.mail.js';
import { EmailChannel } from './email.channel.js';
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
} from './notification-channel.js';
import { NotificationDestination } from './notification-destination.entity.js';
import { NotificationSettingsController } from './notification-settings.controller.js';
import { NotificationSettingsService } from './notification-settings.service.js';
import { Notification } from './notification.entity.js';
import { NotificationsService } from './notifications.service.js';
import { ReminderRule } from './reminder-rule.entity.js';
import { SmsChannel } from './sms.channel.js';
import {
  LogSmsTransport,
  SMS_TRANSPORT,
  TwilioSmsTransport,
  type SmsTransport,
} from './sms-transport.js';
import { WhatsAppChannel } from './whatsapp.channel.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      NotificationDestination,
      ReminderRule,
    ]),
    TenantsModule,
  ],
  controllers: [NotificationSettingsController],
  providers: [
    BookingMail,
    EmailChannel,
    SmsChannel,
    WhatsAppChannel,
    {
      // `log` in development and tests: nothing leaves the machine.
      provide: SMS_TRANSPORT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): SmsTransport =>
        config.get('SMS_TRANSPORT', { infer: true }) === 'twilio'
          ? TwilioSmsTransport.fromCredentials(
              config.get('TWILIO_ACCOUNT_SID', { infer: true })!,
              config.get('TWILIO_AUTH_TOKEN', { infer: true })!,
              config.get('TWILIO_SMS_FROM', { infer: true })!,
            )
          : new LogSmsTransport(),
    },
    {
      provide: NOTIFICATION_CHANNELS,
      useFactory: (
        email: EmailChannel,
        sms: SmsChannel,
        whatsapp: WhatsAppChannel,
      ): NotificationChannel[] => [email, sms, whatsapp],
      inject: [EmailChannel, SmsChannel, WhatsAppChannel],
    },
    NotificationsService,
    NotificationSettingsService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
