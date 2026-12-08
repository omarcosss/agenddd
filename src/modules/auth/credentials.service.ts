import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PasswordHasher } from '@nestjs/authentication';
import { Mailer } from '@nestjs/mail';
import type { Env } from '../../config/env.js';
import { AppError } from '../../common/errors/app-error.js';
import type { UserResponse } from '../users/users.schemas.js';
import { UsersService } from '../users/users.service.js';
import type { ChangeEmailDto, SignUpDto } from './auth.schemas.js';
import { WelcomeMail } from './welcome.mail.js';

/** The minimum of a new password, as on sign-up. */
const MIN_PASSWORD = 8;

@Injectable()
export class CredentialsService {
  private readonly logger = new Logger(CredentialsService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly mailer: Mailer,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async register(input: SignUpDto): Promise<UserResponse> {
    if (await this.usersService.findByEmail(input.email)) {
      throw AppError.conflict('auth.emailTaken');
    }
    const user = await this.usersService.create({
      email: input.email,
      name: input.name,
      passwordHash: await this.passwordHasher.hash(input.password),
      locale: input.locale,
      timezone: input.timezone,
    });
    this.confirmRegistration(user);
    return user;
  }

  /**
   * Tells the new user the account exists. Sent in the background: the
   * account is created whether or not the message goes out, and signing up
   * does not wait for the mail provider.
   */
  private confirmRegistration(user: UserResponse): void {
    if (!user.email) return;
    const origin = this.config.get('WEB_ORIGIN', { infer: true });
    void this.mailer
      .send(WelcomeMail, {
        to: { name: user.name, address: user.email },
        data: {
          name: user.name,
          email: user.email,
          url: new URL('/sign-in', origin).toString(),
        },
        locale:
          user.locale ?? this.config.get('DEFAULT_LOCALE', { infer: true }),
      })
      .catch((error: unknown) =>
        this.logger.error(
          `Could not send the welcome e-mail to user ${user.id}`,
          error instanceof Error ? error.stack : String(error),
        ),
      );
  }

  /**
   * Moves the account to another e-mail. The current password proves it is
   * the owner asking; without one (phone only), the password given becomes
   * the account's first.
   */
  async changeEmail(
    userId: string,
    input: ChangeEmailDto,
  ): Promise<UserResponse> {
    const hash = await this.usersService.findPasswordHash(userId);
    let newHash: string | undefined;
    if (hash) {
      if (!(await this.passwordHasher.verify(input.password, hash))) {
        throw AppError.unprocessable('auth.wrongPassword');
      }
    } else {
      if (input.password.length < MIN_PASSWORD) {
        throw AppError.unprocessable('auth.passwordTooShort');
      }
      newHash = await this.passwordHasher.hash(input.password);
    }
    const holder = await this.usersService.findByEmail(input.email);
    if (holder && holder.id !== userId) {
      throw AppError.conflict('auth.emailTaken');
    }
    return (await this.usersService.updateEmail(userId, input.email, newHash))!;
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
