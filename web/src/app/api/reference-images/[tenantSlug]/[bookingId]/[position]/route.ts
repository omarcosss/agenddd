import type { NextRequest } from 'next/server';
import { ACCESS_COOKIE, API_URL } from '@/lib/auth/cookies';

export async function GET(
  request: NextRequest,
  {
    params,
  }: RouteContext<'/api/reference-images/[tenantSlug]/[bookingId]/[position]'>,
) {
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return new Response(null, { status: 401 });

  const { tenantSlug, bookingId, position } = await params;
  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tenantSlug) ||
    !/^[a-f0-9-]{36}$/i.test(bookingId) ||
    !/^[1-3]$/.test(position)
  ) {
    return new Response(null, { status: 404 });
  }

  const path = `/tenants/${tenantSlug}/bookings/${bookingId}/reference-images/${position}`;
  const response = await fetch(new URL(path, API_URL), {
    headers: { authorization: `Bearer ${token}` },
    cache: 'no-store',
  }).catch(() => null);
  if (!response) return new Response(null, { status: 503 });
  if (!response.ok) return new Response(null, { status: response.status });
  return new Response(response.body, {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
