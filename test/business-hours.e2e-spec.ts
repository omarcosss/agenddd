import type { WorkingWindowResponse } from '../src/modules/agenda/agenda.schemas.js';
import type {
  AvailabilityResponse,
  OrderDatesResponse,
} from '../src/modules/availability/availability.schemas.js';
import type { ResourceResponse } from '../src/modules/resources/resources.schemas.js';
import type { ServiceResponse } from '../src/modules/services/services.schemas.js';
import type { SessionResponse } from '../src/modules/auth/auth.schemas.js';
import {
  at,
  createTenant,
  createTestApp,
  dateAhead,
  signUp,
  TIME_ZONE,
  type TenantFixture,
  type TestApp,
} from './support/app.js';

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const clock = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));

describe('Establishment hours and order dates (RF04, RF16, RF19)', () => {
  let test: TestApp;
  let clinic: TenantFixture;
  let other: TenantFixture;
  let client: SessionResponse;
  let room: ResourceResponse;
  let roomService: ServiceResponse;
  let dayOffset = 4;
  const freshDay = () => dateAhead((dayOffset += 1));

  const asOwner = () => test.api(clinic.owner.accessToken);
  const slotsOf = async (
    serviceId: string,
    resourceId: string,
    day: string,
  ) => {
    const response = await asOwner()
      .get(
        `${clinic.path}/availability?serviceId=${serviceId}&resourceId=${resourceId}&date=${day}`,
      )
      .expect(200);
    return (response.body as AvailabilityResponse).resources[0]!.slots.map(
      (slot) => clock(slot.startsAt),
    );
  };
  const addBusinessException = (
    day: string,
    type: 'block' | 'extra',
    start: string,
    end: string,
  ) =>
    asOwner()
      .post(`${clinic.path}/business-hours/exceptions`, {
        type,
        startsAt: at(day, start),
        endsAt: at(day, end),
      })
      .expect(201);

  beforeAll(async () => {
    test = await createTestApp();
    clinic = await createTenant(test, 'hours-clinic', {
      slotIntervalMinutes: 60,
    });
    other = await createTenant(test, 'hours-other');
    client = await signUp(test);
    // The establishment opens every day from 09:00 to 17:00.
    await asOwner()
      .put(`${clinic.path}/business-hours`, {
        windows: EVERY_DAY.map((weekday) => ({
          weekday,
          start: '09:00',
          end: '17:00',
        })),
      })
      .expect(200);
    room = (
      await asOwner()
        .post(`${clinic.path}/resources`, { type: 'sala', name: 'Sala 2' })
        .expect(201)
    ).body as ResourceResponse;
    roomService = (
      await asOwner()
        .post(`${clinic.path}/services`, {
          name: 'Exame',
          durationMinutes: 60,
          priceCents: 9000,
          resourceIds: [room.id, clinic.resource.id],
        })
        .expect(201)
    ).body as ServiceResponse;
  });
  afterAll(() => test.close());

  it('preserves a resource time zone override and allows clearing it', async () => {
    const created = await asOwner()
      .post(`${clinic.path}/resources`, { type: 'sala', name: 'Fuso herdado' })
      .expect(201);
    const resource = created.body as ResourceResponse;
    expect(resource.timezone).toBeNull();

    const path = `${clinic.path}/resources/${resource.id}`;
    await asOwner().patch(path, { timezone: 'Brazil/Acre' }).expect(200);
    expect((await asOwner().get(path).expect(200)).body.timezone).toBe(
      'Brazil/Acre',
    );

    await asOwner().patch(path, { timezone: null }).expect(200);
    expect((await asOwner().get(path).expect(200)).body.timezone).toBeNull();
  });

  describe('business hours', () => {
    it('stores several windows per day and refuses overlaps', async () => {
      const hours = (
        await asOwner().get(`${clinic.path}/business-hours`).expect(200)
      ).body as WorkingWindowResponse[];
      expect(hours).toHaveLength(7);
      expect(hours[0]).toEqual({ weekday: 0, start: '09:00', end: '17:00' });

      const overlap = await asOwner()
        .put(`${clinic.path}/business-hours`, {
          windows: [
            { weekday: 1, start: '09:00', end: '12:00' },
            { weekday: 1, start: '11:00', end: '13:00' },
          ],
        })
        .expect(422);
      expect(overlap.body).toMatchObject({ code: 'agenda.overlappingHours' });
    });

    it('a new resource inherits them; one with hours of its own keeps them', async () => {
      expect(room.usesBusinessHours).toBe(true);
      expect(clinic.resource.usesBusinessHours).toBe(false);
      const day = freshDay();
      expect(await slotsOf(roomService.id, room.id, day)).toEqual([
        '09:00',
        '10:00',
        '11:00',
        '12:00',
        '13:00',
        '14:00',
        '15:00',
        '16:00',
      ]);
      // Its own hours: 08:00 to 18:00.
      expect(
        await slotsOf(roomService.id, clinic.resource.id, day),
      ).toHaveLength(10);
    });

    it("the establishment's blocks close every resource", async () => {
      const day = freshDay();
      await addBusinessException(day, 'block', '12:00', '14:00');
      for (const resourceId of [room.id, clinic.resource.id]) {
        const slots = await slotsOf(roomService.id, resourceId, day);
        expect(slots).not.toContain('12:00');
        expect(slots).not.toContain('13:00');
      }
    });

    it("the establishment's extra hours open only the resources that inherit", async () => {
      const day = freshDay();
      await addBusinessException(day, 'extra', '17:00', '19:00');
      expect(await slotsOf(roomService.id, room.id, day)).toContain('18:00');
      expect(
        await slotsOf(roomService.id, clinic.resource.id, day),
      ).not.toContain('18:00');
    });

    it("a resource's extra hours open time the establishment closed", async () => {
      const day = freshDay();
      await addBusinessException(day, 'block', '09:00', '17:00');
      await asOwner()
        .post(`${clinic.path}/resources/${room.id}/exceptions`, {
          type: 'extra',
          startsAt: at(day, '10:00'),
          endsAt: at(day, '11:00'),
        })
        .expect(201);
      expect(await slotsOf(roomService.id, room.id, day)).toEqual(['10:00']);
    });

    it('a resource can switch back to the establishment hours', async () => {
      const resource = (
        await asOwner()
          .patch(`${clinic.path}/resources/${clinic.resource.id}`, {
            usesBusinessHours: true,
          })
          .expect(200)
      ).body as ResourceResponse;
      expect(resource.usesBusinessHours).toBe(true);
      expect(
        await slotsOf(roomService.id, clinic.resource.id, freshDay()),
      ).toHaveLength(8);
      await asOwner()
        .patch(`${clinic.path}/resources/${clinic.resource.id}`, {
          usesBusinessHours: false,
        })
        .expect(200);
    });

    it('lists and removes exceptions, for the staff of the tenant only', async () => {
      const exceptions = (
        await asOwner()
          .get(`${clinic.path}/business-hours/exceptions`)
          .expect(200)
      ).body as { id: string }[];
      expect(exceptions).toHaveLength(3);
      await test
        .api(client.accessToken)
        .get(`${clinic.path}/business-hours/exceptions`)
        .expect(403);
      await test
        .api(other.owner.accessToken)
        .put(`${clinic.path}/business-hours`, { windows: [] })
        .expect(403);
      await test
        .api(other.owner.accessToken)
        .delete(`${other.path}/business-hours/exceptions/${exceptions[0]!.id}`)
        .expect(404);
      await asOwner()
        .delete(`${clinic.path}/business-hours/exceptions/${exceptions[0]!.id}`)
        .expect(204);
    });
  });

  describe('order dates', () => {
    let orderServiceId: string;
    const datesFor = async (token: string, from: string, to: string) =>
      (
        await test
          .api(token)
          .get(
            `${clinic.path}/order-dates?serviceId=${orderServiceId}&from=${from}&to=${to}`,
          )
          .expect(200)
      ).body as OrderDatesResponse;

    beforeAll(async () => {
      // Order services are created through the API from the next stage on.
      const [row] = await test.dataSource.query<{ id: string }[]>(
        `INSERT INTO "service" ("tenant_id", "name", "currency", "price_cents", "scheduling_mode", "production_time_minutes")
         VALUES ($1, 'Cento de brigadeiro', 'BRL', 15000, 'order', 2880) RETURNING "id"`,
        [clinic.tenant.id],
      );
      orderServiceId = row!.id;
    });

    it('starts after the production time for clients, and today for the staff', async () => {
      const today = dateAhead(0);
      const forClient = await datesFor(client.accessToken, today, dateAhead(6));
      expect(forClient.timezone).toBe(TIME_ZONE);
      const first = forClient.dates[0]!;
      expect(new Date(first.pickupTimes[0]!).getTime()).toBeGreaterThanOrEqual(
        Date.now() + 48 * 3_600_000 - 60_000,
      );
      expect(first.remaining).toBeNull();

      const forStaff = await datesFor(
        clinic.owner.accessToken,
        dateAhead(1),
        dateAhead(6),
      );
      expect(forStaff.dates[0]!.date).toBe(dateAhead(1));
    });

    it('counts confirmed orders against the daily capacity', async () => {
      await test.dataSource.query(
        `UPDATE "tenant" SET "order_daily_capacity" = 1 WHERE "id" = $1`,
        [clinic.tenant.id],
      );
      const day = dateAhead(20);
      await test.dataSource.query(
        `INSERT INTO "booking" ("tenant_id", "service_id", "client_id", "starts_at", "mode", "price_cents", "currency")
         VALUES ($1, $2, $3, $4, 'order', 15000, 'BRL')`,
        [
          clinic.tenant.id,
          orderServiceId,
          clinic.owner.user.id,
          at(day, '10:00'),
        ],
      );
      const { dates } = await datesFor(client.accessToken, day, dateAhead(21));
      expect(dates).toEqual([
        { date: day, remaining: 0, pickupTimes: [] },
        expect.objectContaining({ date: dateAhead(21), remaining: 1 }),
      ]);
    });

    it('refuses a slot service and a range that is too long', async () => {
      const slot = await test
        .api(client.accessToken)
        .get(
          `${clinic.path}/order-dates?serviceId=${roomService.id}&from=${dateAhead(1)}&to=${dateAhead(2)}`,
        )
        .expect(422);
      expect(slot.body).toMatchObject({ code: 'service.notOrder' });
      await test
        .api(client.accessToken)
        .get(
          `${clinic.path}/order-dates?serviceId=${orderServiceId}&from=${dateAhead(1)}&to=${dateAhead(80)}`,
        )
        .expect(400);
    });

    it("never shows another tenant's service", async () => {
      await test
        .api(other.owner.accessToken)
        .get(
          `${other.path}/order-dates?serviceId=${orderServiceId}&from=${dateAhead(1)}&to=${dateAhead(2)}`,
        )
        .expect(404);
    });
  });
});
