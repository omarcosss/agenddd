import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** A global user. What they may do in a tenant comes from their membership. */
@Entity('user')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Trimmed, NFC-normalized and lower-cased. */
  @Column({ type: 'text', unique: true })
  email: string;

  @Column({ type: 'text', name: 'password_hash', select: false })
  passwordHash: string;

  @Column({ type: 'text' })
  name: string;

  /** Preferred language; falls back to the tenant's default. */
  @Column({ type: 'text', nullable: true })
  locale: string | null;

  /** Preferred IANA time zone; falls back to the tenant's. */
  @Column({ type: 'text', nullable: true })
  timezone: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
