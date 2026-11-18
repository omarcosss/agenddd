import type { MeResponse } from '../src/modules/users/users.schemas.js';
import {
  at,
  createTenant,
  createTestApp,
  dateAhead,
  signUp,
  type TestApp,
} from './support/app.js';

/**
 * A person takes a business off their list, and an owner deletes theirs.
 * Leaving keeps the client membership that bookings point to, hidden, and
 * booking again brings it back. Deleting takes every booking with it.
 */
describe('Leaving and deleting a tenant', () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await createTestApp();
  });
  afterAll(() => test.close());

  const slugsOf = async (accessToken: string) =>
    (
      (await test.api(accessToken).get('/me').expect(200)).body as MeResponse
    ).memberships.map((membership) => membership.tenant.slug);

  it('hides a business a client booked with, until they book again', async () => {
    const shop = await createTenant(test, 'leave-shop');
    const client = await signUp(test);
    const book = (time: string) =>
      test
        .api(client.accessToken)
        .post(`${shop.path}/bookings`, {
          serviceId: shop.service.id,
          resourceId: shop.resource.id,
          startsAt: at(dateAhead(5), time),
        })
        .expect(201);
    await book('09:00');
    expect(await slugsOf(client.accessToken)).toContain('leave-shop');

    await test
      .api(client.accessToken)
      .delete(`${shop.path}/membership`)
      .expect(204);
    expect(await slugsOf(client.accessToken)).not.toContain('leave-shop');
    // Leaving twice finds nothing to leave.
    await test
      .api(client.accessToken)
      .delete(`${shop.path}/membership`)
      .expect(404);

    await book('11:00');
    expect(await slugsOf(client.accessToken)).toContain('leave-shop');
  });

  it('removes a membership with no bookings, and the access it gave', async () => {
    const shop = await createTenant(test, 'leave-staff');
    const staff = await signUp(test);
    await test
      .api(shop.owner.accessToken)
      .post(`${shop.path}/members`, {
        email: staff.user.email,
        role: 'staff',
      })
      .expect(201);

    await test
      .api(staff.accessToken)
      .delete(`${shop.path}/membership`)
      .expect(204);
    expect(await slugsOf(staff.accessToken)).not.toContain('leave-staff');
    await test.api(staff.accessToken).get(`${shop.path}/members`).expect(403);
  });

  it('keeps the last owner from leaving', async () => {
    const shop = await createTenant(test, 'leave-owner');
    const response = await test
      .api(shop.owner.accessToken)
      .delete(`${shop.path}/membership`)
      .expect(409);
    expect(response.body).toMatchObject({ code: 'member.lastOwner' });
  });

  it('lets only an owner delete the tenant, bookings and all', async () => {
    const shop = await createTenant(test, 'delete-shop');
    const client = await signUp(test);
    await test
      .api(client.accessToken)
      .post(`${shop.path}/bookings`, {
        serviceId: shop.service.id,
        resourceId: shop.resource.id,
        startsAt: at(dateAhead(5), '10:00'),
      })
      .expect(201);

    await test.api(client.accessToken).delete(shop.path).expect(403);
    await test.api(shop.owner.accessToken).delete(shop.path).expect(204);

    await test.api(shop.owner.accessToken).get(shop.path).expect(404);
    expect(await slugsOf(shop.owner.accessToken)).not.toContain('delete-shop');
    expect(await slugsOf(client.accessToken)).not.toContain('delete-shop');
  });
});
