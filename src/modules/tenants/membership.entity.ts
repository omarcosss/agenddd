import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

import type { Role } from './tenants.schemas.js';

/** Links a global user to a tenant, with the role they have there. */
@Entity('membership')
export class Membership {
  @PrimaryColumn({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  @PrimaryColumn({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({ type: 'text' })
  role: Role;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
