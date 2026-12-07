import sharp from 'sharp';
import type { SessionResponse } from '../src/modules/auth/auth.schemas.js';
import type { OrderDatesResponse } from '../src/modules/availability/availability.schemas.js';
import type { BookingResponse } from '../src/modules/bookings/bookings.schemas.js';
import { BookingsService } from '../src/modules/bookings/bookings.service.js';
import type { DashboardSummaryResponse } from '../src/modules/dashboard/dashboard.schemas.js';
import type { ServiceResponse } from '../src/modules/services/services.schemas.js';
import {
  at,
  createTenant,
  createTestApp,
  dateAhead,
  signUp,
  type TenantFixture,
  type TestApp,
} from './support/app.js';

const CHECK_VIOLATION = '23514';
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

/**
 * RF06, RF19, RF20, RNF13: orders held by the day's capacity, requests for
 * a quote that hold nothing until accepted, and both under concurrency.
 */
describe('Orders and quotes (RF06, RF19, RF20, RNF13)', () => {
  let test: TestApp;
  let bakery: TenantFixture;
  let client: SessionResponse;
  let rival: SessionResponse;
  let brigadeiro: ServiceResponse;
  let cake: ServiceResponse;
  let slotQuote: ServiceResponse;
  let dayOffset = 6;
  /** Each test gets days of its own, far enough for the production time. */
  const freshDay = () => dateAhead((dayOffset += 1));

  const asOwner = () => test.api(bakery.owner.accessToken);
  const asClient = (session = client) => test.api(session.accessToken);
  const order = (
    session: SessionResponse | 'owner',
    serviceId: string,
    startsAt: string,
    extra: object = {},
  ) =>
    (session === 'owner' ? asOwner() : asClient(session)).post(
      `${bakery.path}/bookings`,
      { serviceId, startsAt, ...extra },
    );
  const setCapacity = (orderDailyCapacity: number | null) =>
    asOwner().patch(bakery.path, { orderDailyCapacity }).expect(200);
  const statusOf = async (id: string) =>
    (
      (await asOwner().get(`${bakery.path}/bookings/${id}`).expect(200))
        .body as BookingResponse
    ).status;

  beforeAll(async () => {
    test = await createTestApp();
    bakery = await createTenant(test, 'orders-bakery', {
      slotIntervalMinutes: 60,
    });
    client = await signUp(test, { name: 'Clara Client' });
    rival = await signUp(test, { name: 'Rita Rival' });
    // Open every day, 09:00 to 17:00: pickup times on the hour.
    await asOwner()
      .put(`${bakery.path}/business-hours`, {
        windows: EVERY_DAY.map((weekday) => ({
          weekday,
          start: '09:00',
          end: '17:00',
        })),
      })
      .expect(200);
    const create = async (body: object) =>
      (await asOwner().post(`${bakery.path}/services`, body).expect(201))
        .body as ServiceResponse;
    brigadeiro = await create({
      name: 'Cento de brigadeiro',
      schedulingMode: 'order',
      priceCents: 15000,
      productionTimeMinutes: 48 * 60,
    });
    cake = await create({
      name: 'Bolo decorado',
      schedulingMode: 'order',
      pricingType: 'quote',
      productionTimeMinutes: 72 * 60,
    });
    slotQuote = await create({
      name: 'Consultoria',
      pricingType: 'quote',
      durationMinutes: 60,
      resourceIds: [bakery.resource.id],
    });
  });
  afterAll(() => test.close());

  describe('orders with a fixed price', () => {
    it('confirms at an offered pickup time, with no end and no resource', async () => {
      const day = freshDay();
      const dates = (
        await asClient()
          .get(
            `${bakery.path}/order-dates?serviceId=${brigadeiro.id}&from=${day}&to=${day}`,
          )
          .expect(200)
      ).body as OrderDatesResponse;
      const pickup = dates.dates[0]!.pickupTimes[1]!;
      const booking = (
        await order(client, brigadeiro.id, pickup, {
          clientNotes: 'Metade com granulado colorido',
        }).expect(201)
      ).body as BookingResponse;
      expect(booking).toMatchObject({
        status: 'confirmed',
        mode: 'order',
        startsAt: pickup,
        endsAt: null,
        resource: null,
        priceCents: 15000,
        currency: 'BRL',
        clientNotes: 'Metade com granulado colorido',
        internalNotes: null,
      });
    });

    it('respects the production time for clients, but not for the staff', async () => {
      const tomorrow = at(dateAhead(1), '10:00');
      const early = await order(client, brigadeiro.id, tomorrow).expect(422);
      expect(early.body).toMatchObject({ code: 'booking.orderTooSoon' });
      await order('owner', brigadeiro.id, tomorrow).expect(201);
    });

    it('refuses a time off the grid, outside the hours or on a closed day', async () => {
      const day = freshDay();
      for (const time of ['10:30', '18:00', '08:00']) {
        const response = await order(
          client,
          brigadeiro.id,
          at(day, time),
        ).expect(409);
        expect(response.body).toMatchObject({
          code: 'booking.pickupUnavailable',
        });
      }
      await asOwner()
        .post(`${bakery.path}/business-hours/exceptions`, {
          type: 'block',
          startsAt: at(day, '00:00'),
          endsAt: at(day, '23:59'),
        })
        .expect(201);
      await order(client, brigadeiro.id, at(day, '10:00')).expect(409);
    });

    it('takes two orders for the same pickup time, and stops at the capacity', async () => {
      await setCapacity(2);
      const day = freshDay();
      await order(client, brigadeiro.id, at(day, '10:00')).expect(201);
      await order(rival, brigadeiro.id, at(day, '10:00')).expect(201);
      const full = await order(client, brigadeiro.id, at(day, '11:00')).expect(
        409,
      );
      expect(full.body).toMatchObject({ code: 'booking.dayFull' });
      await setCapacity(null);
    });

    it('revalidates capacity and production time on reschedule', async () => {
      await setCapacity(1);
      const [full, free] = [freshDay(), freshDay()];
      await order(rival, brigadeiro.id, at(full, '10:00')).expect(201);
      const mine = (
        await order(client, brigadeiro.id, at(free, '10:00')).expect(201)
      ).body as BookingResponse;
      const moveToFull = await asClient()
        .post(`${bakery.path}/bookings/${mine.id}/reschedule`, {
          startsAt: at(full, '11:00'),
        })
        .expect(409);
      expect(moveToFull.body).toMatchObject({ code: 'booking.dayFull' });
      // Moving within its own day does not count itself.
      await asClient()
        .post(`${bakery.path}/bookings/${mine.id}/reschedule`, {
          startsAt: at(free, '15:00'),
        })
        .expect(200);
      await asClient()
        .post(`${bakery.path}/bookings/${mine.id}/reschedule`, {
          startsAt: at(dateAhead(1), '10:00'),
        })
        .expect(422);
      await setCapacity(null);
    });
  });

  describe('concurrency (RNF13)', () => {
    it('lets exactly one of ten simultaneous orders take the last place of the day', async () => {
      await setCapacity(3);
      const day = freshDay();
      await order('owner', brigadeiro.id, at(day, '09:00')).expect(201);
      await order('owner', brigadeiro.id, at(day, '09:00')).expect(201);
      const clients = await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
          signUp(test, { name: `Racer ${index}` }),
        ),
      );
      const responses = await Promise.all(
        clients.map((racer) => order(racer, brigadeiro.id, at(day, '10:00'))),
      );
      const statuses = responses
        .map((response) => response.status)
        .sort((a, b) => a - b);
      expect(statuses).toEqual([201, ...Array<number>(9).fill(409)]);
      expect(
        responses
          .filter((response) => response.status === 409)
          .every(
            (response) =>
              (response.body as { code: string }).code === 'booking.dayFull',
          ),
      ).toBe(true);
      const [counted] = await test.dataSource.query<{ count: number }[]>(
        `SELECT count(*)::int AS "count" FROM "booking"
          WHERE "tenant_id" = $1 AND "mode" = 'order' AND "status" = 'confirmed'
            AND "starts_at" >= $2 AND "starts_at" < $3`,
        [bakery.tenant.id, at(day, '00:00'), at(day, '23:59')],
      );
      expect(counted?.count).toBe(3);
      await setCapacity(null);
    });

    it('lets exactly one of ten simultaneous bookings take a slot', async () => {
      const day = freshDay();
      const clients = await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
          signUp(test, { name: `Slot racer ${index}` }),
        ),
      );
      const responses = await Promise.all(
        clients.map((racer) =>
          asClient(racer).post(`${bakery.path}/bookings`, {
            serviceId: bakery.service.id,
            resourceId: bakery.resource.id,
            startsAt: at(day, '14:00'),
          }),
        ),
      );
      const statuses = responses
        .map((response) => response.status)
        .sort((a, b) => a - b);
      expect(statuses).toEqual([201, ...Array<number>(9).fill(409)]);
    });
  });

  describe('quotes (RF20)', () => {
    const request = async (startsAt: string, session = client) =>
      (await order(session, cake.id, startsAt).expect(201))
        .body as BookingResponse;
    const sendQuote = (id: string, body: object) =>
      asOwner().post(`${bakery.path}/bookings/${id}/quote`, body);
    const accept = (id: string, session = client) =>
      asClient(session).post(`${bakery.path}/bookings/${id}/quote/accept`);

    it('lets staff price a private draft for an existing customer and publish it explicitly', async () => {
      const day = freshDay();
      await setCapacity(1);
      await request(at(day, '15:00'));
      const draftPath = `${bakery.path}/bookings/quote-drafts`;
      const input = {
        serviceId: brigadeiro.id,
        clientId: client.user.id,
        startsAt: at(day, '15:00'),
        priceCents: 21000,
        internalNotes: 'Keep private',
      };
      await asClient().post(draftPath, input).expect(403);
      const draft = (await asOwner().post(draftPath, input).expect(201))
        .body as BookingResponse;
      expect(draft).toMatchObject({
        quoteDraft: true,
        status: 'quote_requested',
        priceCents: 21000,
      });
      const path = `${bakery.path}/bookings/${draft.id}`;
      await asClient().get(path).expect(404);
      await asClient().post(`${path}/cancel`).expect(404);
      const clientBookings = await asClient()
        .get(`${bakery.path}/bookings`)
        .expect(200);
      expect(
        (clientBookings.body as BookingResponse[]).some(
          ({ id }) => id === draft.id,
        ),
      ).toBe(false);

      const notifications = () =>
        test.dataSource.query<{ kind: string }[]>(
          'SELECT "kind" FROM "notification" WHERE "booking_id" = $1',
          [draft.id],
        );
      expect(await notifications()).toEqual([]);
      await order(rival, brigadeiro.id, input.startsAt).expect(201);
      const sent = await sendQuote(draft.id, { priceCents: 21000 }).expect(200);
      expect(sent.body).toMatchObject({
        quoteDraft: false,
        status: 'quote_sent',
      });
      const visible = await asClient().get(path).expect(200);
      expect(visible.body).toMatchObject({
        status: 'quote_sent',
        priceCents: 21000,
        internalNotes: null,
      });
      expect(await notifications()).toEqual([{ kind: 'booking_quote_sent' }]);
      await accept(draft.id).expect(409);
      await setCapacity(null);
    });

    it('discards an unsent draft without notifying or exposing it to the customer', async () => {
      const time = at(freshDay(), '14:00');
      await request(time);
      const draft = (
        await asOwner()
          .post(`${bakery.path}/bookings/quote-drafts`, {
            serviceId: cake.id,
            clientId: client.user.id,
            startsAt: time,
          })
          .expect(201)
      ).body as BookingResponse;
      const path = `${bakery.path}/bookings/${draft.id}`;
      try {
        await asOwner().post(`${path}/decline`, {}).expect(200);
        await asClient().get(path).expect(404);
        expect(
          await test.dataSource.query(
            'SELECT 1 FROM "notification" WHERE "booking_id" = $1',
            [draft.id],
          ),
        ).toEqual([]);
      } finally {
        await test.dataSource.query('DELETE FROM "booking" WHERE "id" = $1', [
          draft.id,
        ]);
      }
    });

    it('compresses quote references, protects access and updates them atomically', async () => {
      const requested = await request(at(freshDay(), '15:00'));
      const path = `${bakery.path}/bookings/${requested.id}/quote`;
      const png = await sharp({
        create: { width: 1800, height: 20, channels: 3, background: '#d62228' },
      })
        .png()
        .toBuffer();
      const upload = (priceCents: number) =>
        asOwner().post(path).field('quote', JSON.stringify({ priceCents }));
      const initial = await upload(28000)
        .attach('images', png, 'reference.png')
        .attach('images', png, 'second.png')
        .expect(200);
      expect(initial.body).toMatchObject({
        priceCents: 28000,
        quote: { imageCount: 2 },
      });

      const image = await asClient().get(`${path}/images/1`).expect(200);
      expect(image.headers['content-type']).toContain('image/webp');
      expect(image.headers['cache-control']).toBe('private, no-store');
      expect(await sharp(image.body as Buffer).metadata()).toMatchObject({
        width: 1600,
        format: 'webp',
      });
      await asClient(rival).get(`${path}/images/1`).expect(404);
      await asClient().get(`${path}/images/3`).expect(404);

      await upload(90000)
        .attach('images', png, 'third.png')
        .attach('images', png, 'fourth.png')
        .expect(422);
      await upload(90000)
        .attach('images', Buffer.from('not an image'), 'fake.png')
        .expect(422);
      const unchanged = await asClient()
        .get(`${bakery.path}/bookings/${requested.id}`)
        .expect(200);
      expect(unchanged.body).toMatchObject({
        priceCents: 28000,
        quote: { imageCount: 2 },
      });

      const append = await upload(29500)
        .attach('images', png, 'third.png')
        .expect(200);
      expect(append.body).toMatchObject({ quote: { imageCount: 3 } });
      const resent = await sendQuote(requested.id, {
        priceCents: 30000,
      }).expect(200);
      expect(resent.body).toMatchObject({ quote: { imageCount: 3 } });
      const cleared = await sendQuote(requested.id, {
        priceCents: 30000,
        replaceImages: true,
      }).expect(200);
      expect(cleared.body).toMatchObject({ quote: { imageCount: 0 } });
      await asClient().get(`${path}/images/1`).expect(404);
    });

    it('requests, quotes, quotes again and accepts', async () => {
      const day = freshDay();
      const requested = await request(at(day, '15:00'));
      expect(requested).toMatchObject({
        status: 'quote_requested',
        mode: 'order',
        priceCents: null,
        quote: null,
      });

      const sent = (
        await sendQuote(requested.id, {
          priceCents: 28000,
          message: 'Bolo de dois andares',
          validityDays: 3,
        }).expect(200)
      ).body as BookingResponse;
      expect(sent).toMatchObject({
        status: 'quote_sent',
        priceCents: 28000,
        quote: { message: 'Bolo de dois andares' },
      });
      const validity =
        Date.parse(sent.quote!.expiresAt!) - Date.parse(sent.quote!.quotedAt!);
      expect(validity).toBe(3 * 86_400_000);

      const resent = (
        await sendQuote(requested.id, {
          priceCents: 30000,
          startsAt: at(day, '16:00'),
        }).expect(200)
      ).body as BookingResponse;
      expect(resent).toMatchObject({
        status: 'quote_sent',
        priceCents: 30000,
        startsAt: at(day, '16:00'),
        quote: { message: null },
      });
      // The tenant's default validity: 7 days.
      expect(
        Date.parse(resent.quote!.expiresAt!) -
          Date.parse(resent.quote!.quotedAt!),
      ).toBe(7 * 86_400_000);

      const accepted = (await accept(requested.id).expect(200))
        .body as BookingResponse;
      expect(accepted).toMatchObject({
        status: 'confirmed',
        priceCents: 30000,
      });
    });

    it('does not hold the day: a full day refuses the acceptance, a new date fixes it', async () => {
      await setCapacity(1);
      const [busy, other] = [freshDay(), freshDay()];
      const requested = await request(at(busy, '10:00'));
      await order(rival, brigadeiro.id, at(busy, '11:00')).expect(201);
      await sendQuote(requested.id, { priceCents: 20000 }).expect(200);

      const conflict = await accept(requested.id).expect(409);
      expect(conflict.body).toMatchObject({ code: 'booking.dayFull' });
      expect(await statusOf(requested.id)).toBe('quote_sent');

      await sendQuote(requested.id, {
        priceCents: 20000,
        startsAt: at(other, '10:00'),
      }).expect(200);
      await accept(requested.id).expect(200);
      await setCapacity(null);
    });

    it('does not hold a slot: someone else can take it before the acceptance', async () => {
      const day = freshDay();
      const requested = (
        await order(client, slotQuote.id, at(day, '10:00'), {
          resourceId: bakery.resource.id,
        }).expect(201)
      ).body as BookingResponse;
      expect(requested).toMatchObject({
        status: 'quote_requested',
        mode: 'slot',
      });
      await asClient(rival)
        .post(`${bakery.path}/bookings`, {
          serviceId: bakery.service.id,
          resourceId: bakery.resource.id,
          startsAt: at(day, '10:00'),
        })
        .expect(201);
      const sent = (
        await sendQuote(requested.id, { priceCents: 9000 }).expect(200)
      ).body as BookingResponse;
      // Quoting without a new time leaves the slot as it was requested.
      expect(sent).toMatchObject({
        mode: 'slot',
        startsAt: requested.startsAt,
        endsAt: requested.endsAt,
        resource: { id: bakery.resource.id },
      });
      const conflict = await accept(requested.id).expect(409);
      expect(conflict.body).toMatchObject({ code: 'booking.slotUnavailable' });
    });

    it('is declined by the client, or by the staff before a quote', async () => {
      const byClient = await request(at(freshDay(), '10:00'));
      await sendQuote(byClient.id, { priceCents: 1000 }).expect(200);
      const declined = (
        await asClient()
          .post(`${bakery.path}/bookings/${byClient.id}/quote/decline`)
          .expect(200)
      ).body as BookingResponse;
      expect(declined.status).toBe('declined');
      await accept(byClient.id).expect(409);

      const byStaff = await request(at(freshDay(), '10:00'));
      const turnedDown = (
        await asOwner()
          .post(`${bakery.path}/bookings/${byStaff.id}/decline`, {
            message: 'Sem agenda neste mês',
          })
          .expect(200)
      ).body as BookingResponse;
      expect(turnedDown).toMatchObject({
        status: 'declined',
        quote: { message: 'Sem agenda neste mês', quotedAt: null },
      });
      await asOwner()
        .post(`${bakery.path}/bookings/${byStaff.id}/decline`, {})
        .expect(409);
    });

    it('expires when nobody answers in time', async () => {
      const requested = await request(at(freshDay(), '10:00'));
      await sendQuote(requested.id, {
        priceCents: 1000,
        validityDays: 1,
      }).expect(200);
      // Past its expiry but before the task runs: accepting already fails.
      await test.dataSource.query(
        `UPDATE "booking" SET "quote_expires_at" = now() - interval '1 minute' WHERE "id" = $1`,
        [requested.id],
      );
      const late = await accept(requested.id).expect(409);
      expect(late.body).toMatchObject({ code: 'booking.quoteExpired' });

      const expired = await test.app.get(BookingsService).expireQuotes();
      expect(expired).toBeGreaterThanOrEqual(1);
      expect(await statusOf(requested.id)).toBe('expired');
      expect(await test.app.get(BookingsService).expireQuotes()).toBe(0);
    });

    it('can be withdrawn by the client at any point before the answer', async () => {
      const requested = await request(at(freshDay(), '10:00'));
      const cancelled = (
        await asClient()
          .post(`${bakery.path}/bookings/${requested.id}/cancel`)
          .expect(200)
      ).body as BookingResponse;
      expect(cancelled.status).toBe('cancelled');
    });

    it('is answered only by the right people', async () => {
      const requested = await request(at(freshDay(), '10:00'));
      await asClient()
        .post(`${bakery.path}/bookings/${requested.id}/quote`, {
          priceCents: 1,
        })
        .expect(403);
      await sendQuote(requested.id, { priceCents: 1000 }).expect(200);
      // Another client, and even the staff, cannot accept for the client.
      await accept(requested.id, rival).expect(404);
      await asOwner()
        .post(`${bakery.path}/bookings/${requested.id}/quote/accept`)
        .expect(404);
    });
  });

  describe('day summary (RF11)', () => {
    it('counts orders due and pending quotes, and tolerates bookings without a resource', async () => {
      const day = freshDay();
      await order(client, brigadeiro.id, at(day, '10:00')).expect(201);
      await order(rival, brigadeiro.id, at(day, '12:00')).expect(201);
      const summary = (
        await asOwner()
          .get(`${bakery.path}/dashboard/summary?date=${day}&narrative=false`)
          .expect(200)
      ).body as DashboardSummaryResponse;
      expect(summary.stats.ordersDue).toBe(2);
      expect(summary.stats.totalBookings).toBe(2);
      const [row] = await test.dataSource.query<{ pending: number }[]>(
        `SELECT count(*)::int AS "pending" FROM "booking"
          WHERE "tenant_id" = $1 AND "status" IN ('quote_requested', 'quote_sent')`,
        [bakery.tenant.id],
      );
      expect(summary.stats.pendingQuotes).toBe(row?.pending);
      expect(row?.pending).toBeGreaterThan(0);
    });
  });

  describe('database checks', () => {
    const insert = (columns: string, values: string, parameters: unknown[]) =>
      test.dataSource.query(
        `INSERT INTO "booking" ("tenant_id", "service_id", "client_id", "currency", ${columns})
         VALUES ($1, $2, $3, 'BRL', ${values})`,
        [bakery.tenant.id, brigadeiro.id, bakery.owner.user.id, ...parameters],
      );
    const expectCheckViolation = (work: Promise<unknown>) =>
      expect(work).rejects.toMatchObject({
        driverError: { code: CHECK_VIOLATION },
      });

    it('refuse a confirmed booking without a price', async () => {
      await expectCheckViolation(
        insert('"starts_at", "mode"', `$4, 'order'`, [at(freshDay(), '10:00')]),
      );
    });

    it('refuse a slot without a resource, and an order with an end', async () => {
      const day = freshDay();
      await expectCheckViolation(
        insert(
          '"starts_at", "ends_at", "mode", "price_cents"',
          `$4, $5, 'slot', 100`,
          [at(day, '10:00'), at(day, '11:00')],
        ),
      );
      await expectCheckViolation(
        insert(
          '"starts_at", "ends_at", "mode", "price_cents"',
          `$4, $5, 'order', 100`,
          [at(day, '10:00'), at(day, '11:00')],
        ),
      );
    });

    it('let two confirmed orders share a pickup time', async () => {
      const startsAt = at(freshDay(), '10:00');
      for (let index = 0; index < 2; index += 1) {
        await insert('"starts_at", "mode", "price_cents"', `$4, 'order', 100`, [
          startsAt,
        ]);
      }
    });
  });
});
