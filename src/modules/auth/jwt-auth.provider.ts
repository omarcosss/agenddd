import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { UsersService } from '../users/users.service.js';
import type { AuthUser } from './auth-types.js';

/**
 * Verifies the access token of each request (signature, expiry, issuer and
 * audience, from the `accessToken` module options) and loads its user.
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly usersService: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super({ realm: 'agenddd' });
    registry.registerProvider(this);
  }

  // Runs on every request, so a deleted user loses access at once.
  validate({ sub }: JwtClaims) {
    return sub ? this.usersService.findById(sub) : null;
  }
}
