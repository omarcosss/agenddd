import { todayIn, zonedDateTimeToIso, addDays, validDate } from './time';

describe('time helpers', () => {
  it('reads a datetime-local value in the given zone', () => {
    expect(zonedDateTimeToIso('2026-11-20T08:00', 'America/Sao_Paulo')).toBe(
      '2026-11-20T11:00:00.000Z',
    );
    expect(zonedDateTimeToIso('2026-07-15T09:30', 'America/New_York')).toBe(
      '2026-07-15T13:30:00.000Z',
    );
    expect(zonedDateTimeToIso('2026-01-15T09:30', 'America/New_York')).toBe(
      '2026-01-15T14:30:00.000Z',
    );
  });

  it('returns an empty string for a value it cannot read', () => {
    expect(zonedDateTimeToIso('', 'UTC')).toBe('');
    expect(zonedDateTimeToIso('20/11/2026 08:00', 'UTC')).toBe('');
  });

  it('finds today on the calendar of a zone', () => {
    const instant = new Date('2026-11-17T01:00:00Z');
    expect(todayIn('America/Sao_Paulo', instant)).toBe('2026-11-16');
    expect(todayIn('Asia/Tokyo', instant)).toBe('2026-11-17');
  });

  it('adds calendar days across months and years', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-11-16', 13)).toBe('2026-11-29');
  });
});

describe('validDate', () => {
  it('keeps real days and refuses anything else', () => {
    expect(validDate('2026-02-28')).toBe('2026-02-28');
    for (const value of [undefined, '', 'zzz', '2026-02-31', '2026-12-99']) {
      expect(validDate(value)).toBeNull();
    }
  });
});
