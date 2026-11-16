import en from '../../i18n/en/mail.json' with { type: 'json' };
import {
  bookingPlainText,
  graphemes,
  SMS_MAX_LENGTH,
  truncateSafely,
} from './booking-text.js';
import type { BookingNotification } from './notification-channel.js';
import { reachableChannels } from './notifications.service.js';

type Catalog = { [key: string]: string | Catalog };

const t = (key: string, args: Record<string, string> = {}) => {
  const value = key
    .split('.')
    .reduce<string | Catalog>((node, part) => (node as Catalog)[part]!, en);
  return (value as string).replaceAll(
    /\{(\w+)\}/g,
    (_m, name: string) => args[name] ?? '',
  );
};

const notification = (
  overrides: Partial<BookingNotification> = {},
): BookingNotification => ({
  kind: 'booking_confirmed',
  audience: 'client',
  locale: 'en',
  timeZone: 'America/Sao_Paulo',
  recipient: { name: 'Clara', address: '+5582999999999' },
  tenant: { name: 'Doceria Demo' },
  service: { name: 'Cento de brigadeiro', priceCents: 15000, currency: 'BRL' },
  resource: null,
  client: { name: 'Clara' },
  startsAt: new Date('2026-11-20T13:00:00Z'),
  endsAt: null,
  quoteExpiresAt: null,
  ...overrides,
});

describe('truncateSafely', () => {
  it('keeps short text as it is', () => {
    expect(truncateSafely('Olá', 10)).toBe('Olá');
  });

  it('cuts at a space and marks the cut', () => {
    expect(truncateSafely('um dois três quatro cinco', 15)).toBe(
      'um dois três…',
    );
  });

  it('never splits a character made of two code units', () => {
    const text = '🎂'.repeat(20);
    const cut = truncateSafely(text, 10);
    expect(graphemes(cut)).toHaveLength(10);
    expect(cut.endsWith('🎂…')).toBe(true);
  });
});

describe('bookingPlainText', () => {
  it('carries the greeting, the facts that exist and the business, within the SMS limit', () => {
    const text = bookingPlainText(notification(), t);
    expect(text).toContain('Hello, Clara.');
    expect(text).toContain('Cento de brigadeiro');
    expect(text).toContain('R$');
    expect(text).not.toContain(en.label.resource);
    expect(text.endsWith('Doceria Demo')).toBe(true);
    const long = bookingPlainText(
      notification({ template: `{cliente} ${'texto '.repeat(200)}` }),
      t,
    );
    expect(graphemes(long).length).toBeLessThanOrEqual(SMS_MAX_LENGTH);
  });

  it('fills the price and validity of a quote', () => {
    const text = bookingPlainText(
      notification({
        kind: 'booking_quote_sent',
        quoteExpiresAt: new Date('2026-11-27T12:00:00Z'),
        template: '{cliente}: {servico} por {preco}, até {validade}.',
      }),
      t,
    );
    expect(text).toMatch(
      /^Clara: Cento de brigadeiro por R\$\s?150\.00, até November 27, 2026\./,
    );
  });
});

describe('reachableChannels', () => {
  it('keeps the order of the tenant and drops the channels the client has no contact for', () => {
    expect(
      reachableChannels(['whatsapp', 'email', 'sms'], {
        email: 'a@b.test',
        phone: null,
      }),
    ).toEqual(['email']);
    expect(
      reachableChannels(['sms', 'email'], {
        email: 'a@b.test',
        phone: '+5582999999999',
      }),
    ).toEqual(['sms', 'email']);
    expect(
      reachableChannels(['sms'], { email: 'a@b.test', phone: null }),
    ).toEqual([]);
  });
});
