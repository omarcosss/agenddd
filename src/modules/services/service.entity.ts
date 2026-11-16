import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SCHEDULING_MODES = ['slot', 'order'] as const;
export type SchedulingMode = (typeof SCHEDULING_MODES)[number];

export const PRICING_TYPES = ['fixed', 'quote'] as const;
export type PricingType = (typeof PRICING_TYPES)[number];

/** What a client books: has a duration and a price. */
@Entity('service')
export class Service {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'text' })
  name: string;

  /** `null` only for an order, which has a production time instead. */
  @Column({ type: 'integer', name: 'duration_minutes', nullable: true })
  durationMinutes: number | null;

  /**
   * Integer minor units. Money is never a float. Required for a fixed
   * price; for a quote, an optional "from" reference.
   */
  @Column({ type: 'integer', name: 'price_cents', nullable: true })
  priceCents: number | null;

  /** ISO 4217 code. */
  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  /** `null`: no category. */
  @Column({ type: 'uuid', name: 'category_id', nullable: true })
  categoryId: string | null;

  /** `slot`: booked at a time of a resource. `order`: ordered for a date. */
  @Column({ type: 'text', name: 'scheduling_mode', default: 'slot' })
  schedulingMode: SchedulingMode;

  /** `fixed`: the price is known. `quote`: the staff set it per request. */
  @Column({ type: 'text', name: 'pricing_type', default: 'fixed' })
  pricingType: PricingType;

  /** How long before pickup an order must be placed. 0 for slots. */
  @Column({ type: 'integer', name: 'production_time_minutes', default: 0 })
  productionTimeMinutes: number;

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
