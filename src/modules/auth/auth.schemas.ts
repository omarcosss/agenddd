import { z } from 'zod';
import {
  localeSchema,
  timezoneSchema,
} from '../../common/validation/schemas.js';
import { phoneSchema, verificationCodeSchema } from './phone.js';
import type { UserResponse } from '../users/users.schemas.js';

export const signUpSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email(),
  password: z.string().min(8).max(128),
  locale: localeSchema.optional(),
  timezone: timezoneSchema.optional(),
});
export type SignUpDto = z.infer<typeof signUpSchema>;

// No minimum length on sign-in: a password set under an older rule must still work.
export const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});
export type SignInDto = z.infer<typeof signInSchema>;

/**
 * A new e-mail for the signed-in account. With a password already set, it
 * is the current one, as proof; an account that signs in by phone only
 * chooses its first password here, since the e-mail signs in with one.
 */
export const changeEmailSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});
export type ChangeEmailDto = z.infer<typeof changeEmailSchema>;

export const startPhoneSchema = z.object({ phone: phoneSchema });
export type StartPhoneDto = z.infer<typeof startPhoneSchema>;

export const verifyPhoneSchema = z.object({
  phone: phoneSchema,
  code: verificationCodeSchema,
  /** Language of a new account: the one the person signed in with. */
  locale: localeSchema.optional(),
});
export type VerifyPhoneDto = z.infer<typeof verifyPhoneSchema>;

/**
 * The same for every number, known or not: a code is on its way if the
 * number can receive one.
 */
export interface PhoneStartResponse {
  status: 'sent';
  /** Seconds to wait before asking for another code. */
  resendAfterSeconds: number;
}

export const refreshSchema = z.object({
  refreshToken: z.string().min(1).max(512),
});
export type RefreshDto = z.infer<typeof refreshSchema>;

export interface TokensResponse {
  /** Short-lived JWT, sent as `Authorization: Bearer <token>`. */
  accessToken: string;
  /** Opaque and single-use: each refresh returns its successor. */
  refreshToken: string;
  /** Lifetime of the access token, in seconds. */
  expiresIn: number;
}

export interface SessionResponse extends TokensResponse {
  user: UserResponse;
}
