import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Recurring opening hours, in local time: of a resource, or of the
 * establishment when `resourceId` is `null` (in the tenant's zone).
 */
@Entity('working_hours')
export class WorkingHours {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  /** `null`: the establishment's default hours. */
  @Column({ type: 'uuid', name: 'resource_id', nullable: true })
  resourceId: string | null;

  /** 0 (Sunday) to 6 (Saturday). */
  @Column({ type: 'smallint' })
  weekday: number;

  /** Minutes after local midnight, 0 to 1439. */
  @Column({ type: 'smallint', name: 'start_minute' })
  startMinute: number;

  /** Minutes after local midnight, 1 to 1440. */
  @Column({ type: 'smallint', name: 'end_minute' })
  endMinute: number;
}

import type { ExceptionType } from './agenda.schemas.js';

/**
 * A one-off change to the hours of a resource, or of the whole
 * establishment when `resourceId` is `null`: time off (`block`) or extra
 * hours (`extra`).
 */
@Entity('availability_exception')
export class AvailabilityException {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  /** `null`: applies to the establishment. */
  @Column({ type: 'uuid', name: 'resource_id', nullable: true })
  resourceId: string | null;

  @Column({ type: 'timestamptz', name: 'starts_at' })
  startsAt: Date;

  @Column({ type: 'timestamptz', name: 'ends_at' })
  endsAt: Date;

  @Column({ type: 'text' })
  type: ExceptionType;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
