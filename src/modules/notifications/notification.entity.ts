import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const NOTIFICATION_KINDS = [
  'booking_confirmed',
  'booking_rescheduled',
  'booking_cancelled',
  'booking_reminder',
  'booking_quote_requested',
  'booking_quote_sent',
  'booking_quote_declined',
  'booking_quote_expired',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATION_STATUSES = [
  'pending',
  'sent',
  'failed',
  'skipped',
] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export const NOTIFICATION_CHANNEL_NAMES = ['email', 'sms', 'whatsapp'] as const;
export type NotificationChannelName =
  (typeof NOTIFICATION_CHANNEL_NAMES)[number];

/** `client`: the person the booking is for. `establishment`: one of the tenant's destinations. */
export const NOTIFICATION_AUDIENCES = ['client', 'establishment'] as const;
export type NotificationAudience = (typeof NOTIFICATION_AUDIENCES)[number];

/** Delivery trail of one message to one recipient: what was sent, when, and how often it was tried. */
@Entity('notification')
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'uuid', name: 'booking_id' })
  bookingId: string;

  @Column({ type: 'text' })
  audience: NotificationAudience;

  /** The client the message is for; `null` for a destination of the establishment. */
  @Column({ type: 'uuid', name: 'recipient_id', nullable: true })
  recipientId: string | null;

  /** E-mail address or E.164 number the message went (or goes) to. */
  @Column({ type: 'text', name: 'recipient_address', nullable: true })
  recipientAddress: string | null;

  /** Name of the `NotificationChannel` that delivers it, e.g. `email`. */
  @Column({ type: 'text' })
  channel: string;

  /** The rule a reminder was sent for. */
  @Column({ type: 'uuid', name: 'reminder_rule_id', nullable: true })
  reminderRuleId: string | null;

  @Column({ type: 'text' })
  kind: NotificationKind;

  @Column({ type: 'text', default: 'pending' })
  status: NotificationStatus;

  @Column({ type: 'integer', default: 0 })
  attempts: number;

  @Column({ type: 'timestamptz', name: 'sent_at', nullable: true })
  sentAt: Date | null;

  @Column({ type: 'text', name: 'last_error', nullable: true })
  lastError: string | null;

  /** Not tried again before this. */
  @Column({
    type: 'timestamptz',
    name: 'next_attempt_at',
    default: () => 'now()',
  })
  nextAttemptAt: Date;

  /** Makes enqueueing idempotent: one reminder per booking start, per recipient. */
  @Column({ type: 'text', name: 'dedupe_key', unique: true })
  dedupeKey: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
