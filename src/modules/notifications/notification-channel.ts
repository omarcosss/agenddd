import type {
  NotificationAudience,
  NotificationChannelName,
  NotificationKind,
} from './notification.entity.js';

/** Everything a channel needs to tell one recipient about one booking. */
export interface BookingNotification {
  kind: NotificationKind;
  audience: NotificationAudience;
  /** Language of the message: the client's own, or the tenant's default. */
  locale: string;
  /** Zone to write the time in: the resource's, or the tenant's. */
  timeZone: string;
  /** `address` is an e-mail address or an E.164 number, as the channel expects. */
  recipient: { name: string; address: string };
  tenant: { name: string };
  /** The booking's price; `null` while a quote is pending. */
  service: { name: string; priceCents: number | null; currency: string };
  /** `null` for an order without a resource. */
  resource: { name: string } | null;
  client: { name: string };
  startsAt: Date;
  /** `null` for an order. */
  endsAt: Date | null;
  /** When a quote sent to the client stops being valid. */
  quoteExpiresAt: Date | null;
  /**
   * The tenant's own text for this kind and language, placeholders not yet
   * filled. Absent: the channel writes the system's default message.
   */
  template?: string | null;
}

/**
 * A way to reach a person (RF08, RF13). `send()` resolves once the provider
 * accepted the message and rejects otherwise; trying the next channel,
 * retries and the delivery trail belong to `NotificationsService`.
 */
export interface NotificationChannel {
  /** Stored in `notification.channel`. */
  readonly name: NotificationChannelName;
  send(notification: BookingNotification): Promise<void>;
}

/** A channel that exists in the interface but cannot deliver yet. Its messages go to the next channel. */
export class ChannelUnavailableError extends Error {
  constructor(channel: NotificationChannelName) {
    super(`The ${channel} channel has no adapter yet`);
    this.name = 'ChannelUnavailableError';
  }
}

/** Injection token for the list of registered channels. */
export const NOTIFICATION_CHANNELS = Symbol('NOTIFICATION_CHANNELS');
