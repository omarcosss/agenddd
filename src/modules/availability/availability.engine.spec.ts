import {
  computeSlots,
  isSlotAvailable,
  mergeIntervals,
  openWindows,
  overlaps,
  rangeOf,
  subtractIntervals,
  type AvailabilityInput,
  type Interval,
  type Schedule,
} from './availability.engine.js';

const TZ = 'America/Sao_Paulo'; // UTC-3, no daylight saving time
const MONDAY = '2026-11-16';

/** An instant from São Paulo wall-clock time. */
const sp = (date: string, time: string) =>
  Date.parse(`${date}T${time}:00-03:00`);
const at = (time: string, date = MONDAY) => sp(date, time);
const interval = (start: string, end: string, date = MONDAY): Interval => ({
  start: at(start, date),
  end: at(end, date),
});
/** Slot start times as São Paulo wall-clock `HH:mm`. */
const starts = (slots: Interval[]) =>
  slots.map((slot) =>
    new Date(slot.start - 3 * 3_600_000).toISOString().slice(11, 16),
  );

const input = (
  overrides: Partial<AvailabilityInput> = {},
): AvailabilityInput => ({
  timeZone: TZ,
  from: MONDAY,
  days: 1,
  workingHours: [{ weekday: 1, startMinute: 9 * 60, endMinute: 12 * 60 }],
  exceptions: [],
  busy: [],
  durationMinutes: 60,
  slotIntervalMinutes: 30,
  ...overrides,
});

describe('interval helpers', () => {
  it('treats intervals as half-open: touching is not overlapping', () => {
    expect(
      overlaps(interval('09:00', '10:00'), interval('10:00', '11:00')),
    ).toBe(false);
    expect(
      overlaps(interval('09:00', '10:01'), interval('10:00', '11:00')),
    ).toBe(true);
    expect(
      overlaps(interval('09:00', '12:00'), interval('10:00', '11:00')),
    ).toBe(true);
  });

  it('merges overlapping and touching intervals and drops empty ones', () => {
    expect(
      mergeIntervals([
        interval('11:00', '12:00'),
        interval('09:00', '10:00'),
        interval('10:00', '10:30'),
        interval('09:30', '09:45'),
        interval('14:00', '14:00'),
      ]),
    ).toEqual([interval('09:00', '10:30'), interval('11:00', '12:00')]);
    expect(mergeIntervals([])).toEqual([]);
  });

  it('does not mutate its input when merging', () => {
    const original = [interval('09:00', '10:00'), interval('09:30', '11:00')];
    const copy = structuredClone(original);
    mergeIntervals(original);
    expect(original).toEqual(copy);
  });

  it('subtracts intervals from the middle, the edges and across several bases', () => {
    const base = [interval('09:00', '12:00'), interval('13:00', '18:00')];
    expect(subtractIntervals(base, [interval('10:00', '11:00')])).toEqual([
      interval('09:00', '10:00'),
      interval('11:00', '12:00'),
      interval('13:00', '18:00'),
    ]);
    expect(
      subtractIntervals(base, [
        interval('08:00', '09:30'),
        interval('17:00', '19:00'),
      ]),
    ).toEqual([interval('09:30', '12:00'), interval('13:00', '17:00')]);
    expect(subtractIntervals(base, [interval('11:00', '14:00')])).toEqual([
      interval('09:00', '11:00'),
      interval('14:00', '18:00'),
    ]);
    expect(subtractIntervals(base, [interval('08:00', '19:00')])).toEqual([]);
    expect(subtractIntervals(base, [])).toEqual(base);
    expect(
      subtractIntervals(base, [
        interval('06:00', '07:00'),
        interval('12:00', '13:00'),
      ]),
    ).toEqual(base);
  });
});

describe('openWindows', () => {
  it('converts local working hours to instants', () => {
    expect(openWindows(input())).toEqual([interval('09:00', '12:00')]);
    expect(rangeOf(input())).toEqual({
      start: at('00:00'),
      end: sp('2026-11-17', '00:00'),
    });
  });

  it('uses the hours of each weekday in a multi-day range', () => {
    const windows = openWindows(
      input({
        from: '2026-11-15', // Sunday
        days: 3,
        workingHours: [
          { weekday: 1, startMinute: 540, endMinute: 720 },
          { weekday: 2, startMinute: 600, endMinute: 660 },
        ],
      }),
    );
    expect(windows).toEqual([
      interval('09:00', '12:00', '2026-11-16'),
      interval('10:00', '11:00', '2026-11-17'),
    ]);
  });

  it('supports hours that end at midnight', () => {
    const [window] = openWindows(
      input({
        workingHours: [{ weekday: 1, startMinute: 22 * 60, endMinute: 1440 }],
      }),
    );
    expect(window).toEqual({
      start: at('22:00'),
      end: sp('2026-11-17', '00:00'),
    });
  });

  it('adds extra hours, clipped to the requested days, after removing blocks', () => {
    const windows = openWindows(
      input({
        from: '2026-11-15', // Sunday: closed
        exceptions: [
          {
            type: 'extra',
            start: sp('2026-11-14', '22:00'),
            end: sp('2026-11-15', '02:00'),
          },
          { type: 'extra', ...interval('10:00', '14:00', '2026-11-15') },
          { type: 'block', ...interval('09:00', '11:00', '2026-11-15') },
        ],
      }),
    );
    expect(windows).toEqual([
      interval('00:00', '02:00', '2026-11-15'),
      interval('10:00', '14:00', '2026-11-15'),
    ]);
  });

  it("lets the resource's extra hours open time its own block closed", () => {
    const windows = openWindows(
      input({
        exceptions: [
          { type: 'extra', ...interval('12:00', '14:00') },
          { type: 'block', ...interval('00:00', '23:59') },
        ],
      }),
    );
    expect(windows).toEqual([interval('12:00', '14:00')]);
  });
});

describe('openWindows with the establishment hours (RF04, RF16)', () => {
  const business = (overrides: Partial<Schedule> = {}): Schedule => ({
    timeZone: TZ,
    // Monday 08:00 to 18:00.
    workingHours: [{ weekday: 1, startMinute: 8 * 60, endMinute: 18 * 60 }],
    exceptions: [],
    ...overrides,
  });

  it('a resource that inherits opens when the establishment does', () => {
    expect(
      openWindows(input({ business: business(), usesBusinessHours: true })),
    ).toEqual([interval('08:00', '18:00')]);
  });

  it('a resource with hours of its own uses them instead, without crossing them', () => {
    expect(
      openWindows(
        input({
          business: business(),
          usesBusinessHours: false,
          // 07:00 to 09:00: earlier than the establishment opens.
          workingHours: [
            { weekday: 1, startMinute: 7 * 60, endMinute: 9 * 60 },
          ],
        }),
      ),
    ).toEqual([interval('07:00', '09:00')]);
  });

  it("the establishment's blocks close every resource, inheriting or not", () => {
    const holiday = business({
      exceptions: [{ type: 'block', ...interval('12:00', '14:00') }],
    });
    expect(
      openWindows(input({ business: holiday, usesBusinessHours: true })),
    ).toEqual([interval('08:00', '12:00'), interval('14:00', '18:00')]);
    expect(
      openWindows(
        input({
          business: holiday,
          usesBusinessHours: false,
          workingHours: [
            { weekday: 1, startMinute: 9 * 60, endMinute: 13 * 60 },
          ],
        }),
      ),
    ).toEqual([interval('09:00', '12:00')]);
  });

  it("the establishment's extra hours open only the resources that inherit", () => {
    const extra = business({
      exceptions: [{ type: 'extra', ...interval('18:00', '20:00') }],
    });
    expect(
      openWindows(input({ business: extra, usesBusinessHours: true })),
    ).toEqual([interval('08:00', '20:00')]);
    expect(
      openWindows(input({ business: extra, usesBusinessHours: false })),
    ).toEqual([interval('09:00', '12:00')]);
  });

  it("the resource's blocks and extra hours come after the establishment's", () => {
    const windows = openWindows(
      input({
        business: business({
          exceptions: [{ type: 'block', ...interval('10:00', '16:00') }],
        }),
        usesBusinessHours: true,
        exceptions: [
          { type: 'block', ...interval('08:00', '09:00') },
          // Works through the establishment's block.
          { type: 'extra', ...interval('11:00', '12:00') },
        ],
      }),
    );
    expect(windows).toEqual([
      interval('09:00', '10:00'),
      interval('11:00', '12:00'),
      interval('16:00', '18:00'),
    ]);
  });

  it("reads the establishment's hours in the tenant's zone when the resource has another", () => {
    // Open 22:00 to midnight in São Paulo every day: 01:00 to 03:00 UTC the next day.
    const late = business({
      workingHours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        startMinute: 22 * 60,
        endMinute: 24 * 60,
      })),
    });
    const windows = openWindows(
      input({
        timeZone: 'UTC',
        from: MONDAY,
        business: late,
        usesBusinessHours: true,
      }),
    );
    // Monday in UTC holds Sunday night in São Paulo, and Monday night's
    // window starts on Tuesday in UTC.
    expect(windows).toEqual([
      {
        start: Date.parse(`${MONDAY}T01:00:00Z`),
        end: Date.parse(`${MONDAY}T03:00:00Z`),
      },
    ]);
  });

  it('a resource that inherits from an establishment with no hours is closed', () => {
    expect(
      openWindows(
        input({
          business: business({ workingHours: [] }),
          usesBusinessHours: true,
        }),
      ),
    ).toEqual([]);
  });
});

describe('computeSlots', () => {
  it('offers every grid start whose slot fits in the open window', () => {
    expect(starts(computeSlots(input()))).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
    ]);
  });

  it('returns slots with the service duration', () => {
    const [first] = computeSlots(input({ durationMinutes: 45 }));
    expect(first).toEqual(interval('09:00', '09:45'));
  });

  it('offers nothing when the service is longer than the window', () => {
    expect(computeSlots(input({ durationMinutes: 181 }))).toEqual([]);
    expect(starts(computeSlots(input({ durationMinutes: 180 })))).toEqual([
      '09:00',
    ]);
  });

  it('offers nothing on a day without working hours', () => {
    expect(computeSlots(input({ from: '2026-11-15' }))).toEqual([]);
  });

  it('removes slots that overlap a booking', () => {
    const slots = computeSlots(input({ busy: [interval('10:00', '11:00')] }));
    expect(starts(slots)).toEqual(['09:00', '11:00']);
  });

  it('keeps slots that only touch a booking', () => {
    const slots = computeSlots(
      input({ slotIntervalMinutes: 60, busy: [interval('10:00', '11:00')] }),
    );
    expect(starts(slots)).toEqual(['09:00', '11:00']);
  });

  it('handles unsorted and overlapping bookings', () => {
    const slots = computeSlots(
      input({
        workingHours: [{ weekday: 1, startMinute: 9 * 60, endMinute: 18 * 60 }],
        busy: [
          interval('15:00', '16:00'),
          interval('09:00', '10:00'),
          interval('09:30', '11:30'),
          interval('07:00', '08:00'),
        ],
        slotIntervalMinutes: 60,
      }),
    );
    expect(starts(slots)).toEqual([
      '12:00',
      '13:00',
      '14:00',
      '16:00',
      '17:00',
    ]);
  });

  it('never offers a slot that spans a break between two windows', () => {
    const slots = computeSlots(
      input({
        workingHours: [
          { weekday: 1, startMinute: 9 * 60, endMinute: 12 * 60 },
          { weekday: 1, startMinute: 13 * 60, endMinute: 15 * 60 },
        ],
        durationMinutes: 90,
      }),
    );
    expect(starts(slots)).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '13:00',
      '13:30',
    ]);
  });

  it('merges windows that touch, so a slot may cross their boundary', () => {
    const slots = computeSlots(
      input({
        workingHours: [
          { weekday: 1, startMinute: 9 * 60, endMinute: 10 * 60 },
          { weekday: 1, startMinute: 10 * 60, endMinute: 11 * 60 },
        ],
        durationMinutes: 90,
      }),
    );
    expect(starts(slots)).toEqual(['09:00', '09:30']);
  });

  it('removes blocked time and restarts the grid after it', () => {
    const slots = computeSlots(
      input({ exceptions: [{ type: 'block', ...interval('09:45', '10:15') }] }),
    );
    expect(starts(slots)).toEqual(['10:15', '10:45']);
  });

  it('offers nothing on a fully blocked day', () => {
    const slots = computeSlots(
      input({
        exceptions: [
          { type: 'block', start: at('00:00'), end: sp('2026-11-17', '00:00') },
        ],
      }),
    );
    expect(slots).toEqual([]);
  });

  it('offers slots in extra hours on a closed day', () => {
    const slots = computeSlots(
      input({
        from: '2026-11-15',
        exceptions: [
          { type: 'extra', ...interval('14:00', '16:00', '2026-11-15') },
        ],
      }),
    );
    expect(starts(slots)).toEqual(['14:00', '14:30', '15:00']);
  });

  it('applies the minimum notice and the booking horizon', () => {
    expect(starts(computeSlots(input({ notBefore: at('09:45') })))).toEqual([
      '10:00',
      '10:30',
      '11:00',
    ]);
    expect(starts(computeSlots(input({ notBefore: at('10:00') })))).toEqual([
      '10:00',
      '10:30',
      '11:00',
    ]);
    expect(starts(computeSlots(input({ notAfter: at('09:30') })))).toEqual([
      '09:00',
      '09:30',
    ]);
    expect(computeSlots(input({ notBefore: at('12:00') }))).toEqual([]);
    expect(computeSlots(input({ notAfter: at('08:00') }))).toEqual([]);
  });

  it('returns slots of several days in ascending order', () => {
    const slots = computeSlots(
      input({
        days: 8,
        durationMinutes: 180,
        busy: [interval('09:00', '10:00', '2026-11-23')],
      }),
    );
    expect(slots).toEqual([interval('09:00', '12:00', '2026-11-16')]);
  });

  it('keeps wall-clock hours across daylight saving changes', () => {
    const newYork = (from: string) =>
      computeSlots({
        timeZone: 'America/New_York',
        from,
        days: 1,
        workingHours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
          weekday,
          startMinute: 9 * 60,
          endMinute: 11 * 60,
        })),
        exceptions: [],
        busy: [],
        durationMinutes: 60,
        slotIntervalMinutes: 60,
      }).map((slot) => new Date(slot.start).toISOString());

    // Saturday before the spring change (EST, -5) and the Sunday of the change (EDT, -4).
    expect(newYork('2026-03-07')).toEqual([
      '2026-03-07T14:00:00.000Z',
      '2026-03-07T15:00:00.000Z',
    ]);
    expect(newYork('2026-03-08')).toEqual([
      '2026-03-08T13:00:00.000Z',
      '2026-03-08T14:00:00.000Z',
    ]);
  });

  it('counts 23 hours on the day clocks spring forward', () => {
    const slots = computeSlots({
      timeZone: 'America/New_York',
      from: '2026-03-08',
      days: 1,
      workingHours: [{ weekday: 0, startMinute: 0, endMinute: 1440 }],
      exceptions: [],
      busy: [],
      durationMinutes: 60,
      slotIntervalMinutes: 60,
    });
    expect(slots).toHaveLength(23);
  });

  it('returns nothing for nonsensical input', () => {
    expect(computeSlots(input({ days: 0 }))).toEqual([]);
    expect(computeSlots(input({ durationMinutes: 0 }))).toEqual([]);
    expect(computeSlots(input({ slotIntervalMinutes: 0 }))).toEqual([]);
  });
});

describe('isSlotAvailable', () => {
  it('accepts only exact slot starts', () => {
    const base = input({ busy: [interval('10:00', '11:00')] });
    expect(isSlotAvailable(base, at('09:00'))).toBe(true);
    expect(isSlotAvailable(base, at('11:00'))).toBe(true);
    expect(isSlotAvailable(base, at('09:10'))).toBe(false);
    expect(isSlotAvailable(base, at('10:00'))).toBe(false);
    expect(isSlotAvailable(base, at('11:30'))).toBe(false);
    expect(isSlotAvailable(base, at('08:00'))).toBe(false);
  });
});
