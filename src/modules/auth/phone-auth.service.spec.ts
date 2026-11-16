import { Logger } from '@nestjs/common';
import type { TokenService } from '@nestjs/authentication';
import { AppError } from '../../common/errors/app-error.js';
import type { UserResponse } from '../users/users.schemas.js';
import type { UsersService } from '../users/users.service.js';
import { PhoneAuthService } from './phone-auth.service.js';
import { PhoneVerifierError, type PhoneVerifier } from './phone-verifier.js';

const PHONE = '+5582999999999';
const CODE = '654321';

const user = (overrides: Partial<UserResponse> = {}): UserResponse => ({
  id: 'user-1',
  email: null,
  phone: PHONE,
  name: '',
  birthDate: null,
  profileComplete: false,
  locale: 'pt-BR',
  timezone: null,
  ...overrides,
});

function setup(verifierOverrides: Partial<PhoneVerifier> | null = {}) {
  const verifier = verifierOverrides && {
    start: vi.fn<PhoneVerifier['start']>(() => Promise.resolve()),
    check: vi.fn<PhoneVerifier['check']>((_phone, code) =>
      Promise.resolve(code === CODE),
    ),
    ...verifierOverrides,
  };
  const users = {
    findOrCreateByPhone: vi.fn(() => Promise.resolve(user())),
    attachPhone: vi.fn<UsersService['attachPhone']>(() =>
      Promise.resolve(user({ id: 'user-2', email: 'a@b.test' })),
    ),
  };
  const tokens = {
    issue: vi.fn(() =>
      Promise.resolve({ accessToken: 'a', refreshToken: 'r', expiresIn: 900 }),
    ),
  };
  const service = new PhoneAuthService(
    verifier,
    users as unknown as UsersService,
    tokens as unknown as TokenService,
  );
  return { service, verifier, users, tokens };
}

const errorOf = async (work: Promise<unknown>) => {
  const error = await work.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(AppError);
  return error as AppError;
};

describe('PhoneAuthService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sends the code through the verifier and answers generically', async () => {
    const { service, verifier, users } = setup();
    expect(await service.start(PHONE, 'pt-BR')).toEqual({
      status: 'sent',
      resendAfterSeconds: 60,
    });
    expect(verifier!.start).toHaveBeenCalledWith(PHONE, 'pt-BR');
    // Whether the number has an account is not even looked up.
    expect(users.findOrCreateByPhone).not.toHaveBeenCalled();
  });

  it('signs in the account of an approved number', async () => {
    const { service, users, tokens } = setup();
    const session = await service.signIn(PHONE, CODE, 'en');
    expect(users.findOrCreateByPhone).toHaveBeenCalledWith(PHONE, 'en');
    expect(tokens.issue).toHaveBeenCalledWith('user-1', {
      method: 'otp',
      claims: { amr: ['otp', 'sms'] },
    });
    expect(session).toMatchObject({
      accessToken: 'a',
      user: { phone: PHONE, profileComplete: false },
    });
  });

  it('refuses a code the verifier does not approve, without touching any account', async () => {
    const { service, users, tokens } = setup();
    const error = await errorOf(service.signIn(PHONE, '000000'));
    expect(error.code).toBe('auth.invalidCode');
    expect(error.status).toBe(401);
    expect(users.findOrCreateByPhone).not.toHaveBeenCalled();
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('adds a verified number to the signed-in account without issuing tokens', async () => {
    const { service, users, tokens } = setup();
    const linked = await service.link('user-2', PHONE, CODE);
    expect(users.attachPhone).toHaveBeenCalledWith('user-2', PHONE);
    expect(linked.email).toBe('a@b.test');
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('says a number is taken only after its code was approved', async () => {
    const { service, users } = setup();
    users.attachPhone.mockResolvedValue('in_use');
    expect((await errorOf(service.link('user-2', PHONE, '000000'))).code).toBe(
      'auth.invalidCode',
    );
    expect(users.attachPhone).not.toHaveBeenCalled();
    const error = await errorOf(service.link('user-2', PHONE, CODE));
    expect(error.code).toBe('auth.phoneInUse');
    expect(error.status).toBe(409);
  });

  it.each([
    ['rate_limited', 'auth.tooManyAttempts', 429],
    ['invalid_number', 'auth.phoneInvalid', 422],
    ['unavailable', 'auth.phoneUnavailable', 503],
  ] as const)(
    'maps a %s provider failure to %s',
    async (reason, code, status) => {
      const { service } = setup({
        start: () => Promise.reject(new PhoneVerifierError(reason)),
        check: () => Promise.reject(new PhoneVerifierError(reason)),
      });
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      for (const work of [
        service.start(PHONE, 'en'),
        service.signIn(PHONE, CODE),
      ]) {
        const error = await errorOf(work);
        expect(error.code).toBe(code);
        expect(error.status).toBe(status);
      }
    },
  );

  it('is unavailable when no provider is configured', async () => {
    const { service } = setup(null);
    expect((await errorOf(service.start(PHONE, 'en'))).code).toBe(
      'auth.phoneUnavailable',
    );
    expect((await errorOf(service.signIn(PHONE, CODE))).code).toBe(
      'auth.phoneUnavailable',
    );
  });

  it('never logs a code or a whole phone number', async () => {
    const lines: string[] = [];
    for (const level of ['log', 'warn', 'error', 'debug', 'verbose'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation(
        (...parts: unknown[]) => void lines.push(parts.map(String).join(' ')),
      );
    }
    const { service } = setup({
      start: () => Promise.reject(new Error(`cannot reach ${PHONE}`)),
      check: () => Promise.reject(new Error(`code ${CODE} for ${PHONE}`)),
    });
    await service.start(PHONE, 'en').catch(() => undefined);
    await service.signIn(PHONE, CODE).catch(() => undefined);
    await service.link('user-2', PHONE, CODE).catch(() => undefined);

    expect(lines).toHaveLength(3);
    const logged = lines.join('\n');
    expect(logged).toContain('+55*********99');
    expect(logged).not.toContain(PHONE);
    expect(logged).not.toContain(PHONE.slice(3));
    expect(logged).not.toContain(CODE);
  });
});
