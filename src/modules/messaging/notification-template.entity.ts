import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { NotificationKind } from '../notifications/notification.entity.js';

export const TEMPLATE_SOURCES = ['ai', 'manual'] as const;
export type TemplateSource = (typeof TEMPLATE_SOURCES)[number];

/**
 * The body of one kind of message, in one language, in the voice of one
 * tenant. A kind and language without a row uses the system's default text.
 */
@Entity('notification_template')
export class NotificationTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'text' })
  kind: NotificationKind;

  @Column({ type: 'text' })
  locale: string;

  /** Text with `{cliente}`, `{servico}`, `{data}`, `{hora}` and `{recurso}` placeholders. */
  @Column({ type: 'text' })
  body: string;

  /** `ai`: generated from the tenant's tone; `manual`: written by the owner, never regenerated. */
  @Column({ type: 'text' })
  source: TemplateSource;

  /** When the body was generated; `null` for one written by hand. */
  @Column({ type: 'timestamptz', name: 'generated_at', nullable: true })
  generatedAt: Date | null;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
