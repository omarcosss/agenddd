import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { DataSource, IsNull, LessThanOrEqual } from 'typeorm';
import { RefreshToken } from './refresh-token.entity.js';

/**
 * Keeps refresh tokens in PostgreSQL, so a restart signs nobody out and
 * every instance sees the same tokens. Whatever decides that a token works
 * only once is a single conditional statement, never a read and a write.
 */
@Injectable()
export class TypeOrmRefreshTokenStore implements RefreshTokenStore {
  constructor(
    private readonly dataSource: DataSource,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  private get manager() {
    return this.dataSource.manager;
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.manager.findOneBy(RefreshToken, { id });
    if (!row) {
      return undefined;
    }
    return {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
      ...(row.usedAt && { usedAt: row.usedAt }),
      ...(row.claims && { claims: row.claims as Record<string, unknown> }),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.manager.insert(RefreshToken, {
      ...record,
      usedAt: record.usedAt ?? null,
      claims: record.claims ?? null,
    });
    // Keeps the table bounded: families that can no longer be refreshed.
    await this.manager.delete(RefreshToken, {
      familyExpiresAt: LessThanOrEqual(record.createdAt),
    });
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    // Conditional: of two refreshes with the same token, one updates the row.
    const { affected } = await this.manager.update(
      RefreshToken,
      { id, usedAt: IsNull() },
      { usedAt: at },
    );
    return affected === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.manager.update(RefreshToken, { familyId }, { revoked: true });
  }

  isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    return this.manager.existsBy(RefreshToken, { familyId, revoked: true });
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.manager.update(RefreshToken, { userId }, { revoked: true });
  }
}
