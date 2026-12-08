import { formatMoney, parseMoney } from './money';

describe('formatMoney', () => {
  it('shows two decimals with the locale separators', () => {
    expect(formatMoney('1250.50', 'pt-BR')).toBe('1.250,50');
    expect(formatMoney('1250.50', 'en')).toBe('1,250.50');
    expect(formatMoney('0.05', 'pt-BR')).toBe('0,05');
  });

  it('shows nothing for no price', () => {
    expect(formatMoney('', 'pt-BR')).toBe('');
  });
});

describe('parseMoney', () => {
  it('fills the digits in from the right', () => {
    expect(parseMoney('1', '', undefined)).toBe('0.01');
    expect(parseMoney('0,125', '0,12', undefined)).toBe('1.25');
    expect(parseMoney('1.250,50', '', undefined)).toBe('1250.50');
  });

  it('clears when everything is deleted', () => {
    expect(parseMoney('', '0,01')).toBe('');
    expect(parseMoney('abc', '')).toBe('');
  });

  it('keeps a typed zero, and clears when deleting back to zero', () => {
    expect(parseMoney('0', '')).toBe('0.00');
    expect(parseMoney('0,0', '0,00')).toBe('');
    expect(parseMoney('0,005', '0,00')).toBe('0.05');
  });

  it('refuses what is past the maximum', () => {
    expect(parseMoney('1.000.000,01', '1.000.000,00', 100_000_000)).toBe(
      undefined,
    );
    expect(parseMoney('1.000.000,00', '100.000,00', 100_000_000)).toBe(
      '1000000.00',
    );
    expect(parseMoney('1'.repeat(13), '')).toBe(undefined);
  });
});
