import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  filterQuery,
  periodQuery,
  readFilters,
} from './filters';

const ZONE = 'America/Sao_Paulo';
const NOW = new Date('2026-12-05T01:00:00Z');

describe('booking filters', () => {
  it('reads unknown values as the defaults and keeps them out of the URL', () => {
    const filters = readFilters({ period: 'nope', status: 'nope' });
    expect(filters).toEqual(DEFAULT_FILTERS);
    expect(filterQuery(filters)).toBe('');
    expect(filterQuery({ ...filters, status: 'all' })).toBe('status=all');
  });

  it('takes days from the clock of the business', () => {
    // 01:00 UTC on the 5th is still the 4th in São Paulo.
    expect(periodQuery(readFilters({ period: 'today' }), ZONE, NOW)).toEqual({
      from: '2026-12-04T03:00:00.000Z',
      to: '2026-12-05T03:00:00.000Z',
    });
  });

  it('includes the last day of a custom range', () => {
    const filters = readFilters({
      period: 'custom',
      from: '2026-12-10',
      to: '2026-12-11',
    });
    expect(periodQuery(filters, ZONE, NOW)).toEqual({
      from: '2026-12-10T03:00:00.000Z',
      to: '2026-12-12T03:00:00.000Z',
    });
  });
});
