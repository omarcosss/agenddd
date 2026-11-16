import { getTranslations } from 'next-intl/server';
import { DateTime } from './DateTime';

interface TimeRangeProps {
  /** ISO 8601 instants, as the API returns them. */
  start: string;
  end: string;
  timeZone: string;
  mode?: 'full' | 'time';
}

/** "From ... to ...", in the page's language. */
export async function TimeRange({
  start,
  end,
  timeZone,
  mode = 'full',
}: TimeRangeProps) {
  const t = await getTranslations('common');
  return (
    <span data-time-range>
      {t.rich('range', {
        start: () => <DateTime value={start} timeZone={timeZone} mode={mode} />,
        end: () => <DateTime value={end} timeZone={timeZone} mode={mode} />,
      })}
    </span>
  );
}
