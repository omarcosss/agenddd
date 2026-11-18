import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { DEFAULT_TONE_OF_VOICE, type ToneOfVoice } from '../messaging/tone.js';
import type { NotificationChannelName } from '../notifications/notification.entity.js';

/** Root of the isolation: every business row belongs to exactly one tenant. */
@Entity('tenant')
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'text', unique: true })
  slug: string;

  /** IANA time zone, e.g. `America/Sao_Paulo`. */
  @Column({ type: 'text' })
  timezone: string;

  /** ISO 4217 code. */
  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ type: 'text', name: 'default_locale' })
  defaultLocale: string;

  /** Free-form theme tokens for the public page (phase 2). */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  theme: Record<string, string>;

  /** Grid on which slots start, in minutes. */
  @Column({ type: 'integer', name: 'slot_interval_minutes', default: 30 })
  slotIntervalMinutes: number;

  /** Clients must book, reschedule and cancel at least this long before the start. */
  @Column({ type: 'integer', name: 'min_booking_notice_minutes', default: 60 })
  minBookingNoticeMinutes: number;

  /** Clients cannot book further ahead than this. */
  @Column({ type: 'integer', name: 'max_booking_advance_days', default: 90 })
  maxBookingAdvanceDays: number;

  /** The voice of the messages generated for this business. */
  @Column({
    type: 'text',
    name: 'tone_of_voice',
    default: DEFAULT_TONE_OF_VOICE,
  })
  toneOfVoice: ToneOfVoice;

  /** What the business is, in the owner's words. Up to 300 characters. */
  @Column({ type: 'text', name: 'business_description', nullable: true })
  businessDescription: string | null;

  /** Off: every message uses the system's default text, whatever templates exist. */
  @Column({ type: 'boolean', name: 'custom_messages_enabled', default: false })
  customMessagesEnabled: boolean;

  /** Confirmed orders per local day; `null` is no limit. */
  @Column({ type: 'integer', name: 'order_daily_capacity', nullable: true })
  orderDailyCapacity: number | null;

  /** Days a quote stays open when the staff do not set its validity. */
  @Column({ type: 'integer', name: 'quote_validity_days', default: 7 })
  quoteValidityDays: number;

  /** Channels tried for a client, in order: the first the client can be reached by is used. */
  @Column({
    type: 'text',
    array: true,
    name: 'client_channel_priority',
    default: () => "'{email,sms}'",
  })
  clientChannelPriority: NotificationChannelName[];

  /** Off: no public booking page, and only the staff create bookings. */
  @Column({ type: 'boolean', name: 'public_page_enabled', default: true })
  publicPageEnabled: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
