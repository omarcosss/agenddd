import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { NotificationChannelName } from './notification.entity.js';

/** Where the establishment's notices go (RF18): an e-mail address or a phone number. */
@Entity('notification_destination')
export class NotificationDestination {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'text' })
  channel: NotificationChannelName;

  /** Lower-case e-mail address, or E.164 number for `sms` and `whatsapp`. */
  @Column({ type: 'text' })
  address: string;

  /** A name for the owner to recognize it, e.g. "Recepção". */
  @Column({ type: 'text', nullable: true })
  label: string | null;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
