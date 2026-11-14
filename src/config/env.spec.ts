import { validateEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('applies defaults to optional variables', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(3001);
    expect(env.DEFAULT_LOCALE).toBe('pt-BR');
    expect(env.SWAGGER_ENABLED).toBe(true);
  });

  it('names the variable that is missing', () => {
    expect(() => validateEnv({ JWT_SECRET: base.JWT_SECRET })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects a short JWT secret', () => {
    expect(() => validateEnv({ ...base, JWT_SECRET: 'short' })).toThrow(
      /JWT_SECRET/,
    );
  });

  it('requires the credentials of the selected mail transport', () => {
    expect(() => validateEnv({ ...base, MAIL_TRANSPORT: 'resend' })).toThrow(
      /RESEND_API_KEY/,
    );
    expect(
      validateEnv({ ...base, MAIL_TRANSPORT: 'resend', RESEND_API_KEY: 'k' })
        .MAIL_TRANSPORT,
    ).toBe('resend');
  });
});
