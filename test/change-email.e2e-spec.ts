import type { SessionResponse } from '../src/modules/auth/auth.schemas.js';
import type { PhoneVerifier } from '../src/modules/auth/phone-verifier.js';
import { createTestApp, signUp, type TestApp } from './support/app.js';

/** Approves any code: signing in by phone is not what is tested here. */
const verifier: PhoneVerifier = {
  start: () => Promise.resolve(),
  check: () => Promise.resolve(true),
};

/** Moving an account to another e-mail, proved by the current password. */
describe('Changing the e-mail', () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp({ phoneVerifier: verifier });
  });
  afterAll(() => test.close());

  it('asks for the current password and then signs in with the new e-mail', async () => {
    const user = await signUp(test);
    const email = `moved-${Date.now()}@example.test`;
    const change = (password: string, to = email) =>
      test.api(user.accessToken).put('/me/email', { email: to, password });

    const wrong = await change('not-the-password').expect(422);
    expect(wrong.body).toMatchObject({ code: 'auth.wrongPassword' });

    const other = await signUp(test);
    const taken = await change(user.password, other.user.email!).expect(409);
    expect(taken.body).toMatchObject({ code: 'auth.emailTaken' });

    const changed = await change(user.password, email.toUpperCase()).expect(
      200,
    );
    expect(changed.body).toMatchObject({ email });

    const session = (
      await test
        .api()
        .post('/auth/sign-in', { email, password: user.password })
        .expect(200)
    ).body as SessionResponse;
    expect(session.user.id).toBe(user.user.id);
    await test
      .api()
      .post('/auth/sign-in', {
        email: user.user.email,
        password: user.password,
      })
      .expect(401);
  });

  it('lets a phone-only account add an e-mail with its first password', async () => {
    const session = (
      await test
        .api()
        .post('/auth/phone/verify', { phone: '+5582977770001', code: '123456' })
        .expect(200)
    ).body as SessionResponse;
    const email = `from-phone-${Date.now()}@example.test`;
    const short = await test
      .api(session.accessToken)
      .put('/me/email', { email, password: 'short' })
      .expect(422);
    expect(short.body).toMatchObject({ code: 'auth.passwordTooShort' });
    await test
      .api(session.accessToken)
      .put('/me/email', { email, password: 'a first password' })
      .expect(200);
    await test
      .api()
      .post('/auth/sign-in', { email, password: 'a first password' })
      .expect(200);
  });
});
