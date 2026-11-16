import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { DataSource, In, type EntityManager } from 'typeorm';
import { SUPPORTED_LOCALES, type Env } from '../../config/env.js';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import { Membership } from '../tenants/membership.entity.js';
import { STAFF_ROLES } from '../tenants/tenants.schemas.js';
import {
  NOTIFICATION_CHANNELS,
  type BookingNotification,
  type NotificationChannel,
} from './notification-channel.js';
import { Notification, type NotificationKind } from './notification.entity.js';

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 25;

/** What enqueueing needs to know about a booking. */
export interface NotifiableBooking {
  id: string;
  tenantId: string;
  clientId: string;
  startsAt: Date;
}

interface PendingRow {
  id: string;
  kind: NotificationKind;
  channel: string;
  attempts: number;
  dedupe_key: string;
  booking_status: string;
  starts_at: Date;
  ends_at: Date | null;
  tenant_name: string;
  tenant_timezone: string;
  tenant_locale: string;
  resource_name: string | null;
  resource_timezone: string | null;
  service_name: string;
  price_cents: number | null;
  currency: string;
  client_name: string;
  recipient_name: string;
  recipient_email: string | null;
  recipient_locale: string | null;
  template_body: string | null;
}

/**
 * Notifications are written to the `notification` table in the same
 * transaction as the booking change, and sent afterwards. The table is the
 * delivery trail (RF08): what was sent to whom, how often it was tried, and
 * what failed, so a message survives a crash and can be sent again.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly workerEnabled: boolean;
  private readonly reminderLeadMinutes: number;

  constructor(
    private readonly dataSource: DataSource,
    @Inject(NOTIFICATION_CHANNELS)
    private readonly channels: NotificationChannel[],
    config: ConfigService<Env, true>,
  ) {
    this.workerEnabled = config.get('NOTIFICATIONS_WORKER_ENABLED', {
      infer: true,
    });
    this.reminderLeadMinutes = config.get('REMINDER_LEAD_MINUTES', {
      infer: true,
    });
  }

  /**
   * Queues one notification per recipient and channel: the client, and the
   * owners and staff of the tenant. Idempotent through `dedupe_key`.
   */
  async enqueue(
    manager: EntityManager,
    booking: NotifiableBooking,
    kind: NotificationKind,
  ): Promise<void> {
    const staff = await tenantScope(manager, Membership, booking.tenantId).find(
      {
        where: { role: In(STAFF_ROLES) },
      },
    );
    const recipients = new Set([
      booking.clientId,
      ...staff.map((member) => member.userId),
    ]);
    const rows = [...recipients].flatMap((recipientId) =>
      this.channels.map((channel) => ({
        tenantId: booking.tenantId,
        bookingId: booking.id,
        recipientId,
        audience:
          recipientId === booking.clientId
            ? ('client' as const)
            : ('establishment' as const),
        channel: channel.name,
        kind,
        dedupeKey: dedupeKey(kind, booking, recipientId, channel.name),
      })),
    );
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

  @Interval('notifications-reminders', 300_000)
  protected async remindOnSchedule(): Promise<void> {
    if (this.workerEnabled) {
      await this.enqueueReminders();
      await this.dispatchPending();
    }
  }

  /**
   * Queues a reminder for each confirmed booking that starts within the
   * reminder lead time, unless it was made after the reminder was due.
   */
  async enqueueReminders(now = new Date()): Promise<number> {
    const due = await this.dataSource.manager
      .createQueryBuilder()
      .select([
        'b.id AS id',
        'b.tenant_id AS "tenantId"',
        'b.client_id AS "clientId"',
        'b.starts_at AS "startsAt"',
      ])
      .from('booking', 'b')
      .where(`b.status = 'confirmed'`)
      .andWhere('b.starts_at > :now', { now })
      .andWhere(
        `b.starts_at <= :now::timestamptz + make_interval(mins => :lead)`,
        {
          lead: this.reminderLeadMinutes,
        },
      )
      .andWhere(`b.created_at <= b.starts_at - make_interval(mins => :lead)`)
      .getRawMany<NotifiableBooking>();
    for (const booking of due) {
      await this.enqueue(this.dataSource.manager, booking, 'booking_reminder');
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
      `SELECT n."id", n."kind", n."channel", n."attempts", n."dedupe_key",
              b."status" AS booking_status, b."starts_at", b."ends_at",
              t."name" AS tenant_name, t."timezone" AS tenant_timezone, t."default_locale" AS tenant_locale,
              r."name" AS resource_name, r."timezone" AS resource_timezone,
              s."name" AS service_name, b."price_cents", b."currency",
              c."name" AS client_name,
              u."name" AS recipient_name, u."email" AS recipient_email, u."locale" AS recipient_locale,
              nt."body" AS template_body
         FROM "notification" n
         JOIN "booking" b ON b."tenant_id" = n."tenant_id" AND b."id" = n."booking_id"
         JOIN "tenant" t ON t."id" = n."tenant_id"
         LEFT JOIN "resource" r ON r."tenant_id" = b."tenant_id" AND r."id" = b."resource_id"
         JOIN "service" s ON s."tenant_id" = b."tenant_id" AND s."id" = b."service_id"
         JOIN "user" c ON c."id" = b."client_id"
         JOIN "user" u ON u."id" = n."recipient_id"
         -- The tenant's own words are addressed to the client; staff get the default text.
         LEFT JOIN "notification_template" nt
                ON nt."tenant_id" = n."tenant_id" AND nt."kind" = n."kind"
               AND nt."locale" = COALESCE(u."locale", t."default_locale")
               AND t."custom_messages_enabled" AND n."recipient_id" = b."client_id"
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
      const { recipient_email: email } = row;
      if (email === null) {
        // Signed in by phone only: nothing to deliver by e-mail. Kept in the trail.
        await this.dataSource.manager.update(
          Notification,
          { id: row.id },
          { status: 'failed', lastError: 'recipient has no e-mail address' },
        );
        continue;
      }
      try {
        await this.channelFor(row.channel).send(
          toBookingNotification(row, email),
        );
        await this.dataSource.manager.update(
          Notification,
          { id: row.id },
          { status: 'sent', sentAt: new Date(), lastError: null },
        );
        sent += 1;
      } catch (error) {
        failed += 1;
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `Notification ${row.id} failed (attempt ${row.attempts}): ${message}`,
        );
        await this.dataSource.manager.update(
          Notification,
          { id: row.id },
          {
            lastError: message.slice(0, 500),
            ...(row.attempts >= MAX_ATTEMPTS && { status: 'failed' as const }),
          },
        );
      }
    }
    return { sent, failed };
  }

  private channelFor(name: string): NotificationChannel {
    const channel = this.channels.find((candidate) => candidate.name === name);
    if (!channel) {
      throw new Error(`No notification channel named "${name}" is registered`);
    }
    return channel;
  }
}

function dedupeKey(
  kind: NotificationKind,
  booking: NotifiableBooking,
  recipientId: string,
  channel: string,
): string {
  return [
    kind,
    booking.id,
    recipientId,
    channel,
    new Date(booking.startsAt).toISOString(),
  ].join(':');
}

/** A reminder for a booking that was cancelled or moved since it was queued. */
function isObsoleteReminder(row: PendingRow): boolean {
  return (
    row.kind === 'booking_reminder' &&
    (row.booking_status !== 'confirmed' ||
      !row.dedupe_key.endsWith(new Date(row.starts_at).toISOString()))
  );
}

function toBookingNotification(
  row: PendingRow,
  email: string,
): BookingNotification {
  const preferred = row.recipient_locale ?? row.tenant_locale;
  return {
    kind: row.kind,
    locale: (SUPPORTED_LOCALES as readonly string[]).includes(preferred)
      ? preferred
      : row.tenant_locale,
    timeZone: row.resource_timezone ?? row.tenant_timezone,
    recipient: { name: row.recipient_name, email },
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
    template: row.template_body,
  };
}

/** `UPDATE ... RETURNING` resolves to `[rows, count]` with the pg driver; plain `SELECT` to `rows`. */
function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result) && Array.isArray(result[0])) {
    return result[0] as T[];
  }
  return Array.isArray(result) ? (result as T[]) : [];
}
