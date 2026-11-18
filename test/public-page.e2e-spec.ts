import type { AvailabilityResponse } from '../src/modules/availability/availability.schemas.js';
import type { BookingResponse } from '../src/modules/bookings/bookings.schemas.js';
import type { PublicPageResponse } from '../src/modules/public-page/public-page.schemas.js';
import type { TenantWithRoleResponse } from '../src/modules/tenants/tenants.schemas.js';
import {
  at,
  createTenant,
  createTestApp,
  dateAhead,
  signUp,
  type TenantFixture,
  type TestApp,
} from './support/app.js';

/**
 * The public booking page: a visitor chooses a service and a time without
 * an account, and identifies only to book. A tenant can turn the page off,
 * and then only its staff take bookings.
 */
describe('Public booking page', () => {
  let test: TestApp;
  let salon: TenantFixture;
  const publicPath = '/public/tenants/public-salon';

  beforeAll(async () => {
    test = await createTestApp();
    salon = await createTenant(test, 'public-salon');
  });
  afterAll(() => test.close());

  const setPublicPage = (publicPageEnabled: boolean) =>
    test
      .api(salon.owner.accessToken)
      .patch(salon.path, { publicPageEnabled })
      .expect(200);

  it('is on for a new tenant', () => {
    expect(salon.tenant.publicPageEnabled).toBe(true);
  });

  it('shows the tenant and its active services to anyone', async () => {
    const hidden = await test
      .api(salon.owner.accessToken)
      .post(`${salon.path}/services`, {
        name: 'Hidden',
        durationMinutes: 30,
        priceCents: 100,
        resourceIds: [salon.resource.id],
        active: false,
      })
      .expect(201);

    const page = (await test.api().get(publicPath).expect(200))
      .body as PublicPageResponse;
    expect(page.tenant).toMatchObject({
      name: 'Tenant public-salon',
      slug: 'public-salon',
      currency: 'BRL',
    });
    expect(page.tenant).not.toHaveProperty('id');
    const ids = page.services.map((service) => service.id);
    expect(ids).toContain(salon.service.id);
    expect(ids).not.toContain((hidden.body as { id: string }).id);
  });

  it('offers slots with the client rules, without signing in', async () => {
    const day = dateAhead(3);
    const availability = (
      await test
        .api()
        .get(
          `${publicPath}/availability?serviceId=${salon.service.id}&date=${day}`,
        )
        .expect(200)
    ).body as AvailabilityResponse;
    expect(availability.resources[0]?.slots[0]?.startsAt).toBe(
      at(day, '08:00'),
    );

    // Beyond the horizon, nothing.
    const far = (
      await test
        .api()
        .get(
          `${publicPath}/availability?serviceId=${salon.service.id}&date=${dateAhead(200)}`,
        )
        .expect(200)
    ).body as AvailabilityResponse;
    expect(far.resources.every((resource) => resource.slots.length === 0)).toBe(
      true,
    );
  });

  it('answers 404 for an unknown tenant', async () => {
    const response = await test.api().get('/public/tenants/nobody').expect(404);
    expect(response.body).toMatchObject({ code: 'tenant.notFound' });
  });

  it('lets a visitor book once signed in', async () => {
    const visitor = await signUp(test);
    const booking = (
      await test
        .api(visitor.accessToken)
        .post(`${salon.path}/bookings`, {
          serviceId: salon.service.id,
          resourceId: salon.resource.id,
          startsAt: at(dateAhead(4), '10:00'),
        })
        .expect(201)
    ).body as BookingResponse;
    expect(booking.status).toBe('confirmed');
  });

  describe('turned off', () => {
    beforeAll(async () => {
      const tenant = (await setPublicPage(false))
        .body as TenantWithRoleResponse;
      expect(tenant.publicPageEnabled).toBe(false);
    });
    afterAll(() => setPublicPage(true));

    it('is not found, nor are its slots', async () => {
      await test.api().get(publicPath).expect(404);
      await test
        .api()
        .get(
          `${publicPath}/availability?serviceId=${salon.service.id}&date=${dateAhead(3)}`,
        )
        .expect(404);
    });

    it('takes bookings from the staff only', async () => {
      const visitor = await signUp(test);
      const refused = await test
        .api(visitor.accessToken)
        .post(`${salon.path}/bookings`, {
          serviceId: salon.service.id,
          resourceId: salon.resource.id,
          startsAt: at(dateAhead(5), '10:00'),
        })
        .expect(403);
      expect(refused.body).toMatchObject({ code: 'tenant.bookingClosed' });

      await test
        .api(salon.owner.accessToken)
        .post(`${salon.path}/bookings`, {
          serviceId: salon.service.id,
          resourceId: salon.resource.id,
          startsAt: at(dateAhead(5), '10:00'),
        })
        .expect(201);
    });
  });
});
