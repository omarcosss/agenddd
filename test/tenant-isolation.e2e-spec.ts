import type { BookingResponse } from '../src/modules/bookings/bookings.schemas.js';
import type { ResourceResponse } from '../src/modules/resources/resources.schemas.js';
import type { ServiceResponse } from '../src/modules/services/services.schemas.js';
import type { MeResponse } from '../src/modules/users/users.schemas.js';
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
 * RNF02: no request returns or changes another tenant's data. Two tenants
 * with the same shape; every check is made from one against the other.
 */
describe('Tenant isolation (RNF02)', () => {
  let test: TestApp;
  let alpha: TenantFixture;
  let beta: TenantFixture;
  let betaBooking: BookingResponse;
  const day = dateAhead(10);

  beforeAll(async () => {
    test = await createTestApp();
    alpha = await createTenant(test, 'alpha');
    beta = await createTenant(test, 'beta');
    betaBooking = (
      await test
        .api(beta.owner.accessToken)
        .post(`${beta.path}/bookings`, {
          serviceId: beta.service.id,
          resourceId: beta.resource.id,
          startsAt: at(day, '09:00'),
        })
        .expect(201)
    ).body as BookingResponse;
  });
  afterAll(() => test.close());

  const asAlphaOwner = () => test.api(alpha.owner.accessToken);

  describe('request layer', () => {
    it('gives a role only in the tenant the membership belongs to', async () => {
      const own = await asAlphaOwner().get(alpha.path).expect(200);
      const other = await asAlphaOwner().get(beta.path).expect(200);
      expect(own.body).toMatchObject({ slug: 'alpha', role: 'owner' });
      expect(other.body).toMatchObject({ slug: 'beta', role: null });

      const me = (await asAlphaOwner().get('/me').expect(200))
        .body as MeResponse;
      expect(
        me.memberships.map((membership) => membership.tenant.slug),
      ).toEqual(['alpha']);
    });

    it('answers 404 for a tenant that does not exist', async () => {
      const response = await asAlphaOwner()
        .get('/tenants/gamma/resources')
        .expect(404);
      expect(response.body).toMatchObject({ code: 'tenant.notFound' });
    });

    it.each([
      [
        'list members',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.get(`${t.path}/members`),
      ],
      [
        'change settings',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.patch(t.path, { name: 'Taken over' }),
      ],
      [
        'add a member',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.post(`${t.path}/members`, {
            email: 'x@example.test',
            role: 'owner',
          }),
      ],
      [
        'create a resource',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.post(`${t.path}/resources`, { type: 'room', name: 'Intruder' }),
      ],
      [
        'change a resource',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.patch(`${t.path}/resources/${t.resource.id}`, {
            name: 'Renamed',
          }),
      ],
      [
        'delete a resource',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.delete(`${t.path}/resources/${t.resource.id}`),
      ],
      [
        'create a service',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.post(`${t.path}/services`, {
            name: 'Intruder',
            durationMinutes: 30,
            priceCents: 1,
          }),
      ],
      [
        'change a service',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.patch(`${t.path}/services/${t.service.id}`, { priceCents: 1 }),
      ],
      [
        'replace working hours',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.put(`${t.path}/resources/${t.resource.id}/working-hours`, {
            windows: [],
          }),
      ],
      [
        'list exceptions',
        (api: ReturnType<TestApp['api']>, t: TenantFixture) =>
          api.get(`${t.path}/resources/${t.resource.id}/exceptions`),
      ],
    ])(
      'forbids the owner of one tenant to %s in another',
      async (_name, call) => {
        const response = await call(asAlphaOwner(), beta).expect(403);
        expect(response.body).toMatchObject({ code: 'http.forbidden' });
      },
    );

    it('left the other tenant untouched after those attempts', async () => {
      const api = test.api(beta.owner.accessToken);
      expect((await api.get(beta.path).expect(200)).body).toMatchObject({
        name: 'Tenant beta',
      });
      expect(
        (await api.get(`${beta.path}/members`).expect(200)).body,
      ).toHaveLength(1);
      expect(
        (await api.get(`${beta.path}/resources`).expect(200)).body,
      ).toEqual([beta.resource]);
    });
  });

  describe('data layer, through the API', () => {
    it('lists only rows of the tenant in the URL', async () => {
      const resources = (
        await asAlphaOwner().get(`${alpha.path}/resources`).expect(200)
      ).body as ResourceResponse[];
      const services = (
        await asAlphaOwner().get(`${alpha.path}/services`).expect(200)
      ).body as ServiceResponse[];
      const bookings = (
        await asAlphaOwner().get(`${alpha.path}/bookings`).expect(200)
      ).body as BookingResponse[];

      expect(resources.map((resource) => resource.id)).toEqual([
        alpha.resource.id,
      ]);
      expect(services.map((service) => service.id)).toEqual([alpha.service.id]);
      expect(bookings).toEqual([]);
    });

    it("cannot reach another tenant's rows by id through its own URL", async () => {
      const api = asAlphaOwner();
      await api.get(`${alpha.path}/resources/${beta.resource.id}`).expect(404);
      await api
        .patch(`${alpha.path}/resources/${beta.resource.id}`, { name: 'x' })
        .expect(404);
      await api
        .delete(`${alpha.path}/resources/${beta.resource.id}`)
        .expect(404);
      await api.get(`${alpha.path}/services/${beta.service.id}`).expect(404);
      await api
        .patch(`${alpha.path}/services/${beta.service.id}`, { priceCents: 1 })
        .expect(404);
      await api.delete(`${alpha.path}/services/${beta.service.id}`).expect(404);
      await api
        .get(`${alpha.path}/resources/${beta.resource.id}/working-hours`)
        .expect(404);
      await api.get(`${alpha.path}/bookings/${betaBooking.id}`).expect(404);
      await api
        .post(`${alpha.path}/bookings/${betaBooking.id}/cancel`)
        .expect(404);
      await api
        .post(`${alpha.path}/bookings/${betaBooking.id}/reschedule`, {
          startsAt: at(day, '11:00'),
        })
        .expect(404);
    });

    it("cannot link or book another tenant's resources and services", async () => {
      const api = asAlphaOwner();
      const linked = await api
        .post(`${alpha.path}/services`, {
          name: 'Borrowed',
          durationMinutes: 30,
          priceCents: 100,
          resourceIds: [beta.resource.id],
        })
        .expect(422);
      expect(linked.body).toMatchObject({ code: 'service.resourceNotFound' });

      const booking = { startsAt: at(day, '10:00') };
      await api
        .post(`${alpha.path}/bookings`, {
          ...booking,
          serviceId: beta.service.id,
          resourceId: alpha.resource.id,
        })
        .expect(404);
      await api
        .post(`${alpha.path}/bookings`, {
          ...booking,
          serviceId: alpha.service.id,
          resourceId: beta.resource.id,
        })
        .expect(404);
      await api
        .get(
          `${alpha.path}/availability?serviceId=${beta.service.id}&date=${day}`,
        )
        .expect(404);
      await api
        .post(`${alpha.path}/bookings`, {
          ...booking,
          serviceId: alpha.service.id,
          resourceId: alpha.resource.id,
          clientId: beta.owner.user.id,
        })
        .expect(422);
    });

    it("hides other clients' bookings inside the same tenant", async () => {
      const client = await signUp(test, { name: 'Client' });
      const stranger = await signUp(test, { name: 'Stranger' });
      const mine = (
        await test
          .api(client.accessToken)
          .post(`${beta.path}/bookings`, {
            serviceId: beta.service.id,
            resourceId: beta.resource.id,
            startsAt: at(day, '14:00'),
          })
          .expect(201)
      ).body as BookingResponse;

      const visible = (
        await test
          .api(client.accessToken)
          .get(`${beta.path}/bookings`)
          .expect(200)
      ).body as BookingResponse[];
      expect(visible.map((booking) => booking.id)).toEqual([mine.id]);

      const asStranger = test.api(stranger.accessToken);
      expect(
        (await asStranger.get(`${beta.path}/bookings`).expect(200)).body,
      ).toEqual([]);
      await asStranger.get(`${beta.path}/bookings/${mine.id}`).expect(404);
      await asStranger
        .post(`${beta.path}/bookings/${mine.id}/cancel`)
        .expect(404);

      const all = (
        await test
          .api(beta.owner.accessToken)
          .get(`${beta.path}/bookings`)
          .expect(200)
      ).body as BookingResponse[];
      expect(all.map((booking) => booking.id).sort()).toEqual(
        [betaBooking.id, mine.id].sort(),
      );
    });
  });

  describe('data layer, in the database itself', () => {
    const FOREIGN_KEY_VIOLATION = '23503';
    const expectForeignKeyViolation = async (
      sql: string,
      parameters: unknown[],
    ) => {
      await expect(
        test.dataSource.query(sql, parameters),
      ).rejects.toMatchObject({
        driverError: { code: FOREIGN_KEY_VIOLATION },
      });
    };

    it('refuses a booking that points at another tenant, whatever the application does', async () => {
      const insert = `INSERT INTO "booking" (tenant_id, resource_id, service_id, client_id, starts_at, ends_at, price_cents, currency)
                      VALUES ($1, $2, $3, $4, $5, $6, 15000, 'BRL')`;
      const period = [at(day, '16:00'), at(day, '17:00')];
      const a = alpha.tenant.id;

      await expectForeignKeyViolation(insert, [
        a,
        beta.resource.id,
        alpha.service.id,
        alpha.owner.user.id,
        ...period,
      ]);
      await expectForeignKeyViolation(insert, [
        a,
        alpha.resource.id,
        beta.service.id,
        alpha.owner.user.id,
        ...period,
      ]);
      // The client must be a member of the same tenant.
      await expectForeignKeyViolation(insert, [
        a,
        alpha.resource.id,
        alpha.service.id,
        beta.owner.user.id,
        ...period,
      ]);
    });

    it('refuses cross-tenant links between resources, services and hours', async () => {
      await expectForeignKeyViolation(
        `INSERT INTO "resource_service" (tenant_id, resource_id, service_id) VALUES ($1, $2, $3)`,
        [alpha.tenant.id, alpha.resource.id, beta.service.id],
      );
      await expectForeignKeyViolation(
        `INSERT INTO "working_hours" (tenant_id, resource_id, weekday, start_minute, end_minute) VALUES ($1, $2, 1, 0, 60)`,
        [alpha.tenant.id, beta.resource.id],
      );
      await expectForeignKeyViolation(
        `INSERT INTO "notification" (tenant_id, booking_id, recipient_id, audience, channel, kind, dedupe_key) VALUES ($1, $2, $3, 'client', 'email', 'booking_confirmed', 'x')`,
        [alpha.tenant.id, betaBooking.id, alpha.owner.user.id],
      );
    });

    it('has tenant_id on every business table', async () => {
      const rows = await test.dataSource.query<{ table_name: string }[]>(
        `SELECT table_name FROM information_schema.columns
          WHERE table_schema = 'public' AND column_name = 'tenant_id' ORDER BY table_name`,
      );
      expect(rows.map((row) => row.table_name)).toEqual([
        'availability_exception',
        'booking',
        'membership',
        'notification',
        'notification_destination',
        'notification_template',
        'reminder_rule',
        'resource',
        'resource_service',
        'service',
        'service_category',
        'working_hours',
      ]);
    });
  });
});
