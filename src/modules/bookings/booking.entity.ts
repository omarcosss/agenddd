import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import type { SchedulingMode } from '../services/service.entity.js';
import type { BookingStatus } from './bookings.schemas.js';

/**
 * A booked slot of a resource (`slot`) or an order for a date (`order`).
 *
 * The table also has `period`, a `tstzrange` generated from `starts_at` and
 * `ends_at` with `[)` bounds when there is an end, and an exclusion
 * constraint on `(resource_id, period)` for confirmed slots: the database
 * itself refuses two overlapping bookings of one resource. Orders have no
 * end and never block one another. See the migrations.
 */
@Entity('booking')
export class Booking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  /** Required for a slot; optional for an order. */
  @Column({ type: 'uuid', name: 'resource_id', nullable: true })
  resourceId: string | null;

  @Column({ type: 'text', default: 'slot' })
  mode: SchedulingMode;

  @Column({ type: 'uuid', name: 'service_id' })
  serviceId: string;

  /** The user the booking is for; a member of the tenant. */
  @Column({ type: 'uuid', name: 'client_id' })
  clientId: string;

  @Column({ type: 'timestamptz', name: 'starts_at' })
  startsAt: Date;

  /** The end of a slot; `null` for an order, whose `startsAt` is the pickup time. */
  @Column({ type: 'timestamptz', name: 'ends_at', nullable: true })
  endsAt: Date | null;

  /** Copied from the service when requested, or set by the quote. Required once confirmed. */
  @Column({ type: 'integer', name: 'price_cents', nullable: true })
  priceCents: number | null;

  /** ISO 4217 code. */
  @Column({ type: 'char', length: 3 })
  currency: string;

  /** Written by the client: what they want, how to deliver it. */
  @Column({ type: 'text', name: 'client_notes', nullable: true })
  clientNotes: string | null;

  /** Written by the staff; never shown to the client. */
  @Column({ type: 'text', name: 'internal_notes', nullable: true })
  internalNotes: string | null;

  @Column({ type: 'text', name: 'quote_message', nullable: true })
  quoteMessage: string | null;

  /** Private until staff send the quote. Also keeps discarded drafts hidden. */
  @Column({ type: 'boolean', name: 'quote_draft', default: false })
  quoteDraft: boolean;

  /** Compressed WebP references, fetched only through the authorized image route. */
  @Column({
    type: 'bytea',
    array: true,
    name: 'quote_images',
    select: false,
    default: () => "'{}'::bytea[]",
  })
  quoteImages: Buffer[];

  /** Compressed images supplied by the client with a quote request. */
  @Column({
    type: 'bytea',
    array: true,
    name: 'reference_images',
    select: false,
    default: () => "'{}'::bytea[]",
  })
  referenceImages: Buffer[];

  @Column({ type: 'timestamptz', name: 'quoted_at', nullable: true })
  quotedAt: Date | null;

  @Column({ type: 'timestamptz', name: 'quote_expires_at', nullable: true })
  quoteExpiresAt: Date | null;

  @Column({ type: 'text', default: 'confirmed' })
  status: BookingStatus;

  @Column({ type: 'timestamptz', name: 'cancelled_at', nullable: true })
  cancelledAt: Date | null;

  /** The actor's ID and display name as recorded at cancellation time. */
  @Column({ type: 'uuid', name: 'cancelled_by_id', nullable: true })
  cancelledById: string | null;

  @Column({ type: 'text', name: 'cancelled_by_name', nullable: true })
  cancelledByName: string | null;

  @Column({ type: 'text', name: 'cancellation_reason', nullable: true })
  cancellationReason: string | null;

  /** When the current time became firm: confirmed, moved, or its quote accepted. */
  @Column({ type: 'timestamptz', name: 'scheduled_at', default: () => 'now()' })
  scheduledAt: Date;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
