import type { AvailabilityResponse } from '../src/modules/availability/availability.schemas.js';
import type { BookingResponse } from '../src/modules/bookings/bookings.schemas.js';
import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import type { ResourceResponse } from '../src/modules/resources/resources.schemas.js';
import type { SessionResponse } from '../src/modules/auth/auth.schemas.js';
import {
  at,
  createTenant,
  createTestApp,
  dateAhead,
  signUp,
  type TenantFixture,
  type TestApp,
} from './support/app.js';

const EXCLUSION_VIOLATION = '23P01';

describe('Availability and bookings (RF04, RF05, RF06, RF08)', () => {
  let test: TestApp;
  let salon: TenantFixture;
  let client: SessionResponse;
  let dayOffset = 5;

  /** Each test gets a day of its own, so bookings of one never affect another. */
  const freshDay = () => dateAhead((dayOffset += 1));

  const asOwner = () => test.api(salon.owner.accessToken);
  const asClient = () => test.api(client.accessToken);

  const book = (
    api: ReturnType<TestApp['api']>,
    startsAt: string,
    extra: object = {},
  ) =>
    api.post(`${salon.path}/bookings`, {
      serviceId: salon.service.id,
      resourceId: salon.resource.id,
      startsAt,
      ...extra,
    });

  const slotsOn = async (day: string, api = asClient()): Promise<string[]> => {
    const response = await api
      .get(
        `${salon.path}/availability?serviceId=${salon.service.id}&resourceId=${salon.resource.id}&date=${day}`,
      )
      .expect(200);
    const [resource] = (response.body as AvailabilityResponse).resources;
    return resource!.slots.map((slot) => slot.startsAt);
  };

  beforeAll(async () => {
    test = await createTestApp();
    salon = await createTenant(test, 'salon', { slotIntervalMinutes: 30 });
    client = await signUp(test, { name: 'Clara Client', locale: 'pt-BR' });
  });
  afterAll(() => test.close());

  describe('availability', () => {
    it('offers the slots of the working hours, in UTC', async () => {
      const day = freshDay();
      const slots = await slotsOn(day);
      // 08:00 to 18:00, 60-minute service on a 30-minute grid: last start is 17:00.
      expect(slots).toHaveLength(19);
      expect(slots[0]).toBe(at(day, '08:00'));
      expect(slots.at(-1)).toBe(at(day, '17:00'));
    });

    it('removes the slots a booking overlaps, and only those', async () => {
      const day = freshDay();
      await book(asClient(), at(day, '10:00')).expect(201);
      const slots = await slotsOn(day);
      expect(slots).not.toContain(at(day, '09:30'));
      expect(slots).not.toContain(at(day, '10:00'));
      expect(slots).not.toContain(at(day, '10:30'));
      expect(slots).toContain(at(day, '09:00'));
      expect(slots).toContain(at(day, '11:00'));
    });

    it('respects blocks and extra hours (RF04)', async () => {
      const day = freshDay();
      const exceptions = `${salon.path}/resources/${salon.resource.id}/exceptions`;
      await asOwner()
        .post(exceptions, {
          type: 'block',
          startsAt: at(day, '08:00'),
          endsAt: at(day, '12:00'),
          reason: 'Holiday',
        })
        .expect(201);
      const extra = await asOwner()
        .post(exceptions, {
          type: 'extra',
          startsAt: at(day, '18:00'),
          endsAt: at(day, '20:00'),
        })
        .expect(201);

      let slots = await slotsOn(day);
      expect(slots[0]).toBe(at(day, '12:00'));
      expect(slots.at(-1)).toBe(at(day, '19:00'));
      await book(asClient(), at(day, '09:00')).expect(409);

      await asOwner()
        .delete(`${exceptions}/${(extra.body as { id: string }).id}`)
        .expect(204);
      slots = await slotsOn(day);
      expect(slots.at(-1)).toBe(at(day, '17:00'));
    });

    it('rejects overlapping working hours and invalid input', async () => {
      const hours = `${salon.path}/resources/${salon.resource.id}/working-hours`;
      const current = (await asOwner().get(hours).expect(200))
        .body as unknown[];
      const overlapping = await asOwner()
        .put(hours, {
          windows: [
            { weekday: 1, start: '08:00', end: '12:00' },
            { weekday: 1, start: '11:00', end: '14:00' },
          ],
        })
        .expect(422);
      expect(overlapping.body).toMatchObject({
        code: 'agenda.overlappingHours',
      });
      await asOwner()
        .put(hours, { windows: [{ weekday: 1, start: '12:00', end: '08:00' }] })
        .expect(400);
      expect((await asOwner().get(hours).expect(200)).body).toEqual(current);

      await asClient()
        .get(
          `${salon.path}/availability?serviceId=${salon.service.id}&date=2026-02-30`,
        )
        .expect(400);
      await asClient()
        .get(
          `${salon.path}/availability?serviceId=${salon.service.id}&date=${freshDay()}&days=99`,
        )
        .expect(400);
    });

    it('answers a one-day query within 300 ms at p95 with 1,000 bookings on the resource (RNF01)', async () => {
      const busy = (
        await asOwner()
          .post(`${salon.path}/resources`, { type: 'room', name: 'Busy room' })
          .expect(201)
      ).body as ResourceResponse;
      await asOwner()
        .put(`${salon.path}/resources/${busy.id}/working-hours`, {
          windows: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
            weekday,
            start: '00:00',
            end: '24:00',
          })),
        })
        .expect(200);
      await asOwner()
        .patch(`${salon.path}/services/${salon.service.id}`, {
          resourceIds: [salon.resource.id, busy.id],
        })
        .expect(200);
      // 1,000 one-hour bookings, back to back, starting tomorrow: almost 42 days.
      await test.dataSource.query(
        `INSERT INTO "booking" (tenant_id, resource_id, service_id, client_id, starts_at, ends_at, price_cents, currency)
         SELECT $1::uuid, $2::uuid, $3::uuid, $4::uuid, start, start + interval '1 hour', 15000, 'BRL'
           FROM generate_series(date_trunc('day', now()) + interval '1 day',
                                date_trunc('day', now()) + interval '1 day' + interval '999 hours',
                                interval '1 hour') AS series(start)`,
        [salon.tenant.id, busy.id, salon.service.id, salon.owner.user.id],
      );
      const [total] = await test.dataSource.query<{ count: string }[]>(
        'SELECT count(*) FROM "booking" WHERE resource_id = $1',
        [busy.id],
      );
      expect(Number(total!.count)).toBe(1000);

      const url = `${salon.path}/availability?serviceId=${salon.service.id}&resourceId=${busy.id}&date=${dateAhead(20)}`;
      const durations: number[] = [];
      for (let run = 0; run < 40; run += 1) {
        const started = performance.now();
        await asOwner().get(url).expect(200);
        durations.push(performance.now() - started);
      }
      durations.sort((a, b) => a - b);
      const p95 = durations[Math.ceil(durations.length * 0.95) - 1]!;
      expect(p95).toBeLessThan(300);

      await asOwner()
        .patch(`${salon.path}/services/${salon.service.id}`, {
          resourceIds: [salon.resource.id],
        })
        .expect(200);
    });
  });

  describe('listing', () => {
    it('searches by ID, client and service and respects access and filters', async () => {
      const customer = await signUp(test, { name: 'Renata Search' });
      const other = await signUp(test, { name: 'Another Customer' });
      const customerApi = test.api(customer.accessToken);
      const otherApi = test.api(other.accessToken);
      const day = freshDay();
      const booking = (await book(customerApi, at(day, '10:00')).expect(201))
        .body as BookingResponse;
      await book(otherApi, at(day, '11:00')).expect(201);
      await customerApi
        .post(`${salon.path}/bookings/${booking.id}/cancel`)
        .expect(200);

      const find = async (
        q: string,
        api = asOwner(),
        filters: Record<string, string> = {},
        path = salon.path,
      ) => {
        const query = new URLSearchParams({ q, ...filters });
        const response = await api.get(`${path}/bookings?${query}`).expect(200);
        return (response.body as BookingResponse[]).map(({ id }) => id);
      };

      expect(await find(booking.id.toUpperCase())).toEqual([booking.id]);
      expect(await find(booking.id.slice(0, 8))).toEqual([booking.id]);
      expect(await find('renata search')).toEqual([booking.id]);
      expect(await find(booking.service.name, customerApi)).toEqual([
        booking.id,
      ]);
      expect(await find(booking.id, otherApi)).toEqual([]);
      expect(
        await find(booking.id, asOwner(), { status: 'confirmed' }),
      ).toEqual([]);
      expect(await find('%')).toEqual([]);
      const otherTenant = await createTenant(test, 'search-other-tenant');
      expect(
        await find(
          booking.id,
          test.api(otherTenant.owner.accessToken),
          {},
          otherTenant.path,
        ),
      ).toEqual([]);
    });

    it('filters by client, newest first when asked, never past what the caller sees', async () => {
      const one = await signUp(test, { name: 'Lia Listing' });
      const other = await signUp(test, { name: 'Otto Other' });
      const day = freshDay();
      for (const [who, time] of [
        [one, '09:00'],
        [one, '11:00'],
        [other, '13:00'],
      ] as const) {
        await book(test.api(who.accessToken), at(day, time)).expect(201);
      }
      const startsOf = async (accessToken: string, query: string) =>
        (
          (
            await test
              .api(accessToken)
              .get(`${salon.path}/bookings?${query}`)
              .expect(200)
          ).body as BookingResponse[]
        ).map((booking) => booking.startsAt);

      expect(
        await startsOf(
          salon.owner.accessToken,
          `clientId=${one.user.id}&order=desc`,
        ),
      ).toEqual([at(day, '11:00'), at(day, '09:00')]);
      // A client asking for someone else's gets nothing.
      expect(
        await startsOf(other.accessToken, `clientId=${one.user.id}`),
      ).toEqual([]);
    });
  });

  describe('creating', () => {
    it('books a free slot and makes a visitor a client of the tenant', async () => {
      const visitor = await signUp(test, { name: 'Vera Visitor' });
      const day = freshDay();
      const response = await book(
        test.api(visitor.accessToken),
        at(day, '09:00'),
      ).expect(201);
      expect(response.body).toMatchObject({
        status: 'confirmed',
        startsAt: at(day, '09:00'),
        endsAt: at(day, '10:00'),
        timezone: 'America/Sao_Paulo',
        mode: 'slot',
        priceCents: 15000,
        currency: 'BRL',
        service: { id: salon.service.id, schedulingMode: 'slot' },
        resource: { id: salon.resource.id },
        client: { id: visitor.user.id, name: 'Vera Visitor' },
      });
      const tenant = await test
        .api(visitor.accessToken)
        .get(salon.path)
        .expect(200);
      expect(tenant.body).toMatchObject({ role: 'client' });
    });

    it('refuses a slot that is already taken, and accepts adjacent ones', async () => {
      const day = freshDay();
      await book(asClient(), at(day, '10:00')).expect(201);

      const taken = await book(asOwner(), at(day, '10:00')).expect(409);
      expect(taken.body).toMatchObject({ code: 'booking.slotUnavailable' });
      await book(asOwner(), at(day, '10:30')).expect(409);
      await book(asOwner(), at(day, '09:30')).expect(409);

      await book(asOwner(), at(day, '09:00')).expect(201);
      await book(asOwner(), at(day, '11:00')).expect(201);
    });

    it('lets exactly one of many simultaneous requests for a slot through', async () => {
      const day = freshDay();
      const clients = await Promise.all(
        Array.from({ length: 8 }, () => signUp(test)),
      );
      const responses = await Promise.all(
        clients.map((session) =>
          book(test.api(session.accessToken), at(day, '15:00')),
        ),
      );
      const statuses = responses
        .map((response) => response.status)
        .sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409, 409, 409, 409, 409, 409, 409]);
      for (const response of responses.filter(
        (candidate) => candidate.status === 409,
      )) {
        expect(response.body).toMatchObject({
          code: 'booking.slotUnavailable',
        });
      }
    });

    it('is protected by the database even when the application is bypassed', async () => {
      const day = freshDay();
      const insert = `INSERT INTO "booking" (tenant_id, resource_id, service_id, client_id, starts_at, ends_at, price_cents, currency)
                      VALUES ($1, $2, $3, $4, $5, $6, 15000, 'BRL')`;
      const row = [
        salon.tenant.id,
        salon.resource.id,
        salon.service.id,
        salon.owner.user.id,
      ];
      await test.dataSource.query(insert, [
        ...row,
        at(day, '10:00'),
        at(day, '11:00'),
      ]);

      await expect(
        test.dataSource.query(insert, [
          ...row,
          at(day, '10:59'),
          at(day, '12:00'),
        ]),
      ).rejects.toMatchObject({ driverError: { code: EXCLUSION_VIOLATION } });
      // [) bounds: a booking that starts when another ends does not conflict.
      await test.dataSource.query(insert, [
        ...row,
        at(day, '11:00'),
        at(day, '12:00'),
      ]);
      await test.dataSource.query(insert, [
        ...row,
        at(day, '09:00'),
        at(day, '10:00'),
      ]);

      const [range] = await test.dataSource.query<
        { lower_inc: boolean; upper_inc: boolean }[]
      >(
        `SELECT lower_inc(period) AS lower_inc, upper_inc(period) AS upper_inc
           FROM "booking" WHERE resource_id = $1 AND starts_at = $2`,
        [salon.resource.id, at(day, '10:00')],
      );
      expect(range).toEqual({ lower_inc: true, upper_inc: false });
    });

    it('refuses times outside working hours or off the slot grid', async () => {
      const day = freshDay();
      await book(asClient(), at(day, '07:00')).expect(409);
      await book(asClient(), at(day, '17:30')).expect(409);
      await book(asClient(), at(day, '10:10')).expect(409);
      await book(asClient(), '2026-13-45T10:00:00Z').expect(400);
      await book(asClient(), `${day}T10:00:00`).expect(400);
    });

    it('applies the minimum notice and the horizon to clients, not to staff', async () => {
      const open = (
        await asOwner()
          .post(`${salon.path}/resources`, {
            type: 'room',
            name: 'Always open',
          })
          .expect(201)
      ).body as ResourceResponse;
      await asOwner()
        .put(`${salon.path}/resources/${open.id}/working-hours`, {
          windows: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
            weekday,
            start: '00:00',
            end: '24:00',
          })),
        })
        .expect(200);
      const quick = (
        await asOwner()
          .post(`${salon.path}/services`, {
            name: 'Quick',
            durationMinutes: 30,
            priceCents: 0,
            resourceIds: [open.id],
          })
          .expect(201)
      ).body as { id: string };

      const halfHour = 30 * 60_000;
      const soon = new Date(
        Math.ceil((Date.now() + 60_000) / halfHour) * halfHour,
      ).toISOString();
      const body = { serviceId: quick.id, resourceId: open.id, startsAt: soon };

      const tooSoon = await asClient()
        .post(`${salon.path}/bookings`, body)
        .expect(422);
      expect(tooSoon.body).toMatchObject({
        code: 'booking.tooSoon',
        message: 'Bookings must be made at least 60 minutes in advance.',
      });
      const tooFar = await asClient()
        .post(`${salon.path}/bookings`, {
          ...body,
          startsAt: at(dateAhead(120), '10:00'),
        })
        .expect(422);
      expect(tooFar.body).toMatchObject({ code: 'booking.tooFar' });

      await asOwner()
        .post(`${salon.path}/bookings`, { ...body, clientId: client.user.id })
        .expect(201);
      await asOwner()
        .post(`${salon.path}/bookings`, {
          ...body,
          startsAt: at(dateAhead(-1), '10:00'),
        })
        .expect(409);
    });

    it('refuses inactive or ineligible resources and services', async () => {
      const day = freshDay();
      const other = (
        await asOwner()
          .post(`${salon.path}/resources`, { type: 'room', name: 'Not linked' })
          .expect(201)
      ).body as ResourceResponse;
      const ineligible = await book(asClient(), at(day, '10:00'), {
        resourceId: other.id,
      }).expect(422);
      expect(ineligible.body).toMatchObject({
        code: 'booking.resourceNotEligible',
      });

      await asOwner()
        .patch(`${salon.path}/services/${salon.service.id}`, { active: false })
        .expect(200);
      const inactive = await book(asOwner(), at(day, '10:00')).expect(422);
      expect(inactive.body).toMatchObject({ code: 'booking.serviceInactive' });
      await asClient()
        .get(
          `${salon.path}/availability?serviceId=${salon.service.id}&date=${day}`,
        )
        .expect(404);
      await asOwner()
        .patch(`${salon.path}/services/${salon.service.id}`, { active: true })
        .expect(200);
    });
  });

  describe('rescheduling and cancelling', () => {
    it('moves a booking: the old slot is freed and the new one taken', async () => {
      const day = freshDay();
      const booking = (await book(asClient(), at(day, '10:00')).expect(201))
        .body as BookingResponse;

      const moved = await asClient()
        .post(`${salon.path}/bookings/${booking.id}/reschedule`, {
          startsAt: at(day, '14:00'),
        })
        .expect(200);
      expect(moved.body).toMatchObject({
        id: booking.id,
        startsAt: at(day, '14:00'),
        endsAt: at(day, '15:00'),
      });

      const slots = await slotsOn(day);
      expect(slots).toContain(at(day, '10:00'));
      expect(slots).not.toContain(at(day, '14:00'));
    });

    it('may move a booking onto part of its own time, but not onto another booking', async () => {
      const day = freshDay();
      const booking = (await book(asClient(), at(day, '10:00')).expect(201))
        .body as BookingResponse;
      await book(asOwner(), at(day, '12:00')).expect(201);

      await asClient()
        .post(`${salon.path}/bookings/${booking.id}/reschedule`, {
          startsAt: at(day, '10:30'),
        })
        .expect(200);
      const conflict = await asClient()
        .post(`${salon.path}/bookings/${booking.id}/reschedule`, {
          startsAt: at(day, '11:30'),
        })
        .expect(409);
      expect(conflict.body).toMatchObject({ code: 'booking.slotUnavailable' });
      expect(
        (
          await asClient()
            .get(`${salon.path}/bookings/${booking.id}`)
            .expect(200)
        ).body,
      ).toMatchObject({
        startsAt: at(day, '10:30'),
      });
    });

    it('cancels a booking once, and frees its slot', async () => {
      const day = freshDay();
      const booking = (await book(asClient(), at(day, '10:00')).expect(201))
        .body as BookingResponse;
      const path = `${salon.path}/bookings/${booking.id}`;
      const stranger = await signUp(test);
      await test.api(stranger.accessToken).post(`${path}/cancel`).expect(404);

      await asClient()
        .post(`${path}/cancel`, { reason: 'x'.repeat(1001) })
        .expect(400);
      const cancelled = await asClient()
        .post(`${path}/cancel`, {
          reason: '  A scheduling conflict.  ',
          cancelledBy: salon.owner.user.id,
        })
        .expect(200);
      expect(cancelled.body).toMatchObject({
        status: 'cancelled',
        cancelledAt: expect.any(String),
        cancelledBy: { id: client.user.id, name: client.user.name },
        cancellationReason: 'A scheduling conflict.',
      });
      expect(await slotsOn(day)).toContain(at(day, '10:00'));
      await book(asOwner(), at(day, '10:00')).expect(201);

      const again = await asOwner()
        .post(`${path}/cancel`, { reason: 'A replacement reason.' })
        .expect(409);
      expect(again.body).toMatchObject({ code: 'booking.alreadyCancelled' });
      expect((await asOwner().get(path).expect(200)).body).toEqual(
        cancelled.body,
      );
      await asClient()
        .post(`${salon.path}/bookings/${booking.id}/reschedule`, {
          startsAt: at(day, '15:00'),
        })
        .expect(409);
    });

    it('holds clients to the notice period for changes, but not staff', async () => {
      const day = freshDay();
      const booking = (await book(asClient(), at(day, '10:00')).expect(201))
        .body as BookingResponse;
      // Bring the booking to 20 minutes from now, inside the 60-minute notice.
      await test.dataSource.query(
        `UPDATE "booking" SET starts_at = now() + interval '20 minutes', ends_at = now() + interval '80 minutes' WHERE id = $1`,
        [booking.id],
      );

      const late = await asClient()
        .post(`${salon.path}/bookings/${booking.id}/cancel`)
        .expect(422);
      expect(late.body).toMatchObject({ code: 'booking.changeTooLate' });
      await asClient()
        .post(`${salon.path}/bookings/${booking.id}/reschedule`, {
          startsAt: at(day, '15:00'),
        })
        .expect(422);
      const cancelled = await asOwner()
        .post(`${salon.path}/bookings/${booking.id}/cancel`)
        .expect(200);
      expect(cancelled.body).toMatchObject({
        cancelledBy: { id: salon.owner.user.id, name: salon.owner.user.name },
        cancellationReason: null,
      });
    });

    it('never changes a booking that has started', async () => {
      const day = freshDay();
      const booking = (await book(asClient(), at(day, '10:00')).expect(201))
        .body as BookingResponse;
      await test.dataSource.query(
        `UPDATE "booking" SET starts_at = now() - interval '10 minutes', ends_at = now() + interval '50 minutes' WHERE id = $1`,
        [booking.id],
      );
      const started = await asOwner()
        .post(`${salon.path}/bookings/${booking.id}/cancel`)
        .expect(409);
      expect(started.body).toMatchObject({ code: 'booking.alreadyStarted' });
    });
  });

  describe('notifications (RF08)', () => {
    const notifications = () => test.app.get(NotificationsService);
    const drain = async () => {
      while ((await notifications().dispatchPending()).sent > 0) {
        // keep going until the queue is empty
      }
      test.mail.clear();
    };

    it("e-mails the client in their language, and the establishment's destination in the tenant's", async () => {
      await drain();
      const day = freshDay();
      const booking = (await book(asClient(), at(day, '10:00')).expect(201))
        .body as BookingResponse;
      expect(test.mail.mails).toHaveLength(0);

      expect(await notifications().dispatchPending()).toEqual({
        sent: 2,
        failed: 0,
      });
      const toClient = test.mail.mails.find((mail) =>
        mail.to.some((to) => to.address === client.user.email),
      )!;
      const toOwner = test.mail.mails.find((mail) =>
        mail.to.some((to) => to.address === salon.owner.user.email),
      )!;

      expect(toClient.subject).toContain('Agendamento confirmado');
      expect(toClient.html).toContain('Olá, Clara Client.');
      expect(toClient.html).toContain('R$');
      expect(toClient.html).toContain('10:00');
      // The owner is the tenant's first destination, named after them.
      expect(toOwner.subject).toContain('Agendamento confirmado');
      expect(toOwner.html).toContain('Olá, Owner of salon.');

      const trail = await test.dataSource.query<
        { status: string; attempts: number; sent_at: Date | null }[]
      >(
        'SELECT status, attempts, sent_at FROM "notification" WHERE booking_id = $1',
        [booking.id],
      );
      expect(trail).toHaveLength(2);
      for (const row of trail) {
        expect(row).toMatchObject({ status: 'sent', attempts: 1 });
        expect(row.sent_at).not.toBeNull();
      }
      // Nothing is sent twice.
      expect(await notifications().dispatchPending()).toEqual({
        sent: 0,
        failed: 0,
      });
    });

    it('notifies about rescheduling and cancelling', async () => {
      await drain();
      const day = freshDay();
      const booking = (await book(asClient(), at(day, '10:00')).expect(201))
        .body as BookingResponse;
      await asClient()
        .post(`${salon.path}/bookings/${booking.id}/reschedule`, {
          startsAt: at(day, '16:00'),
        })
        .expect(200);
      await asClient()
        .post(`${salon.path}/bookings/${booking.id}/cancel`)
        .expect(200);
      await notifications().dispatchPending();

      const subjects = test.mail.mails
        .filter((mail) =>
          mail.to.some((to) => to.address === client.user.email),
        )
        .map((mail) => mail.subject);
      expect(subjects).toEqual([
        expect.stringContaining('Agendamento confirmado'),
        expect.stringContaining('Agendamento remarcado'),
        expect.stringContaining('Agendamento cancelado'),
      ]);
    });

    it('queues one reminder per booking that is due, and drops it if the booking is cancelled', async () => {
      await drain();
      const day = freshDay();
      const due = (await book(asClient(), at(day, '10:00')).expect(201))
        .body as BookingResponse;
      const cancelled = (await book(asClient(), at(day, '12:00')).expect(201))
        .body as BookingResponse;
      await drain();
      // Both were made long ago and start within the reminder lead time (24 h).
      await test.dataSource.query(
        `UPDATE "booking" SET created_at = now() - interval '30 days',
                              scheduled_at = now() - interval '30 days',
                              starts_at = now() + (interval '1 hour' * (CASE WHEN id = $1 THEN 3 ELSE 5 END)),
                              ends_at = now() + (interval '1 hour' * (CASE WHEN id = $1 THEN 4 ELSE 6 END))
          WHERE id IN ($1, $2)`,
        [due.id, cancelled.id],
      );

      await notifications().enqueueReminders();
      await notifications().enqueueReminders();
      const queued = await test.dataSource.query<unknown[]>(
        `SELECT 1 FROM "notification" WHERE kind = 'booking_reminder' AND booking_id IN ($1, $2)`,
        [due.id, cancelled.id],
      );
      // The client only, once per booking: the tenant's one rule, 24 hours before.
      expect(queued).toHaveLength(2);

      await asOwner()
        .post(`${salon.path}/bookings/${cancelled.id}/cancel`)
        .expect(200);
      await notifications().dispatchPending(100);
      const reminders = test.mail.mails.filter((mail) =>
        mail.subject.startsWith('Lembrete'),
      );
      expect(reminders).toHaveLength(1);
      expect(reminders[0]!.to[0]!.address).toBe(client.user.email);
    });

    it('keeps a failed delivery in the trail and tries it again', async () => {
      await drain();
      const day = freshDay();
      const booking = (await book(asClient(), at(day, '10:00')).expect(201))
        .body as BookingResponse;
      const send = vi
        .spyOn(test.mail, 'send')
        .mockRejectedValue(new Error('provider down'));

      expect(await notifications().dispatchPending()).toEqual({
        sent: 0,
        failed: 2,
      });
      send.mockRestore();
      const failed = await test.dataSource.query<
        { status: string; last_error: string }[]
      >('SELECT status, last_error FROM "notification" WHERE booking_id = $1', [
        booking.id,
      ]);
      expect(failed).toEqual([
        {
          status: 'pending',
          last_error: expect.stringContaining('provider down'),
        },
        {
          status: 'pending',
          last_error: expect.stringContaining('provider down'),
        },
      ]);

      // Not retried before the back-off has passed.
      expect(await notifications().dispatchPending()).toEqual({
        sent: 0,
        failed: 0,
      });
      await test.dataSource.query(
        'UPDATE "notification" SET next_attempt_at = now() WHERE booking_id = $1',
        [booking.id],
      );
      expect(await notifications().dispatchPending()).toEqual({
        sent: 2,
        failed: 0,
      });
    });
  });
});
