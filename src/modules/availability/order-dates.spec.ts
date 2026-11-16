import type { Schedule } from './availability.engine.js';
import {
  computeOrderDates,
  daysBetween,
  type OrderDatesInput,
} from './order-dates.js';

const TZ = 'America/Sao_Paulo'; // UTC-3, no daylight saving time
const sp = (date: string, time: string) =>
  Date.parse(`${date}T${time}:00-03:00`);
/** Pickup times as São Paulo wall-clock `HH:mm`. */
const clock = (instants: number[]) =>
  instants.map((instant) =>
    new Date(instant - 3 * 3_600_000).toISOString().slice(11, 16),
  );

// Tuesday to Saturday, 09:00 to 12:00.
const bakery: Schedule = {
  timeZone: TZ,
  workingHours: [2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    startMinute: 9 * 60,
    endMinute: 12 * 60,
  })),
  exceptions: [],
};

const input = (overrides: Partial<OrderDatesInput> = {}): OrderDatesInput => ({
  business: bakery,
  // Monday 16 to Sunday 22 of November 2026.
  from: '2026-11-16',
  to: '2026-11-22',
  slotIntervalMinutes: 60,
  capacity: null,
  confirmedPerDay: new Map(),
  notBefore: sp('2026-11-16', '00:00'),
  ...overrides,
});

describe('computeOrderDates (RF19)', () => {
  it('offers the open days with pickup times on the grid', () => {
    const dates = computeOrderDates(input());
    expect(dates.map((day) => day.date)).toEqual([
      '2026-11-17',
      '2026-11-18',
      '2026-11-19',
      '2026-11-20',
      '2026-11-21',
    ]);
    expect(clock(dates[0]!.pickupTimes)).toEqual(['09:00', '10:00', '11:00']);
    expect(dates.every((day) => day.remaining === null)).toBe(true);
  });

  it('starts after the production time, in elapsed time', () => {
    // Ordered on Monday at 10:00 with 48 hours of production: Wednesday 10:00.
    const dates = computeOrderDates(
      input({ notBefore: sp('2026-11-16', '10:00') + 48 * 3_600_000 }),
    );
    expect(dates[0]!.date).toBe('2026-11-18');
    expect(clock(dates[0]!.pickupTimes)).toEqual(['10:00', '11:00']);
  });

  it('stops at the booking horizon', () => {
    const dates = computeOrderDates(
      input({ notAfter: sp('2026-11-18', '09:30') }),
    );
    expect(dates.map((day) => day.date)).toEqual(['2026-11-17', '2026-11-18']);
    expect(clock(dates[1]!.pickupTimes)).toEqual(['09:00']);
  });

  it('leaves out closed days, holidays and blocked hours', () => {
    const dates = computeOrderDates(
      input({
        business: {
          ...bakery,
          exceptions: [
            // A holiday on Thursday, a closed morning hour on Friday.
            {
              type: 'block',
              start: sp('2026-11-19', '00:00'),
              end: sp('2026-11-20', '00:00'),
            },
            {
              type: 'block',
              start: sp('2026-11-20', '09:00'),
              end: sp('2026-11-20', '10:00'),
            },
            // Open for an hour on the Sunday.
            {
              type: 'extra',
              start: sp('2026-11-22', '10:00'),
              end: sp('2026-11-22', '11:00'),
            },
          ],
        },
      }),
    );
    expect(dates.map((day) => day.date)).toEqual([
      '2026-11-17',
      '2026-11-18',
      '2026-11-20',
      '2026-11-21',
      '2026-11-22',
    ]);
    expect(clock(dates[2]!.pickupTimes)).toEqual(['10:00', '11:00']);
    expect(clock(dates[4]!.pickupTimes)).toEqual(['10:00']);
  });

  it('counts the capacity left and lists a full day without pickup times', () => {
    const dates = computeOrderDates(
      input({
        capacity: 6,
        confirmedPerDay: new Map([
          ['2026-11-17', 6],
          ['2026-11-18', 2],
          ['2026-11-19', 9],
        ]),
      }),
    );
    expect(dates.slice(0, 4)).toMatchObject([
      { date: '2026-11-17', remaining: 0, pickupTimes: [] },
      { date: '2026-11-18', remaining: 4 },
      { date: '2026-11-19', remaining: 0, pickupTimes: [] },
      { date: '2026-11-20', remaining: 6 },
    ]);
    expect(dates[1]!.pickupTimes).toHaveLength(3);
  });

  it("groups pickup times by the tenant's local day", () => {
    // Tokyo opens 08:00 to 10:00, which is 23:00 to 01:00 UTC across two UTC days.
    const dates = computeOrderDates(
      input({
        business: {
          timeZone: 'Asia/Tokyo',
          workingHours: [
            { weekday: 2, startMinute: 8 * 60, endMinute: 10 * 60 },
          ],
          exceptions: [],
        },
        notBefore: 0,
      }),
    );
    expect(dates).toEqual([
      {
        date: '2026-11-17',
        remaining: null,
        pickupTimes: [
          Date.parse('2026-11-16T23:00:00Z'),
          Date.parse('2026-11-17T00:00:00Z'),
        ],
      },
    ]);
  });

  it('returns nothing for an empty range or a nonsensical grid', () => {
    expect(computeOrderDates(input({ to: '2026-11-15' }))).toEqual([]);
    expect(computeOrderDates(input({ slotIntervalMinutes: 0 }))).toEqual([]);
  });

  it('counts the days of a range, both ends included', () => {
    expect(daysBetween('2026-11-16', '2026-11-16')).toBe(1);
    expect(daysBetween('2026-11-16', '2026-12-16')).toBe(31);
    expect(daysBetween('2026-11-16', '2026-11-15')).toBe(0);
  });
});
