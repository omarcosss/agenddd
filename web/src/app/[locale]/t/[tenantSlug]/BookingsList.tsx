import { BookingCard } from '@/components/ui/BookingCard';
import type { BookingResponse } from '@/lib/api';

interface BookingsListProps {
  slug: string;
  bookings: BookingResponse[];
  /** Shows who each booking is for: the staff's view. */
  showClient?: boolean;
}

/** Bookings as a list of cards; each links to its detail page. */
export function BookingsList({
  slug,
  bookings,
  showClient,
}: BookingsListProps) {
  return (
    <ul className="flex flex-col gap-4" data-bookings-list>
      {bookings.map((booking) => (
        <li key={booking.id}>
          <BookingCard
            booking={booking}
            href={`/t/${slug}/bookings/${booking.id}`}
            showClient={showClient}
          />
        </li>
      ))}
    </ul>
  );
}
