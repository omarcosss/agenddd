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

  /** Trimmed, NFC-normalized and lower-cased. `null` for someone who only signs in by phone. */
  @Column({ type: 'text', unique: true, nullable: true })
  email: string | null;

  /** `null` for someone who never set a password. */
  @Column({
    type: 'text',
    name: 'password_hash',
    select: false,
    nullable: true,
  })
  passwordHash: string | null;

  /** E.164, unique across the whole application: one person, one number, every tenant. */
  @Column({ type: 'text', unique: true, nullable: true })
  phone: string | null;

  /** When the number was last proven by a code. */
  @Column({ type: 'timestamptz', name: 'phone_verified_at', nullable: true })
  phoneVerifiedAt: Date | null;

  /** Empty until the person completes their profile after the first sign-in by phone. */
  @Column({ type: 'text', default: '' })
  name: string;

  /** `YYYY-MM-DD`. */
  @Column({ type: 'date', name: 'birth_date', nullable: true })
  birthDate: string | null;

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
