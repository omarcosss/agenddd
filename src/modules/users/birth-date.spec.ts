import { birthDateSchema, isPlausibleBirthDate } from './birth-date.js';
import { updateProfileSchema } from './users.schemas.js';

const now = new Date('2026-11-15T12:00:00Z');

describe('isPlausibleBirthDate', () => {
  it.each(['1990-05-17', '2026-11-14', '1906-11-15', '2000-02-29'])(
    'accepts %s',
    (value) => {
      expect(isPlausibleBirthDate(value, now)).toBe(true);
    },
  );

  it.each([
    ['today', '2026-11-15'],
    ['a day in the future', '2027-01-01'],
    ['more than 120 years ago', '1906-11-14'],
    ['a distant century', '1026-11-15'],
    ['a day that does not exist', '1999-02-29'],
    ['a month that does not exist', '1999-13-01'],
    ['another format', '17/05/1990'],
    ['a date with a time', '1990-05-17T00:00:00Z'],
    ['nothing', ''],
  ])('rejects %s', (_name, value) => {
    expect(isPlausibleBirthDate(value, now)).toBe(false);
  });
});

describe('profile validation', () => {
  it('trims the name and limits its length', () => {
    expect(updateProfileSchema.parse({ name: '  Clara Lima  ' }).name).toBe(
      'Clara Lima',
    );
    expect(updateProfileSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ name: 'C' }).success).toBe(false);
    expect(
      updateProfileSchema.safeParse({ name: 'x'.repeat(81) }).success,
    ).toBe(false);
  });

  it('checks the date of birth', () => {
    expect(birthDateSchema.safeParse('1990-05-17').success).toBe(true);
    expect(birthDateSchema.safeParse('2999-01-01').success).toBe(false);
    expect(
      updateProfileSchema.safeParse({ birthDate: '1800-01-01' }).success,
    ).toBe(false);
  });
});
