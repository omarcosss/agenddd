import { maskPhone, normalizePhone, phoneSchema } from './phone.js';

describe('normalizePhone', () => {
  it.each([
    ['(82) 99999-9999', '+5582999999999'],
    ['82 99999 9999', '+5582999999999'],
    ['82999999999', '+5582999999999'],
    ['082 99999-9999', '+5582999999999'],
    ['8233334444', '+558233334444'],
    ['  82.99999.9999 ', '+5582999999999'],
  ])('assumes +55 for %s, typed without a country code', (typed, expected) => {
    expect(normalizePhone(typed)).toBe(expected);
  });

  it.each([
    ['+5582999999999', '+5582999999999'],
    ['+55 (82) 99999-9999', '+5582999999999'],
    ['5582999999999', '+5582999999999'],
    ['55 82 3333-4444', '+558233334444'],
    ['005582999999999', '+5582999999999'],
    ['+1 (415) 555-2671', '+14155552671'],
    ['+351 912 345 678', '+351912345678'],
    ['00351912345678', '+351912345678'],
  ])('keeps the country code of %s', (typed, expected) => {
    expect(normalizePhone(typed)).toBe(expected);
  });

  it('reads a number that starts with 55 but is too short to carry a country code as national', () => {
    // Area code 55 (Rio Grande do Sul) and a 9-digit number.
    expect(normalizePhone('55 99999-9999')).toBe('+5555999999999');
  });

  it.each([
    ['nothing', ''],
    ['letters', 'meu telefone'],
    ['a number mixed with letters', '82 99999-9999 ramal 2'],
    ['a number without area code', '99999-9999'],
    ['too few digits', '82 9999'],
    ['too many digits', '82 99999-99999'],
    ['an area code that starts with 0', '+55 02 99999-9999'],
    ['a country code that starts with 0', '+0 82 99999 9999'],
    ['more than 15 digits', '+1234567890123456'],
    ['an e-mail', 'a@b.co'],
  ])('rejects %s', (_name, typed) => {
    expect(normalizePhone(typed)).toBeNull();
  });
});

describe('phoneSchema', () => {
  it('parses to E.164', () => {
    expect(phoneSchema.parse('(82) 99999-9999')).toBe('+5582999999999');
  });

  it('fails on what is not a phone number', () => {
    expect(phoneSchema.safeParse('123').success).toBe(false);
    expect(phoneSchema.safeParse('9'.repeat(40)).success).toBe(false);
  });
});

describe('maskPhone', () => {
  it('keeps the country code and the last two digits', () => {
    expect(maskPhone('+5582999999999')).toBe('+55*********99');
    expect(maskPhone('+14155552671')).toBe('+14*******71');
  });

  it('shows nothing of what is too short to mask', () => {
    expect(maskPhone('+12345')).toBe('***');
  });
});
