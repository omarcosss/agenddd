import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** A reminder sent to the client this many minutes before a booking (RF17). */
@Entity('reminder_rule')
export class ReminderRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  /** 60 (one hour) to 10080 (seven days). Unique per tenant. */
  @Column({ type: 'integer', name: 'offset_minutes' })
  offsetMinutes: number;

  /** At most three active rules per tenant, checked by the application. */
  @Column({ type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
