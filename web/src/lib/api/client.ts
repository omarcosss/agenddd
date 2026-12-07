import 'server-only';
import { getLocale, getTranslations } from 'next-intl/server';
import { cookies, headers as requestHeaders } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { ACCESS_COOKIE, API_URL } from '@/lib/auth/cookies';
import type { ErrorResponse } from './types';

/** An error response of the API: its message is already in the user's language. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors: { path: string; message: string }[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** JSON or multipart body. Dates in JSON are sent as ISO strings. */
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  /** `false` for the public endpoints (sign-in, sign-up). */
  authenticated?: boolean;
}

/**
 * The one place the web app talks to the API. Runs on the server only: it
 * reads the access token from an HttpOnly cookie and sends the page's locale,
 * so error messages come back translated.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, query, authenticated = true } = options;
  const locale = await getLocale();
  const headers: Record<string, string> = {
    accept: 'application/json',
    'x-lang': locale,
  };

  if (authenticated) {
    const token = (await cookies()).get(ACCESS_COOKIE)?.value;
    if (!token) {
      return redirect({ href: '/sign-in', locale });
    }
    headers.authorization = `Bearer ${token}`;
  }
  const multipart = body instanceof FormData ? body : null;
  if (body !== undefined && !multipart) {
    headers['content-type'] = 'application/json';
  }
  // The API limits some routes per client address: pass on the one the
  // proxy in front of this server reported (the API must trust this server).
  const forwardedFor = (await requestHeaders()).get('x-forwarded-for');
  if (forwardedFor) {
    headers['x-forwarded-for'] = forwardedFor;
  }

  const url = new URL(path, API_URL);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body:
        multipart ?? (body === undefined ? undefined : JSON.stringify(body)),
      cache: 'no-store',
    });
  } catch {
    const t = await getTranslations('common.errors');
    throw new ApiError(503, 'api.unavailable', t('apiUnavailable'));
  }

  if (response.status === 401 && authenticated) {
    return redirect({ href: '/sign-in', locale });
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = data as Partial<ErrorResponse> | null;
    const t = await getTranslations('common.errors');
    throw new ApiError(
      response.status,
      error?.code ?? 'http.unknown',
      error?.message ?? t('unexpected'),
      error?.errors,
    );
  }
  return data as T;
}
