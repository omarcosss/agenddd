import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import type { BookingStatus } from './bookings.schemas.js';

/**
 * A reservation of a resource for a service.
 *
 * The table also has `period`, a `tstzrange` generated from `starts_at` and
 * `ends_at` with `[)` bounds, and an exclusion constraint on
 * `(resource_id, period)` for confirmed rows: the database itself refuses
 * two overlapping bookings of one resource. See the initial migration.
 */
@Entity('booking')
export class Booking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'uuid', name: 'resource_id' })
  resourceId: string;

  @Column({ type: 'uuid', name: 'service_id' })
  serviceId: string;

  /** The user the booking is for; a member of the tenant. */
  @Column({ type: 'uuid', name: 'client_id' })
  clientId: string;

  @Column({ type: 'timestamptz', name: 'starts_at' })
  startsAt: Date;

  @Column({ type: 'timestamptz', name: 'ends_at' })
  endsAt: Date;

  @Column({ type: 'text', default: 'confirmed' })
  status: BookingStatus;

  @Column({ type: 'timestamptz', name: 'cancelled_at', nullable: true })
  cancelledAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
