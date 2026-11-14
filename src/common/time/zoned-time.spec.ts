import {
  addDays,
  isValidLocalDate,
  isValidTimeZone,
  localDateOf,
  weekdayOf,
  zonedTimeToInstant,
  zoneOffsetMs,
} from './zoned-time.js';

const iso = (instant: number) => new Date(instant).toISOString();

describe('zoned time', () => {
  it('converts wall-clock time in a fixed-offset zone', () => {
    expect(
      iso(zonedTimeToInstant('2026-11-16', 9 * 60, 'America/Sao_Paulo')),
    ).toBe('2026-11-16T12:00:00.000Z');
    expect(iso(zonedTimeToInstant('2026-11-16', 0, 'UTC'))).toBe(
      '2026-11-16T00:00:00.000Z',
    );
  });

  it('treats minute 1440 as the next midnight', () => {
    expect(
      iso(zonedTimeToInstant('2026-11-16', 1440, 'America/Sao_Paulo')),
    ).toBe('2026-11-17T03:00:00.000Z');
  });

  it('follows daylight saving time', () => {
    // New York: EST (-5) in January, EDT (-4) in July.
    expect(
      iso(zonedTimeToInstant('2026-01-15', 9 * 60, 'America/New_York')),
    ).toBe('2026-01-15T14:00:00.000Z');
    expect(
      iso(zonedTimeToInstant('2026-07-15', 9 * 60, 'America/New_York')),
    ).toBe('2026-07-15T13:00:00.000Z');
    expect(
      zoneOffsetMs(Date.parse('2026-07-15T12:00:00Z'), 'America/New_York'),
    ).toBe(-4 * 3_600_000);
  });

  it('moves a skipped time to the instant the clocks jump to', () => {
    // 2026-03-08 02:30 does not exist in New York: clocks go from 02:00 to 03:00.
    expect(
      iso(zonedTimeToInstant('2026-03-08', 2 * 60 + 30, 'America/New_York')),
    ).toBe('2026-03-08T07:30:00.000Z');
  });

  it('resolves a repeated time to its first occurrence', () => {
    // 2026-11-01 01:30 happens twice in New York; the first is still EDT.
    expect(iso(zonedTimeToInstant('2026-11-01', 90, 'America/New_York'))).toBe(
      '2026-11-01T05:30:00.000Z',
    );
  });

  it('finds the local date of an instant', () => {
    expect(
      localDateOf(Date.parse('2026-11-17T01:00:00Z'), 'America/Sao_Paulo'),
    ).toBe('2026-11-16');
    expect(localDateOf(Date.parse('2026-11-17T01:00:00Z'), 'Asia/Tokyo')).toBe(
      '2026-11-17',
    );
  });

  it('does date arithmetic without a zone', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(weekdayOf('2026-11-16')).toBe(1);
    expect(weekdayOf('2026-11-15')).toBe(0);
  });

  it('validates dates and zones', () => {
    expect(isValidLocalDate('2026-02-28')).toBe(true);
    expect(isValidLocalDate('2026-02-30')).toBe(false);
    expect(isValidLocalDate('16/11/2026')).toBe(false);
    expect(isValidTimeZone('America/Sao_Paulo')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(() => addDays('nope', 1)).toThrow(RangeError);
  });
});
