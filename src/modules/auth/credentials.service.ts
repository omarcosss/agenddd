import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { AppError } from '../../common/errors/app-error.js';
import type { UserResponse } from '../users/users.schemas.js';
import { UsersService } from '../users/users.service.js';
import type { SignUpDto } from './auth.schemas.js';

@Injectable()
export class CredentialsService {
  constructor(
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async register(input: SignUpDto): Promise<UserResponse> {
    if (await this.usersService.findByEmail(input.email)) {
      throw AppError.conflict('auth.emailTaken');
    }
    return this.usersService.create({
      email: input.email,
      name: input.name,
      passwordHash: await this.passwordHasher.hash(input.password),
      locale: input.locale,
      timezone: input.timezone,
    });
  }

  /** The user, or `null` when the e-mail or the password is wrong. */
  async verify(email: string, password: string): Promise<UserResponse | null> {
    const found = await this.usersService.findCredentials(email);
    // With no account, verify() checks a dummy hash, so the response time
    // does not reveal which e-mails are registered.
    const valid = await this.passwordHasher.verify(
      password,
      found?.passwordHash,
    );
    if (!valid || !found) {
      return null;
    }
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.usersService.updatePasswordHash(
        found.user.id,
        await this.passwordHasher.hash(password),
      );
    }
    return found.user;
  }
}
