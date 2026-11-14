import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** What a client books: has a duration and a price. */
@Entity('service')
export class Service {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'integer', name: 'duration_minutes' })
  durationMinutes: number;

  /** Integer minor units. Money is never a float. */
  @Column({ type: 'integer', name: 'price_cents' })
  priceCents: number;

  /** ISO 4217 code. */
  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}

/** N:N between resources and the services they can perform. */
@Entity('resource_service')
export class ResourceService {
  @PrimaryColumn({ type: 'uuid', name: 'resource_id' })
  resourceId: string;

  @PrimaryColumn({ type: 'uuid', name: 'service_id' })
  serviceId: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;
}
