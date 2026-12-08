import { currentReminderMinutes } from '../src/database/migrations/1790000006000-notification-routing.js';
import type { BookingResponse } from '../src/modules/bookings/bookings.schemas.js';
import type { ResourceResponse } from '../src/modules/resources/resources.schemas.js';
import {
  at,
  createTenant,
  createTestApp,
  dateAhead,
  signUp,
  type TenantFixture,
  type TestApp,
} from './support/app.js';
import { lastMigration, revertThrough } from './support/migrations.js';

const FIRST_V2 = 'BusinessHours1790000003000';
/** The newest migration: the v2 ones and every one after them. */
const LATEST = 'ClientQuoteReferenceImages1790000013000';

type Row = Record<string, unknown>;

/**
 * RNF14: the v2 migrations go up, down and up again, on an empty database
 * and on one with data, and the tenants that existed before keep working
 * as they did: same hours, same prices, a reminder rule with the old lead
 * time and an e-mail destination for each member of the team.
 */
describe('Migrations of the v2 remodel (RNF14)', () => {
  let test: TestApp;
  let clinic: TenantFixture;
  let inheriting: ResourceResponse;
  let booking: BookingResponse;
  let staffEmail: string;
  let staffId: string;

  const query = (sql: string, params: unknown[] = []) =>
    test.dataSource.query<Row[]>(sql, params);
  const columnsOf = async (table: string) =>
    (
      await query(
        `SELECT column_name FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1`,
        [table],
      )
    ).map((row) => row.column_name);

  beforeAll(async () => {
    test = await createTestApp();
    clinic = await createTenant(test, 'migrating-clinic');
    const api = test.api(clinic.owner.accessToken);
    // A resource with no hours of its own: after the migration it inherits.
    inheriting = (
      await api
        .post(`${clinic.path}/resources`, { type: 'sala', name: 'Sala 2' })
        .expect(201)
    ).body as ResourceResponse;
    const staff = await signUp(test, { name: 'Sam Staff' });
    staffEmail = staff.user.email!;
    staffId = staff.user.id;
    await api
      .post(`${clinic.path}/members`, { email: staffEmail, role: 'staff' })
      .expect(201);
    const client = await signUp(test, { name: 'Clara Client' });
    booking = (
      await test
        .api(client.accessToken)
        .post(`${clinic.path}/bookings`, {
          serviceId: clinic.service.id,
          resourceId: clinic.resource.id,
          startsAt: at(dateAhead(3), '10:00'),
        })
        .expect(201)
    ).body as BookingResponse;
  });
  afterAll(async () => {
    // Every other suite expects the full schema.
    await test.dataSource.runMigrations();
    await test.close();
  });

  it('goes down to the v1 schema keeping the data', async () => {
    await revertThrough(test.dataSource, FIRST_V2);
    expect(await lastMigration(test.dataSource)).toBe(
      'PhoneSignIn1790000002000',
    );

    expect(await columnsOf('booking')).not.toContain('mode');
    expect(await columnsOf('resource')).not.toContain('uses_business_hours');
    const bookings = await query(
      `SELECT "status", "period" IS NOT NULL AS "has_period" FROM "booking" WHERE "id" = $1`,
      [booking.id],
    );
    expect(bookings).toEqual([{ status: 'confirmed', has_period: true }]);
    // Sent to a destination, which v1 cannot describe: only the client's remains.
    const notifications = await query(
      `SELECT "recipient_id" FROM "notification" WHERE "booking_id" = $1`,
      [booking.id],
    );
    expect(notifications).toEqual([{ recipient_id: booking.client.id }]);
    // As v1 did: one notification per member of the team.
    for (const recipient of [clinic.owner.user.id, staffId]) {
      await query(
        `INSERT INTO "notification" ("tenant_id", "booking_id", "recipient_id", "channel", "kind", "dedupe_key")
         VALUES ($1, $2, $3, 'email', 'booking_confirmed', $4)`,
        [clinic.tenant.id, booking.id, recipient, `v1:${recipient}`],
      );
    }
  });

  it('comes back up preserving the behaviour of the existing tenant', async () => {
    await test.dataSource.runMigrations();
    expect(await lastMigration(test.dataSource)).toBe(LATEST);

    const resources = await query(
      `SELECT "id", "uses_business_hours" FROM "resource" WHERE "tenant_id" = $1 ORDER BY "name"`,
      [clinic.tenant.id],
    );
    expect(resources).toEqual(
      expect.arrayContaining([
        { id: clinic.resource.id, uses_business_hours: false },
        { id: inheriting.id, uses_business_hours: true },
      ]),
    );

    const [service] = await query(
      `SELECT "scheduling_mode", "pricing_type", "production_time_minutes", "category_id"
         FROM "service" WHERE "id" = $1`,
      [clinic.service.id],
    );
    expect(service).toEqual({
      scheduling_mode: 'slot',
      pricing_type: 'fixed',
      production_time_minutes: 0,
      category_id: null,
    });

    const [copied] = await query(
      `SELECT "mode", "price_cents", "currency", "period" IS NOT NULL AS "has_period"
         FROM "booking" WHERE "id" = $1`,
      [booking.id],
    );
    expect(copied).toEqual({
      mode: 'slot',
      price_cents: 15000,
      currency: 'BRL',
      has_period: true,
    });

    const rules = await query(
      `SELECT "offset_minutes", "active" FROM "reminder_rule" WHERE "tenant_id" = $1`,
      [clinic.tenant.id],
    );
    expect(rules).toEqual([
      { offset_minutes: currentReminderMinutes(), active: true },
    ]);

    const destinations = await query(
      `SELECT "channel", "address" FROM "notification_destination"
        WHERE "tenant_id" = $1 ORDER BY "address"`,
      [clinic.tenant.id],
    );
    expect(destinations).toEqual(
      [clinic.owner.user.email!, staffEmail]
        .sort((a, b) => a.localeCompare(b))
        .map((address) => ({ channel: 'email', address })),
    );

    const notifications = await query(
      `SELECT "audience", "recipient_address" FROM "notification"
        WHERE "booking_id" = $1 ORDER BY "audience"`,
      [booking.id],
    );
    expect(notifications.map((row) => row.audience)).toEqual([
      'client',
      'establishment',
      'establishment',
    ]);
    expect(notifications.every((row) => row.recipient_address)).toBe(true);
  });

  it('the existing tenant still books, and still refuses an overlap', async () => {
    const client = await signUp(test);
    await test
      .api(client.accessToken)
      .post(`${clinic.path}/bookings`, {
        serviceId: clinic.service.id,
        resourceId: clinic.resource.id,
        startsAt: at(dateAhead(3), '10:30'),
      })
      .expect(409);
    await test
      .api(client.accessToken)
      .post(`${clinic.path}/bookings`, {
        serviceId: clinic.service.id,
        resourceId: clinic.resource.id,
        startsAt: at(dateAhead(3), '14:00'),
      })
      .expect(201);
  });

  it('goes down with v2-only data, giving each resource what it inherited', async () => {
    const tenantId = clinic.tenant.id;
    // The establishment opens on Mondays and closes for a holiday.
    await query(
      `INSERT INTO "working_hours" ("tenant_id", "resource_id", "weekday", "start_minute", "end_minute")
       VALUES ($1, NULL, 1, 480, 720)`,
      [tenantId],
    );
    await query(
      `INSERT INTO "availability_exception" ("tenant_id", "resource_id", "starts_at", "ends_at", "type")
       VALUES ($1, NULL, $2, $3, 'block')`,
      [tenantId, at(dateAhead(20), '00:00'), at(dateAhead(21), '00:00')],
    );
    // An order on a quote, with no resource and no end.
    const [quoted] = await query(
      `INSERT INTO "service" ("tenant_id", "name", "currency", "scheduling_mode", "pricing_type", "production_time_minutes")
       VALUES ($1, 'Bolo decorado', 'BRL', 'order', 'quote', 4320) RETURNING "id"`,
      [tenantId],
    );
    await query(
      `INSERT INTO "booking" ("tenant_id", "service_id", "client_id", "starts_at", "mode", "status", "currency")
       VALUES ($1, $2, $3, $4, 'order', 'quote_requested', 'BRL')`,
      [tenantId, quoted!.id, clinic.owner.user.id, at(dateAhead(9), '15:00')],
    );

    await revertThrough(test.dataSource, FIRST_V2);

    const inherited = await query(
      `SELECT "weekday", "start_minute", "end_minute" FROM "working_hours" WHERE "resource_id" = $1`,
      [inheriting.id],
    );
    expect(inherited).toEqual([
      { weekday: 1, start_minute: 480, end_minute: 720 },
    ]);
    const blocks = await query(
      `SELECT "resource_id" FROM "availability_exception" WHERE "tenant_id" = $1 ORDER BY "resource_id"`,
      [tenantId],
    );
    // The block reaches every resource, including the one with its own hours.
    expect(blocks.map((row) => row.resource_id)).toEqual(
      expect.arrayContaining([clinic.resource.id, inheriting.id]),
    );
    expect(blocks).toHaveLength(2);
    const [service] = await query(
      `SELECT "price_cents", "duration_minutes" FROM "service" WHERE "id" = $1`,
      [quoted!.id],
    );
    expect(service).toEqual({ price_cents: 0, duration_minutes: 60 });
    const orders = await query(
      `SELECT 1 FROM "booking" WHERE "service_id" = $1`,
      [quoted!.id],
    );
    expect(orders).toHaveLength(0);

    await test.dataSource.runMigrations();
    expect(await lastMigration(test.dataSource)).toBe(LATEST);
  });

  it('keeps legacy cancellations and their timestamps when adding audit details', async () => {
    await revertThrough(
      test.dataSource,
      'BookingCancellationDetails1790000010000',
    );
    expect(await lastMigration(test.dataSource)).toBe(
      'MembershipHidden1790000009000',
    );
    const cancelledAt = new Date().toISOString();
    await query(
      `UPDATE "booking" SET "status" = 'cancelled', "cancelled_at" = $1 WHERE "id" = $2`,
      [cancelledAt, booking.id],
    );

    await test.dataSource.runMigrations();
    const legacy = await test
      .api(clinic.owner.accessToken)
      .get(`${clinic.path}/bookings/${booking.id}`)
      .expect(200);
    expect(legacy.body).toMatchObject({
      status: 'cancelled',
      cancelledAt,
      cancelledBy: null,
      cancellationReason: null,
    });
  });

  it('goes down and up on an empty database', async () => {
    await query(
      'TRUNCATE "notification", "booking", "availability_exception", "working_hours", "resource_service", "service", "resource", "membership", "refresh_token", "user", "tenant" CASCADE',
    );
    await revertThrough(test.dataSource, FIRST_V2);
    await test.dataSource.runMigrations();
    expect(await lastMigration(test.dataSource)).toBe(LATEST);
    expect(await columnsOf('service_category')).toContain('position');
  });
});
