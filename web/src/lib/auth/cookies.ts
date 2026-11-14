/** Names and attributes of the session cookies. Shared by the proxy and the server code. */
export const ACCESS_COOKIE = 'agenddd_access';
export const REFRESH_COOKIE = 'agenddd_refresh';

/** The access cookie expires this long before the token does, so it is refreshed in time. */
const ACCESS_MARGIN_SECONDS = 30;
const REFRESH_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  /** Lifetime of the access token, in seconds. */
  expiresIn: number;
}

const base = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
} as const;

/** The cookies that hold a session: never readable by scripts, never sent cross-site. */
export function sessionCookies(tokens: Tokens) {
  return [
    {
      ...base,
      name: ACCESS_COOKIE,
      value: tokens.accessToken,
      maxAge: Math.max(tokens.expiresIn - ACCESS_MARGIN_SECONDS, 1),
    },
    {
      ...base,
      name: REFRESH_COOKIE,
      value: tokens.refreshToken,
      maxAge: REFRESH_MAX_AGE_SECONDS,
    },
  ];
}

export const API_URL = process.env.API_URL ?? 'http://localhost:3001';
