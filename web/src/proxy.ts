import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import {
  ACCESS_COOKIE,
  API_URL,
  REFRESH_COOKIE,
  sessionCookies,
  type Tokens,
} from './lib/auth/cookies';

const handleLocale = createMiddleware(routing);

/** How long the result of a refresh is reused for requests that still carry the old token. */
const REUSE_WINDOW_MS = 20_000;

/**
 * Refresh tokens work once: presenting a spent one revokes the session.
 * Requests that arrive together with the same refresh token must therefore
 * share one refresh. This map does that inside one server process.
 */
const refreshes = new Map<string, { result: Promise<Refresh>; at: number }>();

/**
 * New tokens; `null` when the API refused the refresh token, which ends the
 * session; `undefined` when it could not answer, which does not.
 */
type Refresh = Tokens | null | undefined;

/** Answers that say the token itself is no good. */
const REFUSED = new Set([400, 401, 422]);

function refresh(refreshToken: string): Promise<Refresh> {
  const now = Date.now();
  for (const [token, entry] of refreshes) {
    if (now - entry.at > REUSE_WINDOW_MS) {
      refreshes.delete(token);
    }
  }
  let entry = refreshes.get(refreshToken);
  if (!entry) {
    const result = fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    })
      .then((response): Promise<Refresh> | Refresh => {
        if (response.ok) {
          return response.json() as Promise<Tokens>;
        }
        return REFUSED.has(response.status) ? null : undefined;
      })
      .catch(() => undefined)
      .then((tokens) => {
        // No answer is not reused: the next request tries again.
        if (tokens === undefined) {
          refreshes.delete(refreshToken);
        }
        return tokens;
      });
    entry = { result, at: now };
    refreshes.set(refreshToken, entry);
  }
  return entry.result;
}

/**
 * Runs before every page: resolves the locale (next-intl) and keeps the
 * session alive by exchanging the refresh token when the access token is gone.
 */
export default async function proxy(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  let tokens: Refresh;

  if (refreshToken && !request.cookies.has(ACCESS_COOKIE)) {
    tokens = await refresh(refreshToken);
    if (tokens) {
      // Visible to the page that renders this request...
      request.cookies.set(ACCESS_COOKIE, tokens.accessToken);
      request.cookies.set(REFRESH_COOKIE, tokens.refreshToken);
    } else if (tokens === null) {
      request.cookies.delete(REFRESH_COOKIE);
    }
  }

  const response = handleLocale(request);

  // ...and stored by the browser for the next ones.
  if (tokens) {
    for (const cookie of sessionCookies(tokens)) {
      response.cookies.set(cookie);
    }
  } else if (tokens === null) {
    response.cookies.delete(ACCESS_COOKIE);
    response.cookies.delete(REFRESH_COOKIE);
  }
  return response;
}

export const config = {
  // Everything except Next.js internals and files with an extension.
  matcher: '/((?!api|_next|_vercel|.*\\..*).*)',
};
