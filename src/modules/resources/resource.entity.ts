import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Something that can be booked: a professional, a room, a court. */
@Entity('resource')
export class Resource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  /** Free text chosen by the tenant, e.g. "professional", "sala", "quadra". */
  @Column({ type: 'text' })
  type: string;

  @Column({ type: 'text' })
  name: string;

  /** `null` inherits the tenant's time zone. */
  @Column({ type: 'text', nullable: true })
  timezone: string | null;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
