import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { User } from './user.entity.js';
import type { UpdateProfileDto, UserResponse } from './users.schemas.js';

export const normalizeEmail = (email: string) =>
  email.trim().normalize('NFC').toLowerCase();

export const toUserResponse = (user: User): UserResponse => ({
  id: user.id,
  email: user.email,
  phone: user.phone,
  name: user.name,
  birthDate: user.birthDate,
  profileComplete: user.name.trim() !== '' && user.birthDate !== null,
  locale: user.locale,
  timezone: user.timezone,
});

/** Users are global: not tenant-owned, and never queried through a tenant scope. */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async findById(id: string): Promise<UserResponse | null> {
    const user = await this.users.findOneBy({ id });
    return user ? toUserResponse(user) : null;
  }

  async findByEmail(email: string): Promise<UserResponse | null> {
    const user = await this.users.findOneBy({ email: normalizeEmail(email) });
    return user ? toUserResponse(user) : null;
  }

  /** For password sign-in only: the one read that selects the hash. */
  async findCredentials(
    email: string,
  ): Promise<{ user: UserResponse; passwordHash: string } | null> {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: normalizeEmail(email) })
      .getOne();
    return user?.passwordHash
      ? { user: toUserResponse(user), passwordHash: user.passwordHash }
      : null;
  }

  async create(input: {
    email: string;
    name: string;
    passwordHash: string;
    locale?: string | null;
    timezone?: string | null;
  }): Promise<UserResponse> {
    const user = await this.users.save(
      this.users.create({
        email: normalizeEmail(input.email),
        name: input.name,
        passwordHash: input.passwordHash,
        locale: input.locale ?? null,
        timezone: input.timezone ?? null,
      }),
    );
    return toUserResponse(user);
  }

  async findByPhone(phone: string): Promise<UserResponse | null> {
    const user = await this.users.findOneBy({ phone });
    return user ? toUserResponse(user) : null;
  }

  /**
   * The account of a number that was just verified, created on its first
   * sign-in with nothing but the number: name and date of birth come next.
   */
  async findOrCreateByPhone(
    phone: string,
    locale?: string | null,
  ): Promise<UserResponse> {
    const verified = { phoneVerifiedAt: new Date() };
    await this.users
      .createQueryBuilder()
      .insert()
      .values({ phone, locale: locale ?? null, ...verified })
      .orIgnore()
      .execute();
    await this.users.update({ phone }, verified);
    return toUserResponse(await this.users.findOneByOrFail({ phone }));
  }

  /**
   * Gives a verified number to an existing account. An account that was
   * created for the number alone and never used is absorbed, as is a
   * customer the staff registered and nobody ever signed in to: its
   * bookings move over. Any other holder keeps the number, and the caller
   * gets `'in_use'`.
   */
  async attachPhone(
    userId: string,
    phone: string,
  ): Promise<UserResponse | 'in_use'> {
    return this.users.manager.transaction(async (manager) => {
      const holder = await manager.findOne(User, {
        where: { phone },
        lock: { mode: 'pessimistic_write' },
      });
      if (holder && holder.id !== userId) {
        const memberships: unknown[] = await manager.query(
          'SELECT 1 FROM "membership" WHERE "user_id" = $1 LIMIT 1',
          [holder.id],
        );
        // Never proven by a code and without an e-mail: registered by staff.
        const unclaimed = holder.phoneVerifiedAt === null;
        if (holder.email !== null || (memberships.length > 0 && !unclaimed)) {
          return 'in_use';
        }
        await this.moveClientHistory(manager, holder.id, userId);
        await manager.delete(User, { id: holder.id });
      }
      await manager.update(
        User,
        { id: userId },
        { phone, phoneVerifiedAt: new Date() },
      );
      return toUserResponse(
        await manager.findOneByOrFail(User, { id: userId }),
      );
    });
  }

  /** Hands the client memberships, bookings and notifications of one account to another. */
  private async moveClientHistory(
    manager: EntityManager,
    from: string,
    to: string,
  ): Promise<void> {
    await manager.query(
      `INSERT INTO "membership" ("tenant_id", "user_id", "role")
        SELECT "tenant_id", $2, 'client' FROM "membership" WHERE "user_id" = $1
        ON CONFLICT DO NOTHING`,
      [from, to],
    );
    await manager.query(
      'UPDATE "booking" SET "client_id" = $2 WHERE "client_id" = $1',
      [from, to],
    );
    await manager.query(
      'UPDATE "notification" SET "recipient_id" = $2 WHERE "recipient_id" = $1',
      [from, to],
    );
  }

  /** The password hash of a user, or `null` for one who signs in by phone only. */
  async findPasswordHash(id: string): Promise<string | null> {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id })
      .getOne();
    return user?.passwordHash ?? null;
  }

  /** Sets the e-mail, and the password when one is given. */
  async updateEmail(
    id: string,
    email: string,
    passwordHash?: string,
  ): Promise<UserResponse | null> {
    await this.users.update(
      { id },
      { email: normalizeEmail(email), ...(passwordHash && { passwordHash }) },
    );
    return this.findById(id);
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.users.update({ id }, { passwordHash });
  }

  async updateProfile(
    id: string,
    patch: UpdateProfileDto,
  ): Promise<UserResponse | null> {
    if (Object.keys(patch).length > 0) {
      await this.users.update({ id }, patch);
    }
    return this.findById(id);
  }
}
