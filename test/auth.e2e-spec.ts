import type {
  SessionResponse,
  TokensResponse,
} from '../src/modules/auth/auth.schemas.js';
import type { MeResponse } from '../src/modules/users/users.schemas.js';
import { WelcomeMail } from '../src/modules/auth/welcome.mail.js';
import { createTestApp, signUp, type TestApp } from './support/app.js';

describe('Authentication (RF07, RNF03)', () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp();
  });
  afterAll(() => test.close());

  it('signs up, and never returns the password hash', async () => {
    const session = await signUp(test, { name: 'Ana' });
    expect(session.user).toEqual({
      id: expect.any(String),
      email: expect.stringContaining('@example.test'),
      phone: null,
      name: 'Ana',
      birthDate: null,
      profileComplete: false,
      locale: null,
      timezone: null,
    });
    expect(session.accessToken.split('.')).toHaveLength(3);
    expect(session.expiresIn).toBeGreaterThan(0);

    const [row] = await test.dataSource.query<{ password_hash: string }[]>(
      'SELECT password_hash FROM "user" WHERE id = $1',
      [session.user.id],
    );
    expect(row!.password_hash).toMatch(/^\$scrypt\$/);
    expect(row!.password_hash).not.toContain(session.password);
  });

  describe('registration e-mail', () => {
    /** The mail is sent in the background: waits for it to reach the transport. */
    const welcomeTo = async (address: string) => {
      await vi.waitFor(() =>
        test.mail.assertSent({ to: address, mail: WelcomeMail }),
      );
      return test.mail.assertSent({ to: address, mail: WelcomeMail });
    };

    it('confirms the new account, in the language chosen at sign-up', async () => {
      const { user } = await signUp(test, { name: 'Ana', locale: 'pt-BR' });
      const mail = await welcomeTo(user.email!);
      expect(mail.subject).toBe('Bem-vindo ao agenddd');
      expect(mail.html).toContain('Sua conta está pronta');
      expect(mail.html).toContain('Olá, Ana.');
      expect(mail.html).toContain(user.email!);
      expect(mail.text).toContain('Sua conta está pronta');
      expect(mail.link('/sign-in').pathname).toBe('/sign-in');
      expect(mail.attachment('agenddd-logo.png')).toMatchObject({
        cid: 'logo',
        disposition: 'inline',
      });
    });

    it('writes it in English when that is the language', async () => {
      const { user } = await signUp(test, { name: 'Ana', locale: 'en' });
      const mail = await welcomeTo(user.email!);
      expect(mail.subject).toBe('Welcome to agenddd');
      expect(mail.html).toContain('Your account is ready');
    });

    it('creates the account even when the mail cannot be sent', async () => {
      test.mail.failNext(new Error('provider down'));
      const session = await signUp(test, { name: 'Bia' });
      expect(session.user.id).toEqual(expect.any(String));
      test.mail.clear();
    });
  });

  it('refuses a second account with the same e-mail, whatever its case', async () => {
    const session = await signUp(test);
    const response = await test
      .api()
      .post('/auth/sign-up', {
        name: 'Copy',
        email: session.user.email!.toUpperCase(),
        password: session.password,
      })
      .expect(409);
    expect(response.body).toMatchObject({ code: 'auth.emailTaken' });
  });

  it('signs in with the right password only', async () => {
    const { user, password } = await signUp(test);
    const ok = await test
      .api()
      .post('/auth/sign-in', { email: user.email, password })
      .expect(200);
    expect((ok.body as SessionResponse).user.id).toBe(user.id);

    const wrong = await test
      .api(undefined, 'pt-BR')
      .post('/auth/sign-in', { email: user.email, password: 'wrong password' })
      .expect(401);
    expect(wrong.body).toEqual({
      statusCode: 401,
      code: 'auth.invalidCredentials',
      message: 'E-mail ou senha inválidos.',
    });

    const unknown = await test
      .api()
      .post('/auth/sign-in', { email: 'nobody@example.test', password })
      .expect(401);
    expect(unknown.body).toMatchObject({ code: 'auth.invalidCredentials' });
  });

  it('protects every route that is not public', async () => {
    const missing = await test.api().get('/me').expect(401);
    expect(missing.body).toMatchObject({ code: 'missing_credentials' });
    await test.api('not-a-token').get('/me').expect(401);
    await test.api().get('/tenants/anything').expect(401);
    await test.api().get('/health').expect(200);
  });

  it('returns the profile and updates it', async () => {
    const { accessToken, user } = await signUp(test);
    const api = test.api(accessToken);
    const me = (await api.get('/me').expect(200)).body as MeResponse;
    expect(me).toEqual({ user, memberships: [] });

    const updated = await api
      .patch('/me', { locale: 'en', timezone: 'Europe/Lisbon' })
      .expect(200);
    expect(updated.body).toMatchObject({
      locale: 'en',
      timezone: 'Europe/Lisbon',
    });

    const languageOnly = await api
      .patch('/me', { locale: 'pt-BR' })
      .expect(200);
    expect(languageOnly.body).toMatchObject({
      locale: 'pt-BR',
      timezone: 'Europe/Lisbon',
    });

    const invalid = await api
      .patch('/me', { timezone: 'Mars/Olympus' })
      .expect(400);
    expect(invalid.body).toMatchObject({
      code: 'validation.failed',
      errors: [{ path: 'timezone', message: 'Choose a valid time zone.' }],
    });
  });

  it('rotates refresh tokens and revokes the family when one is reused', async () => {
    const session = await signUp(test);
    const first = (
      await test
        .api()
        .post('/auth/refresh', { refreshToken: session.refreshToken })
        .expect(200)
    ).body as TokensResponse;
    expect(first.refreshToken).not.toBe(session.refreshToken);
    await test.api(first.accessToken).get('/me').expect(200);

    // The original token was spent: presenting it again is treated as theft.
    const reused = await test
      .api()
      .post('/auth/refresh', { refreshToken: session.refreshToken })
      .expect(401);
    expect(reused.body).toMatchObject({ code: 'auth.invalidRefreshToken' });
    await test
      .api()
      .post('/auth/refresh', { refreshToken: first.refreshToken })
      .expect(401);
  });

  it('signs out by revoking the refresh token', async () => {
    const session = await signUp(test);
    await test
      .api()
      .post('/auth/sign-out', { refreshToken: session.refreshToken })
      .expect(204);
    await test
      .api()
      .post('/auth/refresh', { refreshToken: session.refreshToken })
      .expect(401);
  });

  it('stores only a hash of each refresh token', async () => {
    const session = await signUp(test);
    const rows = await test.dataSource.query<{ id: string }[]>(
      'SELECT id FROM "refresh_token" WHERE user_id = $1',
      [session.user.id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).not.toBe(session.refreshToken);
  });

  it('refuses cross-origin writes from a browser, except from the web app', async () => {
    const body = { email: 'a@example.test', password: 'x' };
    const server = test.app.getHttpServer();
    const { default: request } = await import('supertest');

    const foreign = await request(server)
      .post('/auth/sign-in')
      .set('Origin', 'https://evil.example')
      .set('Sec-Fetch-Site', 'cross-site')
      .send(body);
    expect(foreign.status).toBe(403);

    const trusted = await request(server)
      .post('/auth/sign-in')
      .set('Origin', 'http://localhost:3000')
      .set('Sec-Fetch-Site', 'same-site')
      .send(body);
    expect(trusted.status).toBe(401);
  });
});
