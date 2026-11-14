import { todayIn, zonedDateTimeToIso } from './time';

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
});
