import 'server-only';
import { cache } from 'react';
import { api } from '@/lib/api';
import { orNotFound } from '@/lib/api/loaders';

/** The public page of the route's tenant, fetched once per request. Off or unknown: not found. */
export const getPublicPage = cache((slug: string) =>
  orNotFound(api.publicPage.get(slug)),
);
