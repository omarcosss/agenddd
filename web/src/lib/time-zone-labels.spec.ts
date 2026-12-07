import { describe, expect, it } from 'vitest';
import {
  timeZoneChoices,
  timeZoneLabel,
  timeZoneMatches,
  timeZoneOption,
} from './time-zone-labels';
import { todayIn, zonedDateTimeToIso } from './time';

const winter = new Date('2026-01-15T12:00:00Z');
const summer = new Date('2026-07-15T12:00:00Z');

describe('friendly time zone labels', () => {
  it('uses readable Portuguese and English labels', () => {
    expect(timeZoneLabel('America/Sao_Paulo', 'pt-BR')).toBe(
      'Horário de São Paulo',
    );
    expect(timeZoneLabel('America/Maceio', 'en')).toBe('Maceió time');
    expect(timeZoneLabel('UTC', 'en')).toBe('UTC');
  });

  it('includes saved aliases without replacing their identifiers', () => {
    expect(
      timeZoneChoices('pt-BR', winter, ['Brazil/East']).find(
        ({ id }) => id === 'Brazil/East',
      ),
    ).toMatchObject({ id: 'Brazil/East', label: 'São Paulo · UTC−03:00' });
    expect(timeZoneOption('Unknown/Zone', 'en', winter)).toBeNull();
  });

  it('searches a city, regional name, offset and pasted identifier', () => {
    const choices = timeZoneChoices('pt-BR', winter, []);
    expect(choices[0]?.id).toBe('America/Sao_Paulo');
    for (const [query, zone] of [
      ['Sao Paulo', 'America/Sao_Paulo'],
      ['Brasília', 'America/Sao_Paulo'],
      ['Maceió', 'America/Maceio'],
      ['UTC-03:00', 'America/Sao_Paulo'],
      ['Europe/London', 'Europe/London'],
      ['UTC', 'UTC'],
    ] as const) {
      expect(
        choices
          .filter(({ search }) => timeZoneMatches(search, query))
          .map(({ id }) => id),
      ).toContain(zone);
    }
  });

  it('shows the offset of the actual instant across a daylight-saving change', () => {
    expect(
      timeZoneLabel('America/New_York', 'en', {
        instant: winter,
        showOffset: true,
      }),
    ).toBe('New York time · UTC−05:00');
    expect(
      timeZoneLabel('America/New_York', 'en', {
        instant: summer,
        showOffset: true,
      }),
    ).toBe('New York time · UTC−04:00');
  });

  it('preserves the time conversion when zones disagree about the day', () => {
    const instant = zonedDateTimeToIso('2026-07-15T23:30', 'America/Sao_Paulo');
    expect(instant).toBe('2026-07-16T02:30:00.000Z');
    expect(todayIn('America/Sao_Paulo', new Date(instant))).toBe('2026-07-15');
    expect(todayIn('Europe/London', new Date(instant))).toBe('2026-07-16');
  });
});
