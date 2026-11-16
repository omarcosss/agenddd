import type { NotificationKind } from './notification.entity.js';

/** Everything a channel needs to tell one person about one booking. */
export interface BookingNotification {
  kind: NotificationKind;
  /** Language of the recipient: their own, or the tenant's default. */
  locale: string;
  /** Zone to write the time in: the resource's, or the tenant's. */
  timeZone: string;
  recipient: { name: string; email: string };
  tenant: { name: string };
  service: { name: string; priceCents: number; currency: string };
  resource: { name: string };
  client: { name: string };
  startsAt: Date;
  endsAt: Date;
  /**
   * The tenant's own text for this kind and language, placeholders not yet
   * filled. Absent: the channel writes the system's default message.
   */
  template?: string | null;
}

/**
 * A way to reach a person (RF08). E-mail is the first; WhatsApp and SMS
 * (RF13) are further implementations registered under the same token.
 * `send()` resolves once the provider accepted the message and rejects
 * otherwise; retries and the delivery trail belong to `NotificationsService`.
 */
export interface NotificationChannel {
  /** Stored in `notification.channel`. */
  readonly name: string;
  send(notification: BookingNotification): Promise<void>;
}

/** Injection token for the list of registered channels. */
export const NOTIFICATION_CHANNELS = Symbol('NOTIFICATION_CHANNELS');
