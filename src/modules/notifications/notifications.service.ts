import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { DataSource, type EntityManager } from 'typeorm';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { SUPPORTED_LOCALES, type Env } from '../../config/env.js';
import { maskPhone } from '../auth/phone.js';
import { User } from '../users/user.entity.js';
import {
  NOTIFICATION_CHANNELS,
  type BookingNotification,
  type NotificationChannel,
} from './notification-channel.js';
import { NotificationDestination } from './notification-destination.entity.js';
import {
  Notification,
  type NotificationAudience,
  type NotificationChannelName,
  type NotificationKind,
} from './notification.entity.js';

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 25;
/** Recorded on a client notification that no channel of the tenant's order can reach. */
export const NO_CONTACT = 'no_contact';

/** What enqueueing needs to know about a booking. */
export interface NotifiableBooking {
  id: string;
  tenantId: string;
  clientId: string;
  startsAt: Date;
}

/**
 * Who hears about each event (RF08, RF18). Reminders go to the client only,
 * and are queued by `enqueueReminders`. Who hears of a declined quote
 * depends on who declined it, so that event always names its audience.
 */
const AUDIENCES: Record<NotificationKind, NotificationAudience[]> = {
  booking_confirmed: ['client', 'establishment'],
  booking_rescheduled: ['client', 'establishment'],
  booking_cancelled: ['client', 'establishment'],
  booking_reminder: ['client'],
  booking_quote_requested: ['client', 'establishment'],
  booking_quote_sent: ['client'],
  booking_quote_declined: [],
  booking_quote_expired: ['client', 'establishment'],
};

export interface EnqueueOptions {
  /** Overrides who hears about the event. */
  audiences?: NotificationAudience[];
  /** Part of the deduplication key: one notification per event, per recipient. */
  occurredAt?: Date;
  /** For a reminder: its key and its rule. */
  dedupeKey?: string;
  reminderRuleId?: string;
}

/** A client's ways to be reached. */
interface Contact {
  email: string | null;
  phone: string | null;
}

/** The address a channel uses for a client, or `null` when the client has none for it. */
function addressFor(
  channel: NotificationChannelName,
  contact: Contact,
): string | null {
  return channel === 'email'
    ? (contact.email ?? null)
    : (contact.phone ?? null);
}

/** The channels of the tenant's order that can reach the client, in that order. */
export function reachableChannels(
  priority: readonly NotificationChannelName[],
  contact: Contact,
): NotificationChannelName[] {
  return priority.filter((channel) => addressFor(channel, contact) !== null);
}

interface PendingRow {
  id: string;
  kind: NotificationKind;
  audience: NotificationAudience;
  channel: NotificationChannelName;
  attempts: number;
  dedupe_key: string;
  recipient_address: string | null;
  booking_status: string;
  starts_at: Date;
  ends_at: Date | null;
  price_cents: number | null;
  currency: string;
  quote_expires_at: Date | null;
  tenant_name: string;
  tenant_timezone: string;
  tenant_locale: string;
  client_channel_priority: NotificationChannelName[];
  resource_name: string | null;
  resource_timezone: string | null;
  service_name: string;
  client_name: string;
  client_email: string | null;
  client_phone: string | null;
  client_locale: string | null;
  destination_label: string | null;
  template_body: string | null;
}

/**
 * Notifications are written to the `notification` table in the same
 * transaction as the booking change, and sent afterwards. The table is the
 * delivery trail (RF08): what was sent to whom, by which channel, how often
 * it was tried and what failed, so a message survives a crash and can be
 * sent again.
 *
 * The client is reached through the tenant's channel order: the first
 * channel the client has a contact for, then the next ones if it fails. The
 * establishment is reached at each of its active destinations, by the
 * destination's own channel.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly workerEnabled: boolean;

  constructor(
    private readonly dataSource: DataSource,
    @Inject(NOTIFICATION_CHANNELS)
    private readonly channels: NotificationChannel[],
    config: ConfigService<Env, true>,
  ) {
    this.workerEnabled = config.get('NOTIFICATIONS_WORKER_ENABLED', {
      infer: true,
    });
  }

  /**
   * Queues the notifications of an event: one for the client, and one per
   * active destination of the establishment, as `AUDIENCES` says. A client
   * that no channel can reach gets a `skipped` row, so the trail shows it.
   * Idempotent through `dedupe_key`.
   */
  async enqueue(
    manager: EntityManager,
    booking: NotifiableBooking,
    kind: NotificationKind,
    options: EnqueueOptions = {},
  ): Promise<void> {
    const audiences = options.audiences ?? AUDIENCES[kind];
    const occurredAt = (options.occurredAt ?? new Date()).toISOString();
    const base = {
      tenantId: booking.tenantId,
      bookingId: booking.id,
      kind,
      reminderRuleId: options.reminderRuleId ?? null,
    };
    const rows: Partial<Notification>[] = [];

    if (audiences.includes('client')) {
      const [tenant] = await manager.query<
        { client_channel_priority: NotificationChannelName[] }[]
      >('SELECT "client_channel_priority" FROM "tenant" WHERE "id" = $1', [
        booking.tenantId,
      ]);
      const client = await manager.findOneBy(User, { id: booking.clientId });
      const priority = tenant?.client_channel_priority ?? ['email'];
      const [first] = reachableChannels(priority, {
        email: client?.email ?? null,
        phone: client?.phone ?? null,
      });
      rows.push({
        ...base,
        audience: 'client',
        recipientId: booking.clientId,
        channel: first ?? priority[0] ?? 'email',
        ...(first === undefined && {
          status: 'skipped' as const,
          lastError: NO_CONTACT,
        }),
        dedupeKey:
          options.dedupeKey ??
          [kind, booking.id, 'client', booking.clientId, occurredAt].join(':'),
      });
    }

    if (audiences.includes('establishment')) {
      const destinations = await tenantScope(
        manager,
        NotificationDestination,
        booking.tenantId,
      ).find({ where: { active: true } });
      for (const destination of destinations) {
        rows.push({
          ...base,
          audience: 'establishment',
          recipientId: null,
          recipientAddress: destination.address,
          channel: destination.channel,
          dedupeKey: [
            kind,
            booking.id,
            'destination',
            destination.id,
            occurredAt,
          ].join(':'),
        });
      }
    }

    if (rows.length > 0) {
      await manager
        .createQueryBuilder()
        .insert()
        .into(Notification)
        .values(rows)
        .orIgnore()
        .execute();
    }
  }

  /** Sends what is queued without making the caller wait. No-op when this instance is not a worker. */
  dispatchSoon(): void {
    if (this.workerEnabled) {
      void this.dispatchPending().catch((error: unknown) =>
        this.logger.error(error),
      );
    }
  }

  @Interval('notifications-dispatch', 30_000)
  protected async dispatchOnSchedule(): Promise<void> {
    if (this.workerEnabled) {
      await this.dispatchPending();
    }
  }

  @Interval('notifications-reminders', 60_000)
  protected async remindOnSchedule(): Promise<void> {
    if (this.workerEnabled) {
      await this.enqueueReminders();
      await this.dispatchPending();
    }
  }

  /**
   * Queues the reminders that are due (RF17): for every active rule of a
   * tenant, each confirmed booking whose reminder moment has come and that
   * has not had that reminder yet. Nothing is queued ahead of time, so a
   * changed rule applies to every booking it has not reached.
   *
   * - Each tenant's bookings are looked up only up to its largest active
   *   offset, through the `(tenant_id, starts_at)` index.
   * - A reminder whose moment had passed when the booking became firm
   *   (created, moved, or its quote accepted) is not sent late.
   * - The key `reminder:{booking}:{offset}:{starts_at epoch}` makes it once
   *   per booking, rule and time: a moved booking gets the reminder of its
   *   new time, and never the one of the old.
   */
  async enqueueReminders(now = new Date()): Promise<number> {
    const due: (NotifiableBooking & {
      ruleId: string;
      dedupeKey: string;
    })[] = await this.dataSource.query(
      `WITH "window" AS (
         SELECT "tenant_id", max("offset_minutes") AS "offset_minutes"
           FROM "reminder_rule" WHERE "active" GROUP BY "tenant_id"
       ), "due" AS (
         SELECT b."id", b."tenant_id", b."client_id", b."starts_at", r."id" AS "rule_id",
                'reminder:' || b."id" || ':' || r."offset_minutes" || ':'
                  || floor(extract(epoch FROM b."starts_at"))::bigint AS "dedupe_key"
           FROM "window" w
           JOIN "booking" b ON b."tenant_id" = w."tenant_id"
                           AND b."starts_at" > $1
                           AND b."starts_at" <= $1::timestamptz + make_interval(mins => w."offset_minutes")
           JOIN "reminder_rule" r ON r."tenant_id" = b."tenant_id" AND r."active"
          WHERE b."status" = 'confirmed'
            AND b."starts_at" - make_interval(mins => r."offset_minutes") <= $1
            AND b."starts_at" - make_interval(mins => r."offset_minutes") >= b."scheduled_at"
       )
       SELECT d."id", d."tenant_id" AS "tenantId", d."client_id" AS "clientId",
              d."starts_at" AS "startsAt", d."rule_id" AS "ruleId", d."dedupe_key" AS "dedupeKey"
         FROM "due" d
        WHERE NOT EXISTS (SELECT 1 FROM "notification" n WHERE n."dedupe_key" = d."dedupe_key")`,
      [now],
    );
    for (const booking of due) {
      await this.enqueue(this.dataSource.manager, booking, 'booking_reminder', {
        dedupeKey: booking.dedupeKey,
        reminderRuleId: booking.ruleId,
      });
    }
    return due.length;
  }

  /**
   * Claims a batch of due notifications and sends them. Claiming pushes
   * `next_attempt_at` forward in the same statement that selects the rows
   * (`FOR UPDATE SKIP LOCKED`), so several instances never send one twice,
   * and a crash mid-send only delays the retry.
   */
  async dispatchPending(
    limit = BATCH_SIZE,
  ): Promise<{ sent: number; failed: number }> {
    const claimed: unknown = await this.dataSource.query(
      `UPDATE "notification"
          SET "attempts" = "attempts" + 1,
              "next_attempt_at" = now() + make_interval(mins => 5 * ("attempts" + 1))
        WHERE "id" IN (
              SELECT "id" FROM "notification"
               WHERE "status" = 'pending' AND "next_attempt_at" <= now()
               ORDER BY "next_attempt_at"
               LIMIT $1
                 FOR UPDATE SKIP LOCKED)
        RETURNING "id"`,
      [limit],
    );
    const ids = rowsOf<{ id: string }>(claimed).map((row) => row.id);
    if (ids.length === 0) {
      return { sent: 0, failed: 0 };
    }

    // The worker is the one reader that spans tenants: it processes a queue,
    // and each row is joined to its own tenant's data through composite keys.
    const rows: PendingRow[] = await this.dataSource.query(
      `SELECT n."id", n."kind", n."audience", n."channel", n."attempts", n."dedupe_key",
              n."recipient_address",
              b."status" AS booking_status, b."starts_at", b."ends_at",
              b."price_cents", b."currency", b."quote_expires_at",
              t."name" AS tenant_name, t."timezone" AS tenant_timezone,
              t."default_locale" AS tenant_locale, t."client_channel_priority",
              r."name" AS resource_name, r."timezone" AS resource_timezone,
              s."name" AS service_name,
              c."name" AS client_name, c."email" AS client_email, c."phone" AS client_phone,
              c."locale" AS client_locale,
              d."label" AS destination_label,
              nt."body" AS template_body
         FROM "notification" n
         JOIN "booking" b ON b."tenant_id" = n."tenant_id" AND b."id" = n."booking_id"
         JOIN "tenant" t ON t."id" = n."tenant_id"
         LEFT JOIN "resource" r ON r."tenant_id" = b."tenant_id" AND r."id" = b."resource_id"
         JOIN "service" s ON s."tenant_id" = b."tenant_id" AND s."id" = b."service_id"
         JOIN "user" c ON c."id" = b."client_id"
         LEFT JOIN "notification_destination" d
                ON d."tenant_id" = n."tenant_id" AND d."channel" = n."channel"
               AND d."address" = n."recipient_address" AND n."audience" = 'establishment'
         -- The tenant's own words are for the client; the establishment gets the default text.
         LEFT JOIN "notification_template" nt
                ON nt."tenant_id" = n."tenant_id" AND nt."kind" = n."kind"
               AND nt."locale" = COALESCE(c."locale", t."default_locale")
               AND t."custom_messages_enabled" AND n."audience" = 'client'
        WHERE n."id" = ANY($1)
        ORDER BY n."created_at"`,
      [ids],
    );

    let sent = 0;
    let failed = 0;
    for (const row of rows) {
      if (isObsoleteReminder(row)) {
        await this.dataSource.manager.delete(Notification, { id: row.id });
        continue;
      }
      const outcome = await this.deliver(row);
      if (outcome === 'sent') {
        sent += 1;
      } else if (outcome === 'failed') {
        failed += 1;
      }
    }
    return { sent, failed };
  }

  /** Tries the row's channel and, for a client, the next ones of the tenant's order. */
  private async deliver(
    row: PendingRow,
  ): Promise<'sent' | 'failed' | 'skipped'> {
    const attempts =
      row.audience === 'client'
        ? this.clientAttempts(row)
        : row.recipient_address
          ? [{ channel: row.channel, address: row.recipient_address }]
          : [];
    if (attempts.length === 0) {
      await this.dataSource.manager.update(
        Notification,
        { id: row.id },
        { status: 'skipped', lastError: NO_CONTACT },
      );
      return 'skipped';
    }

    const errors: string[] = [];
    for (const { channel, address } of attempts) {
      try {
        await this.channelFor(channel).send(
          toBookingNotification(row, address),
        );
        await this.dataSource.manager.update(
          Notification,
          { id: row.id },
          {
            status: 'sent',
            channel,
            recipientAddress: address,
            sentAt: new Date(),
            lastError: errors.length > 0 ? errors.join('; ') : null,
          },
        );
        return 'sent';
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`${channel}: ${message}`);
        this.logger.warn(
          `Notification ${row.id} not sent by ${channel} to ${mask(channel, address)} (attempt ${row.attempts}): ${message}`,
        );
      }
    }
    await this.dataSource.manager.update(
      Notification,
      { id: row.id },
      {
        lastError: errors.join('; ').slice(0, 500),
        ...(row.attempts >= MAX_ATTEMPTS && { status: 'failed' as const }),
      },
    );
    return 'failed';
  }

  /** The client's channels from the one chosen when queued, in the tenant's order. */
  private clientAttempts(
    row: PendingRow,
  ): { channel: NotificationChannelName; address: string }[] {
    const contact = { email: row.client_email, phone: row.client_phone };
    const reachable = reachableChannels(row.client_channel_priority, contact);
    const start = Math.max(reachable.indexOf(row.channel), 0);
    return reachable
      .slice(start)
      .map((channel) => ({ channel, address: addressFor(channel, contact)! }));
  }

  private channelFor(name: string): NotificationChannel {
    const channel = this.channels.find((candidate) => candidate.name === name);
    if (!channel) {
      throw new Error(`No notification channel named "${name}" is registered`);
    }
    return channel;
  }
}

/** Contact data never reaches the log whole (RNF15). */
function mask(channel: NotificationChannelName, address: string): string {
  if (channel !== 'email') {
    return maskPhone(address);
  }
  const [user = '', domain = ''] = address.split('@');
  return `${user.slice(0, 1)}***@${domain}`;
}

/** A reminder for a booking that was cancelled or moved since it was queued. */
function isObsoleteReminder(row: PendingRow): boolean {
  if (row.kind !== 'booking_reminder') {
    return false;
  }
  const startsAt = new Date(row.starts_at);
  const epoch = String(Math.floor(startsAt.getTime() / 1000));
  return (
    row.booking_status !== 'confirmed' ||
    !(
      row.dedupe_key.endsWith(`:${epoch}`) ||
      row.dedupe_key.endsWith(startsAt.toISOString())
    )
  );
}

function toBookingNotification(
  row: PendingRow,
  address: string,
): BookingNotification {
  const client = row.audience === 'client';
  const preferred = client
    ? (row.client_locale ?? row.tenant_locale)
    : row.tenant_locale;
  return {
    kind: row.kind,
    audience: row.audience,
    locale: (SUPPORTED_LOCALES as readonly string[]).includes(preferred)
      ? preferred
      : row.tenant_locale,
    timeZone: row.resource_timezone ?? row.tenant_timezone,
    recipient: {
      name: client
        ? row.client_name
        : (row.destination_label ?? row.tenant_name),
      address,
    },
    tenant: { name: row.tenant_name },
    service: {
      name: row.service_name,
      priceCents: row.price_cents,
      currency: row.currency.trim(),
    },
    resource: row.resource_name === null ? null : { name: row.resource_name },
    client: { name: row.client_name },
    startsAt: new Date(row.starts_at),
    endsAt: row.ends_at === null ? null : new Date(row.ends_at),
    quoteExpiresAt:
      row.quote_expires_at === null ? null : new Date(row.quote_expires_at),
    template: client ? row.template_body : null,
  };
}

/** `UPDATE ... RETURNING` resolves to `[rows, count]` with the pg driver; plain `SELECT` to `rows`. */
function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result) && Array.isArray(result[0])) {
    return result[0] as T[];
  }
  return Array.isArray(result) ? (result as T[]) : [];
}
