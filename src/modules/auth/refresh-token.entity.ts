import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * Rotating refresh tokens of `@nestjs/authentication`. Only the SHA-256 of a
 * token is stored, so a leaked table cannot be replayed.
 */
@Entity('refresh_token')
@Index('refresh_token_family_id_idx', ['familyId'])
@Index('refresh_token_user_id_idx', ['userId'])
@Index('refresh_token_family_expires_at_idx', ['familyExpiresAt'])
export class RefreshToken {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @Column({ type: 'text', name: 'family_id' })
  familyId: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @Column({ type: 'timestamptz', name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', name: 'family_expires_at' })
  familyExpiresAt: Date;

  @Column({ type: 'timestamptz', name: 'used_at', nullable: true })
  usedAt: Date | null;

  /** A family is revoked when any of its tokens is. */
  @Column({ type: 'boolean', default: false })
  revoked: boolean;

  @Column({ type: 'jsonb', nullable: true })
  claims: object | null;
}
