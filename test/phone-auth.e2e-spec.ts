import type {
  SessionResponse,
  TokensResponse,
} from '../src/modules/auth/auth.schemas.js';
import {
  PhoneVerifierError,
  type PhoneVerifier,
} from '../src/modules/auth/phone-verifier.js';
import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import type {
  MeResponse,
  UserResponse,
} from '../src/modules/users/users.schemas.js';
import {
  at,
  createTenant,
  createTestApp,
  dateAhead,
  signUp,
  type TestApp,
} from './support/app.js';

const CODE = '271828';

/** Stands in for Twilio Verify: "sends" a fixed code and approves only that one. */
class FakeVerifier implements PhoneVerifier {
  readonly sent: { phone: string; locale: string }[] = [];
  readonly checks: { phone: string; code: string }[] = [];
  failure: PhoneVerifierError | null = null;

  start(phone: string, locale: string): Promise<void> {
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    this.sent.push({ phone, locale });
    return Promise.resolve();
  }

  check(phone: string, code: string): Promise<boolean> {
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    this.checks.push({ phone, code });
    return Promise.resolve(code === CODE);
  }
}

describe('Sign-in by phone, with the Twilio client mocked', () => {
  let test: TestApp;
  const verifier = new FakeVerifier();
  let sequence = 0;
  /** A Brazilian mobile number nobody has used in this suite yet. */
  const freshPhone = () =>
    `+558298888${String((sequence += 1)).padStart(4, '0')}`;

  const start = (phone: string, locale = 'pt-BR') =>
    test.api(undefined, locale).post('/auth/phone/start', { phone });
  const verify = (phone: string, code = CODE, locale = 'pt-BR') =>
    test.api(undefined, locale).post('/auth/phone/verify', { phone, code });
  const signInByPhone = async (phone: string) =>
    (await verify(phone).expect(200)).body as SessionResponse;

  beforeAll(async () => {
    test = await createTestApp({ phoneVerifier: verifier });
  });
  afterAll(() => test.close());
  beforeEach(() => {
    verifier.failure = null;
  });

  describe('first sign-in', () => {
    const typed = '(82) 99999-0001';
    const phone = '+5582999990001';
    let session: SessionResponse;

    it('normalizes the number to E.164 and has the provider send the code', async () => {
      const response = await start(typed).expect(200);
      expect(response.body).toEqual({ status: 'sent', resendAfterSeconds: 60 });
      expect(verifier.sent).toEqual([{ phone, locale: 'pt-BR' }]);
      // Nothing was created yet, and no code exists on our side.
      const users: unknown[] = await test.dataSource.query(
        'SELECT 1 FROM "user" WHERE "phone" = $1',
        [phone],
      );
      expect(users).toHaveLength(0);
    });

    it('refuses a number that is not one', async () => {
      const response = await start('99999-0001').expect(400);
      expect(response.body).toMatchObject({
        code: 'validation.failed',
        errors: [{ path: 'phone' }],
      });
    });

    it('refuses a wrong code with one generic answer', async () => {
      const response = await verify(typed, '000000').expect(401);
      expect(response.body).toMatchObject({
        code: 'auth.invalidCode',
        message: 'Este código está incorreto ou expirou. Peça um novo.',
      });
    });

    it('signs the person in with the right code, with an incomplete profile', async () => {
      session = (await verify(typed).expect(200)).body as SessionResponse;
      expect(verifier.checks.at(-1)).toEqual({ phone, code: CODE });
      expect(session.accessToken).toEqual(expect.any(String));
      expect(session.refreshToken).toEqual(expect.any(String));
      expect(session.user).toMatchObject({
        phone,
        email: null,
        name: '',
        birthDate: null,
        profileComplete: false,
        locale: 'pt-BR',
      });
      const me = (await test.api(session.accessToken).get('/me').expect(200))
        .body as MeResponse;
      expect(me.user.id).toBe(session.user.id);
    });

    it('validates the name and the date of birth', async () => {
      const api = test.api(session.accessToken);
      const future = `${new Date().getUTCFullYear() + 1}-01-01`;
      for (const body of [
        { name: '   ', birthDate: '1990-05-17' },
        { name: 'x'.repeat(81), birthDate: '1990-05-17' },
        { name: 'Clara Lima', birthDate: future },
        { name: 'Clara Lima', birthDate: '1890-01-01' },
        { name: 'Clara Lima', birthDate: '1999-02-30' },
        { name: 'Clara Lima', birthDate: '17/05/1990' },
      ]) {
        const response = await api.patch('/me', body).expect(400);
        expect(response.body).toMatchObject({ code: 'validation.failed' });
      }
    });

    it('saves name and date of birth once, completing the profile', async () => {
      const response = await test
        .api(session.accessToken)
        .patch('/me', { name: '  Clara Lima ', birthDate: '1990-05-17' })
        .expect(200);
      expect(response.body as UserResponse).toMatchObject({
        name: 'Clara Lima',
        birthDate: '1990-05-17',
        profileComplete: true,
        phone,
      });
    });

    it('next sign-ins need only the phone and the code', async () => {
      const again = await signInByPhone('+55 82 99999-0001');
      expect(again.user).toMatchObject({
        id: session.user.id,
        name: 'Clara Lima',
        birthDate: '1990-05-17',
        profileComplete: true,
      });
      const users: unknown[] = await test.dataSource.query(
        'SELECT 1 FROM "user" WHERE "phone" = $1',
        [phone],
      );
      expect(users).toHaveLength(1);
    });
  });

  describe('what a caller can learn', () => {
    it('answers the same for a number with an account and for one without', async () => {
      const known = freshPhone();
      await signInByPhone(known);
      const [forKnown, forUnknown] = [
        await start(known).expect(200),
        await start(freshPhone()).expect(200),
      ];
      expect(forKnown.body).toEqual(forUnknown.body);
      expect(forKnown.status).toBe(forUnknown.status);
    });

    it('turns provider failures into generic errors, with nothing of the provider in them', async () => {
      const phone = freshPhone();
      verifier.failure = new PhoneVerifierError('unavailable');
      const down = await start(phone).expect(503);
      expect(down.body).toMatchObject({ code: 'auth.phoneUnavailable' });
      expect(JSON.stringify(down.body)).not.toMatch(
        /twilio|verification failed/i,
      );

      verifier.failure = new PhoneVerifierError('rate_limited');
      const limited = await verify(freshPhone()).expect(429);
      expect(limited.body).toMatchObject({ code: 'auth.tooManyAttempts' });

      verifier.failure = new PhoneVerifierError('invalid_number');
      const landline = await verify(freshPhone()).expect(422);
      expect(landline.body).toMatchObject({ code: 'auth.phoneInvalid' });
    });
  });

  describe('accounts that signed up by e-mail', () => {
    it('add a phone without losing their session, then sign in with it', async () => {
      const account = await signUp(test, { name: 'Elisa E-mail' });
      const api = test.api(account.accessToken);
      const phone = freshPhone();

      await api.post('/me/phone/start', { phone }).expect(200);
      expect(verifier.sent.at(-1)?.phone).toBe(phone);
      await api.post('/me/phone/verify', { phone, code: '000000' }).expect(401);
      const linked = (
        await api.post('/me/phone/verify', { phone, code: CODE }).expect(200)
      ).body as UserResponse;
      expect(linked).toMatchObject({
        id: account.user.id,
        email: account.user.email,
        phone,
        name: 'Elisa E-mail',
      });

      // The access token still works, and so does the refresh token issued before.
      await api.get('/me').expect(200);
      const refreshed = (
        await test
          .api()
          .post('/auth/refresh', { refreshToken: account.refreshToken })
          .expect(200)
      ).body as TokensResponse;
      expect(refreshed.accessToken).toEqual(expect.any(String));

      // E-mail and password keep working; the phone now opens the same account.
      await test
        .api()
        .post('/auth/sign-in', {
          email: account.user.email,
          password: account.password,
        })
        .expect(200);
      expect((await signInByPhone(phone)).user.id).toBe(account.user.id);
    });

    it('absorb an unused account that the number had created', async () => {
      const phone = freshPhone();
      const bare = await signInByPhone(phone);
      const account = await signUp(test);

      const linked = (
        await test
          .api(account.accessToken)
          .post('/me/phone/verify', { phone, code: CODE })
          .expect(200)
      ).body as UserResponse;
      expect(linked.id).toBe(account.user.id);
      await test.api(bare.accessToken).get('/me').expect(401);
      expect((await signInByPhone(phone)).user.id).toBe(account.user.id);
    });

    it('cannot take a number that belongs to an account in use', async () => {
      const phone = freshPhone();
      const first = await signUp(test);
      await test
        .api(first.accessToken)
        .post('/me/phone/verify', { phone, code: CODE })
        .expect(200);
      const second = await signUp(test);
      const response = await test
        .api(second.accessToken)
        .post('/me/phone/verify', { phone, code: CODE })
        .expect(409);
      expect(response.body).toMatchObject({ code: 'auth.phoneInUse' });
    });

    it('require a session to add a phone', async () => {
      await test
        .api()
        .post('/me/phone/start', { phone: freshPhone() })
        .expect(401);
    });
  });

  describe('a client without an e-mail', () => {
    it('books, and is told by SMS', async () => {
      const salon = await createTenant(test, 'phone-salon');
      const client = await signInByPhone(freshPhone());
      await test
        .api(client.accessToken)
        .patch('/me', { name: 'Tina Telefone', birthDate: '1985-03-09' })
        .expect(200);
      test.mail.clear();

      const booking = (
        await test
          .api(client.accessToken)
          .post(`${salon.path}/bookings`, {
            serviceId: salon.service.id,
            resourceId: salon.resource.id,
            startsAt: at(dateAhead(4), '10:00'),
          })
          .expect(201)
      ).body as { id: string; client: { name: string; email: string | null } };
      expect(booking.client).toMatchObject({
        name: 'Tina Telefone',
        email: null,
      });

      test.sms.clear();
      await test.app.get(NotificationsService).dispatchPending();
      // The establishment by e-mail, the client by SMS: e-mail comes first, but there is none.
      expect(test.mail.mails).toHaveLength(1);
      expect(test.mail.mails[0]!.to[0]!.address).toBe(salon.owner.user.email);
      expect(test.sms.sent).toEqual([
        {
          to: client.user.phone,
          body: expect.stringContaining('Tina Telefone'),
        },
      ]);
      const trail: { status: string; channel: string }[] =
        await test.dataSource.query(
          'SELECT "status", "channel" FROM "notification" WHERE "booking_id" = $1 AND "recipient_id" = $2',
          [booking.id, client.user.id],
        );
      expect(trail).toEqual([{ status: 'sent', channel: 'sms' }]);
    });
  });

  // Last: these exhaust the limits of the routes for this test run.
  describe('rate limits', () => {
    it('allows one code per number per minute', async () => {
      const phone = freshPhone();
      await start(phone).expect(200);
      const sentBefore = verifier.sent.length;
      const response = await start(`0${phone.slice(3)}`).expect(429);
      expect(response.body).toMatchObject({ code: 'http.tooManyRequests' });
      expect(verifier.sent).toHaveLength(sentBefore);
    });

    it('allows five code attempts per number, however it is typed', async () => {
      const phone = freshPhone();
      const national = phone.slice(3);
      for (const typed of [phone, national, `0${national}`, phone, national]) {
        await verify(typed, '000000').expect(401);
      }
      const checksBefore = verifier.checks.length;
      // Even the right code is refused once the attempts are spent.
      await verify(phone).expect(429);
      expect(verifier.checks).toHaveLength(checksBefore);
      // Another number is not affected.
      await verify(freshPhone(), '000000').expect(401);
    });

    it('limits how many codes one IP address can ask for', async () => {
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 11; attempt += 1) {
        statuses.push((await start(freshPhone())).status);
      }
      expect(statuses.at(-1)).toBe(429);
      expect(statuses.filter((status) => status === 200).length).toBeLessThan(
        11,
      );
      const sentBefore = verifier.sent.length;
      await start(freshPhone()).expect(429);
      expect(verifier.sent).toHaveLength(sentBefore);
    });

    it('limits how many codes one IP address can try', async () => {
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 21; attempt += 1) {
        statuses.push((await verify(freshPhone(), '000000')).status);
      }
      expect(statuses.at(-1)).toBe(429);
    });
  });
});
