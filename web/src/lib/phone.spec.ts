import { countryOf, formatPhone, toCountry, toE164 } from './phone';

describe('formatPhone', () => {
  it('formats a Brazilian number as it is typed', () => {
    expect(formatPhone('82', 'BR')).toBe('82');
    expect(formatPhone('829', 'BR')).toBe('(82) 9');
    expect(formatPhone('82999999999', 'BR')).toBe('(82) 99999-9999');
  });

  it('follows the selected country and drops the leading 0', () => {
    expect(formatPhone('2125551234', 'US')).toBe('(212) 555-1234');
    expect(formatPhone('082999999999', 'BR')).toBe('(82) 99999-9999');
  });

  it('keeps a number with its own country code international', () => {
    expect(formatPhone('+12125551234', 'BR')).toBe('+1 212 555 1234');
    expect(countryOf('+351 912 345 678')).toBe('PT');
  });
});

describe('toE164', () => {
  it('adds the selected country code', () => {
    expect(toE164('(82) 99999-9999', 'BR')).toBe('+5582999999999');
    expect(toE164('(55) 99999-9999', 'BR')).toBe('+5555999999999');
    expect(toE164('(212) 555-1234', 'US')).toBe('+12125551234');
  });

  it('respects a country code that was typed', () => {
    expect(toE164('+1 212 555 1234', 'BR')).toBe('+12125551234');
    expect(toE164('55 82 99999 9999', 'BR')).toBe('+5582999999999');
  });

  it('leaves empty empty, and falls back to Brazil', () => {
    expect(toE164('', 'BR')).toBe('');
    expect(toCountry(undefined)).toBe('BR');
  });
});
