import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ApiError } from './client';
import { api } from './index';

/**
 * Resolves the promise, or renders the not-found page when the API says the
 * thing does not exist or is not the caller's to see.
 */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.status === 404 || error.status === 403)
    ) {
      notFound();
    }
    throw error;
  }
}

/** The tenant of the current route, fetched once per request however many components ask. */
export const getTenant = cache((slug: string) =>
  orNotFound(api.tenants.get(slug)),
);

/** The signed-in user and their memberships, fetched once per request. */
export const getMe = cache(() => api.me.get());
