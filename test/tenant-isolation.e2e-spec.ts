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

  describe('v2 tables, through the API', () => {
    const asAlpha = () => test.api(alpha.owner.accessToken);
    const asBeta = () => test.api(beta.owner.accessToken);

    it("cannot read or change another tenant's settings", async () => {
      const category = (
        await asBeta()
          .post(`${beta.path}/service-categories`, { name: 'Secreta' })
          .expect(201)
      ).body as { id: string };
      const [rule] = (
        await asBeta().get(`${beta.path}/reminder-rules`).expect(200)
      ).body as { id: string }[];
      const [destination] = (
        await asBeta().get(`${beta.path}/notification-destinations`).expect(200)
      ).body as { id: string }[];
      const exception = (
        await asBeta()
          .post(`${beta.path}/business-hours/exceptions`, {
            type: 'block',
            startsAt: at(day, '00:00'),
            endsAt: at(day, '12:00'),
          })
          .expect(201)
      ).body as { id: string };

      // Through the other tenant's URL: not a member, so not allowed.
      for (const path of [
        'notification-destinations',
        'reminder-rules',
        'notification-settings',
        'business-hours/exceptions',
      ]) {
        await asAlpha().get(`${beta.path}/${path}`).expect(403);
      }
      await asAlpha()
        .put(`${beta.path}/business-hours`, { windows: [] })
        .expect(403);
      // Through its own URL, with the other tenant's ids: not found.
      await asAlpha()
        .patch(`${alpha.path}/service-categories/${category.id}`, { name: 'x' })
        .expect(404);
      await asAlpha()
        .patch(`${alpha.path}/reminder-rules/${rule!.id}`, { active: false })
        .expect(404);
      await asAlpha()
        .delete(`${alpha.path}/notification-destinations/${destination!.id}`)
        .expect(404);
      await asAlpha()
        .delete(`${alpha.path}/business-hours/exceptions/${exception.id}`)
        .expect(404);
      const categories = (
        await asAlpha().get(`${alpha.path}/service-categories`).expect(200)
      ).body as { id: string }[];
      expect(categories.map((c) => c.id)).not.toContain(category.id);
      await asBeta()
        .delete(`${beta.path}/business-hours/exceptions/${exception.id}`)
        .expect(204);
    });

    it("cannot quote, accept or decline another tenant's booking", async () => {
      for (const route of ['quote', 'decline']) {
        await asAlpha()
          .post(`${alpha.path}/bookings/${betaBooking.id}/${route}`, {
            priceCents: 1,
          })
          .expect(404);
      }
      for (const route of ['quote/accept', 'quote/decline']) {
        await asAlpha()
          .post(`${beta.path}/bookings/${betaBooking.id}/${route}`)
          .expect(404);
      }
    });

    it("never lists another tenant's service in its order dates", async () => {
      await asAlpha()
        .get(
          `${alpha.path}/order-dates?serviceId=${beta.service.id}&from=${day}&to=${day}`,
        )
        .expect(404);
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

    it('refuses a category or a reminder rule of another tenant', async () => {
      const [category] = await test.dataSource.query<{ id: string }[]>(
        `INSERT INTO "service_category" ("tenant_id", "name") VALUES ($1, 'Outra') RETURNING "id"`,
        [beta.tenant.id],
      );
      await expectForeignKeyViolation(
        `UPDATE "service" SET "category_id" = $2 WHERE "id" = $1`,
        [alpha.service.id, category!.id],
      );
      // A notification of beta's booking cannot point at alpha's rule.
      const [rule] = await test.dataSource.query<{ id: string }[]>(
        `SELECT "id" FROM "reminder_rule" WHERE "tenant_id" = $1 LIMIT 1`,
        [alpha.tenant.id],
      );
      await expectForeignKeyViolation(
        `INSERT INTO "notification" (tenant_id, booking_id, recipient_id, audience, channel, kind, dedupe_key, reminder_rule_id)
         VALUES ($1, $2, $3, 'client', 'email', 'booking_reminder', 'cross-rule', $4)`,
        [beta.tenant.id, betaBooking.id, betaBooking.client.id, rule!.id],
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
