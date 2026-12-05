import type { SessionResponse } from '../src/modules/auth/auth.schemas.js';
import type { PhoneVerifier } from '../src/modules/auth/phone-verifier.js';
import type { MemberResponse } from '../src/modules/tenants/tenants.schemas.js';
import {
  at,
  createTenant,
  createTestApp,
  dateAhead,
  signUp,
  type TestApp,
} from './support/app.js';

const CODE = '271828';

const verifier: PhoneVerifier = {
  start: () => Promise.resolve(),
  check: (_phone, code) => Promise.resolve(code === CODE),
};

describe('Customers registered by the staff', () => {
  let test: TestApp;
  let sequence = 0;
  const freshPhone = () =>
    `+558297777${String((sequence += 1)).padStart(4, '0')}`;
  const signInByPhone = async (phone: string) =>
    (
      await test
        .api()
        .post('/auth/phone/verify', { phone, code: CODE })
        .expect(200)
    ).body as SessionResponse;

  beforeAll(async () => {
    test = await createTestApp({ phoneVerifier: verifier });
  });
  afterAll(() => test.close());

  it('registers once per number, and refuses clients', async () => {
    const shop = await createTenant(test, 'walk-in-shop');
    const owner = test.api(shop.owner.accessToken);
    const register = (name: string, phone: string) =>
      owner.post(`${shop.path}/clients`, { name, phone });

    const first = (
      await register('Wanda Walk-in', '(82) 97777-0001').expect(201)
    ).body as MemberResponse;
    expect(first).toMatchObject({
      name: 'Wanda Walk-in',
      phone: '+5582977770001',
      email: null,
      role: 'client',
    });
    const again = (await register('Another Name', '+5582977770001').expect(201))
      .body as MemberResponse;
    expect(again).toEqual(first);
    await register('No Number', '123').expect(400);

    const stranger = await signUp(test);
    await test
      .api(stranger.accessToken)
      .post(`${shop.path}/clients`, {
        name: 'Nobody',
        phone: '+5582977770002',
      })
      .expect(403);
  });

  it('gives the account to whoever proves the number, bookings included', async () => {
    const shop = await createTenant(test, 'claimed-shop');
    const owner = test.api(shop.owner.accessToken);
    const register = async (phone: string) =>
      (
        await owner
          .post(`${shop.path}/clients`, { name: 'Carla Claim', phone })
          .expect(201)
      ).body as MemberResponse;
    const bookFor = (clientId: string, time: string) =>
      owner
        .post(`${shop.path}/bookings`, {
          serviceId: shop.service.id,
          resourceId: shop.resource.id,
          startsAt: at(dateAhead(5), time),
          clientId,
        })
        .expect(201);

    // Signing in by phone lands in the registered account.
    const bySms = await register(freshPhone());
    await bookFor(bySms.userId, '09:00');
    expect((await signInByPhone(bySms.phone!)).user.id).toBe(bySms.userId);

    // Adding the number to an account that exists moves the booking there.
    const linked = await register(freshPhone());
    await bookFor(linked.userId, '11:00');
    const account = await signUp(test);
    await test
      .api(account.accessToken)
      .post('/me/phone/verify', { phone: linked.phone, code: CODE })
      .expect(200);
    const mine = (
      await test
        .api(account.accessToken)
        .get(`${shop.path}/bookings`)
        .expect(200)
    ).body as unknown[];
    expect(mine).toHaveLength(1);
  });
});
