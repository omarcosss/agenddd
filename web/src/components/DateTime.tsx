import { getFormatter } from 'next-intl/server';

interface DateTimeProps {
  /** ISO 8601 instant, as the API returns it. */
  value: string;
  /** IANA zone to show it in: the booking's, never the server's. */
  timeZone: string;
  /** `time` shows hours and minutes only. */
  mode?: 'full' | 'time';
  className?: string;
}

/** An instant stored in UTC, shown in a given zone and in the page's language (RNF06). */
export async function DateTime({
  value,
  timeZone,
  mode = 'full',
  className,
}: DateTimeProps) {
  const format = await getFormatter();
  const date = new Date(value);
  return (
    <time dateTime={value} className={className}>
      {mode === 'time'
        ? format.dateTime(date, { timeStyle: 'short', timeZone })
        : format.dateTime(date, {
            dateStyle: 'full',
            timeStyle: 'short',
            timeZone,
          })}
    </time>
  );
}
