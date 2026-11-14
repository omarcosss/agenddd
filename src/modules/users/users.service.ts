import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity.js';
import type { UpdateProfileDto, UserResponse } from './users.schemas.js';

export const normalizeEmail = (email: string) =>
  email.trim().normalize('NFC').toLowerCase();

export const toUserResponse = ({
  id,
  email,
  name,
  locale,
  timezone,
}: User): UserResponse => ({
  id,
  email,
  name,
  locale,
  timezone,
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
    return user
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
