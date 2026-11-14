import type { UserResponse } from '../users/users.schemas.js';

/** The user the authentication guard attaches to each request. */
export type AuthUser = UserResponse;

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}
