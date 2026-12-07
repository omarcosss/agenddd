import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import type { BookingResponse } from '@/lib/api';

export async function ReferenceImages({
  slug,
  booking,
}: {
  slug: string;
  booking: BookingResponse;
}) {
  if (!booking.referenceImageCount) return null;
  const t = await getTranslations('bookings');

  return (
    <section className="flex flex-col gap-3" aria-label={t('referenceImages')}>
      <h3 className="font-semibold text-ink">{t('referenceImages')}</h3>
      <ul className="flex flex-wrap gap-3">
        {Array.from({ length: booking.referenceImageCount }, (_, index) => {
          const position = index + 1;
          const src = `/api/reference-images/${encodeURIComponent(slug)}/${booking.id}/${position}`;
          return (
            <li key={position}>
              <a
                href={src}
                target="_blank"
                rel="noreferrer"
                aria-label={t('openReferenceImage', { position })}
                className="block rounded-md focus-visible:outline-2 focus-visible:outline-brand"
              >
                <Image
                  src={src}
                  width={112}
                  height={112}
                  alt={t('referenceImageAlt', { position })}
                  unoptimized
                  className="size-24 rounded-md border border-line bg-page object-contain sm:size-28"
                />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
