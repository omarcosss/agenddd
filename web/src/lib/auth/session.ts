import 'server-only';
import { cookies } from 'next/headers';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  sessionCookies,
  type Tokens,
} from './cookies';

/** Whether this request carries a session. The API decides whether it is still valid. */
export async function isSignedIn(): Promise<boolean> {
  return (await cookies()).has(ACCESS_COOKIE);
}

/** Stores the tokens in HttpOnly cookies. Only callable from Server Actions. */
export async function startSession(tokens: Tokens): Promise<void> {
  const store = await cookies();
  for (const cookie of sessionCookies(tokens)) {
    store.set(cookie);
  }
}

/** Removes the session cookies; resolves to the refresh token so the caller can revoke it. */
export async function endSession(): Promise<string | undefined> {
  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  return refreshToken;
}
