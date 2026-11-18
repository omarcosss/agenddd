import type { AvailabilityResponse } from '@/lib/api';
import { addDays } from '@/lib/time';

/** How far ahead the staff calendar is checked; the public one uses the business's limit. */
export const CALENDAR_DAYS = 90;

/** The availability endpoint answers at most this many days at a time. */
const CHUNK_DAYS = 31;

/** The local day of an instant in a zone, `YYYY-MM-DD`. */
function dayIn(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(instant));
}

/**
 * The days of `count` days from `from` on which no resource has a free slot:
 * the calendar grays them out, so a client does not pick a day with nothing
 * in it. Days beyond the window are not listed and stay pickable.
 */
export async function closedDays(
  load: (date: string, days: number) => Promise<AvailabilityResponse>,
  from: string,
  count: number,
): Promise<string[]> {
  const chunks: { date: string; days: number }[] = [];
  for (let offset = 0; offset < count; offset += CHUNK_DAYS) {
    chunks.push({
      date: addDays(from, offset),
      days: Math.min(CHUNK_DAYS, count - offset),
    });
  }
  const answers = await Promise.all(
    chunks.map(({ date, days }) => load(date, days)),
  );
  const open = new Set<string>();
  for (const answer of answers) {
    for (const resource of answer.resources) {
      for (const slot of resource.slots) {
        open.add(dayIn(slot.startsAt, resource.timezone));
      }
    }
  }
  const closed: string[] = [];
  for (let offset = 0; offset < count; offset++) {
    const day = addDays(from, offset);
    if (!open.has(day)) {
      closed.push(day);
    }
  }
  return closed;
}
