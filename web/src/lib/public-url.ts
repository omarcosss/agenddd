import 'server-only';
import { headers } from 'next/headers';

/**
 * The absolute address of a tenant's public page, in the tenant's language,
 * on the host this request came in through (the proxy's, when there is one).
 */
export async function publicPageUrl(
  slug: string,
  locale: string,
): Promise<string> {
  const list = await headers();
  const host =
    list.get('x-forwarded-host') ?? list.get('host') ?? 'localhost:3000';
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const protocol = list.get('x-forwarded-proto') ?? (local ? 'http' : 'https');
  return `${protocol}://${host}/${locale}/b/${encodeURIComponent(slug)}`;
}
