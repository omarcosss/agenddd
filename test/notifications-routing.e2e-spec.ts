import type { SessionResponse } from '../src/modules/auth/auth.schemas.js';
import type { BookingResponse } from '../src/modules/bookings/bookings.schemas.js';
import { BookingsService } from '../src/modules/bookings/bookings.service.js';
import type {
  DestinationResponse,
  NotificationSettingsResponse,
  ReminderRuleResponse,
} from '../src/modules/notifications/notification-settings.schemas.js';
import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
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

const MINUTE = 60_000;
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

interface TrailRow {
  kind: string;
  audience: string;
  channel: string;
  status: string;
  recipient_address: string | null;
  last_error: string | null;
}

/** RF08, RF17, RF18, RNF12: who hears about what, by which channel, and when reminders go out. */
describe('Notification routing and reminders (RF08, RF17, RF18, RNF12)', () => {
  let test: TestApp;
  let clinic: TenantFixture;
  let other: TenantFixture;
  let client: SessionResponse;
  let dayOffset = 8;
  const freshDay = () => dateAhead((dayOffset += 1));

  const notifications = () => test.app.get(NotificationsService);
  const asOwner = () => test.api(clinic.owner.accessToken);
  const book = (startsAt: string, session = client) =>
    test.api(session.accessToken).post(`${clinic.path}/bookings`, {
      serviceId: clinic.service.id,
      resourceId: clinic.resource.id,
      startsAt,
    });
  const trailOf = (bookingId: string) =>
    test.dataSource.query<TrailRow[]>(
      `SELECT "kind", "audience", "channel", "status", "recipient_address", "last_error"
         FROM "notification" WHERE "booking_id" = $1 ORDER BY "created_at", "audience", "recipient_address"`,
      [bookingId],
    );
  const drain = async () => {
    while ((await notifications().dispatchPending(100)).sent > 0) {
      // until nothing is left
    }
    test.mail.clear();
    test.sms.clear();
  };
  const setPriority = (clientChannelPriority: string[]) =>
    asOwner()
      .put(`${clinic.path}/notification-settings`, { clientChannelPriority })
      .expect(200);

  beforeAll(async () => {
    test = await createTestApp();
    clinic = await createTenant(test, 'routing-clinic');
    other = await createTenant(test, 'routing-other');
    client = await signUp(test, { name: 'Clara Client' });
  });
  afterAll(() => test.close());

  describe('settings', () => {
    it('a new tenant starts with the owner as destination and a reminder a day before', async () => {
      const destinations = (
        await asOwner()
          .get(`${clinic.path}/notification-destinations`)
          .expect(200)
      ).body as DestinationResponse[];
      expect(destinations).toEqual([
        {
          id: expect.any(String),
          channel: 'email',
          address: clinic.owner.user.email,
          label: 'Owner of routing-clinic',
          active: true,
        },
      ]);
      const rules = (
        await asOwner().get(`${clinic.path}/reminder-rules`).expect(200)
      ).body as ReminderRuleResponse[];
      expect(rules).toEqual([
        { id: expect.any(String), offsetMinutes: 1440, active: true },
      ]);
      const settings = (
        await asOwner().get(`${clinic.path}/notification-settings`).expect(200)
      ).body as NotificationSettingsResponse;
      expect(settings).toEqual({ clientChannelPriority: ['email', 'sms'] });
    });

    it('normalizes and validates destinations', async () => {
      const email = (
        await asOwner()
          .post(`${clinic.path}/notification-destinations`, {
            channel: 'email',
            address: ' Recepcao@Clinic.TEST ',
            label: 'Recepção',
          })
          .expect(201)
      ).body as DestinationResponse;
      expect(email.address).toBe('recepcao@clinic.test');
      const sms = (
        await asOwner()
          .post(`${clinic.path}/notification-destinations`, {
            channel: 'sms',
            address: '(82) 98888-0001',
          })
          .expect(201)
      ).body as DestinationResponse;
      expect(sms).toMatchObject({ address: '+5582988880001', label: null });

      await asOwner()
        .post(`${clinic.path}/notification-destinations`, {
          channel: 'sms',
          address: 'recepcao@clinic.test',
        })
        .expect(400);
      const taken = await asOwner()
        .post(`${clinic.path}/notification-destinations`, {
          channel: 'email',
          address: 'RECEPCAO@clinic.test',
        })
        .expect(409);
      expect(taken.body).toMatchObject({ code: 'destination.taken' });
    });

    it('keeps at most three active reminders, from one hour to seven days', async () => {
      const create = (offsetMinutes: number, active?: boolean) =>
        asOwner().post(`${clinic.path}/reminder-rules`, {
          offsetMinutes,
          active,
        });
      const twoHours = (await create(120).expect(201))
        .body as ReminderRuleResponse;
      await create(2880).expect(201);
      const tooMany = await create(60).expect(422);
      expect(tooMany.body).toMatchObject({ code: 'reminder.tooMany' });
      // Inactive rules do not count, until they are turned on.
      const idle = (await create(60, false).expect(201))
        .body as ReminderRuleResponse;
      await asOwner()
        .patch(`${clinic.path}/reminder-rules/${idle.id}`, { active: true })
        .expect(422);
      await create(30).expect(400);
      await create(10081).expect(400);
      const taken = await create(120, false).expect(409);
      expect(taken.body).toMatchObject({ code: 'reminder.taken' });
      // Back to the default for the tests below.
      await asOwner()
        .delete(`${clinic.path}/reminder-rules/${twoHours.id}`)
        .expect(204);
      await asOwner()
        .delete(`${clinic.path}/reminder-rules/${idle.id}`)
        .expect(204);
      const rules = (
        await asOwner().get(`${clinic.path}/reminder-rules`).expect(200)
      ).body as ReminderRuleResponse[];
      for (const rule of rules.filter((rule) => rule.offsetMinutes !== 1440)) {
        await asOwner()
          .delete(`${clinic.path}/reminder-rules/${rule.id}`)
          .expect(204);
      }
    });

    it('takes a channel order without repetitions', async () => {
      await asOwner()
        .put(`${clinic.path}/notification-settings`, {
          clientChannelPriority: ['sms', 'sms'],
        })
        .expect(400);
      await asOwner()
        .put(`${clinic.path}/notification-settings`, {
          clientChannelPriority: [],
        })
        .expect(400);
      await setPriority(['sms', 'email']);
      await setPriority(['email', 'sms']);
    });

    it('belong to the tenant and to its owner', async () => {
      await test
        .api(client.accessToken)
        .get(`${clinic.path}/notification-destinations`)
        .expect(403);
      await test
        .api(other.owner.accessToken)
        .post(`${clinic.path}/reminder-rules`, { offsetMinutes: 600 })
        .expect(403);
      const [rule] = (
        await asOwner().get(`${clinic.path}/reminder-rules`).expect(200)
      ).body as ReminderRuleResponse[];
      await test
        .api(other.owner.accessToken)
        .patch(`${other.path}/reminder-rules/${rule!.id}`, { active: false })
        .expect(404);
    });
  });

  describe('recipients and channels', () => {
    it('confirms to the client and to every active destination, each by its channel', async () => {
      await drain();
      const booking = (await book(at(freshDay(), '10:00')).expect(201))
        .body as BookingResponse;
      await notifications().dispatchPending(100);

      const mailTo = test.mail.mails.flatMap((mail) =>
        mail.to.map((to) => to.address),
      );
      expect(mailTo.sort((a, b) => a.localeCompare(b))).toEqual(
        [
          client.user.email!,
          clinic.owner.user.email!,
          'recepcao@clinic.test',
        ].sort((a, b) => a.localeCompare(b)),
      );
      expect(test.sms.sent).toEqual([
        { to: '+5582988880001', body: expect.stringContaining('Clara Client') },
      ]);
      const trail = await trailOf(booking.id);
      expect(
        trail.map((row) => [row.audience, row.channel, row.status]),
      ).toEqual(
        expect.arrayContaining([
          ['client', 'email', 'sent'],
          ['establishment', 'email', 'sent'],
          ['establishment', 'email', 'sent'],
          ['establishment', 'sms', 'sent'],
        ]),
      );
      expect(trail).toHaveLength(4);
    });

    it('stops sending to a destination that is turned off', async () => {
      const destinations = (
        await asOwner()
          .get(`${clinic.path}/notification-destinations`)
          .expect(200)
      ).body as DestinationResponse[];
      for (const destination of destinations.filter(
        (d) => d.channel === 'sms',
      )) {
        await asOwner()
          .patch(`${clinic.path}/notification-destinations/${destination.id}`, {
            active: false,
          })
          .expect(200);
      }
      const booking = (await book(at(freshDay(), '11:00')).expect(201))
        .body as BookingResponse;
      const trail = await trailOf(booking.id);
      expect(trail.some((row) => row.channel === 'sms')).toBe(false);
    });

    it('records a client the order cannot reach as skipped, with no_contact', async () => {
      await setPriority(['sms']);
      // Clara signed up by e-mail and has no phone.
      const booking = (await book(at(freshDay(), '10:00')).expect(201))
        .body as BookingResponse;
      const [clientRow] = (await trailOf(booking.id)).filter(
        (row) => row.audience === 'client',
      );
      expect(clientRow).toMatchObject({
        status: 'skipped',
        last_error: 'no_contact',
      });
      await setPriority(['email', 'sms']);
    });

    it('falls back to the next channel when one fails', async () => {
      await drain();
      const withPhone = await signUp(test, { name: 'Paula Phone' });
      await test.dataSource.query(
        `UPDATE "user" SET "phone" = '+5582977770002' WHERE "id" = $1`,
        [withPhone.user.id],
      );

      // WhatsApp has no adapter: it fails clearly and e-mail takes over.
      await setPriority(['whatsapp', 'email']);
      const first = (await book(at(freshDay(), '10:00'), withPhone).expect(201))
        .body as BookingResponse;
      await notifications().dispatchPending(100);
      const [viaEmail] = (await trailOf(first.id)).filter(
        (row) => row.audience === 'client',
      );
      expect(viaEmail).toMatchObject({
        channel: 'email',
        status: 'sent',
        recipient_address: withPhone.user.email,
        last_error: expect.stringContaining('whatsapp'),
      });

      // An SMS provider failure goes to e-mail as well.
      await setPriority(['sms', 'email']);
      test.sms.failNext();
      const second = (
        await book(at(freshDay(), '10:00'), withPhone).expect(201)
      ).body as BookingResponse;
      await notifications().dispatchPending(100);
      const [afterSms] = (await trailOf(second.id)).filter(
        (row) => row.audience === 'client',
      );
      expect(afterSms).toMatchObject({ channel: 'email', status: 'sent' });

      // With SMS working, SMS it is.
      const third = (await book(at(freshDay(), '10:00'), withPhone).expect(201))
        .body as BookingResponse;
      await notifications().dispatchPending(100);
      const [viaSms] = (await trailOf(third.id)).filter(
        (row) => row.audience === 'client',
      );
      expect(viaSms).toMatchObject({
        channel: 'sms',
        status: 'sent',
        recipient_address: '+5582977770002',
      });
      await setPriority(['email', 'sms']);
    });
  });

  describe('events and audiences', () => {
    let quoteService: ServiceResponse;
    const audiencesOf = async (bookingId: string, kind: string) =>
      (await trailOf(bookingId))
        .filter((row) => row.kind === kind)
        .map((row) => row.audience)
        .sort((a, b) => a.localeCompare(b));
    const request = async () =>
      (
        await test
          .api(client.accessToken)
          .post(`${clinic.path}/bookings`, {
            serviceId: quoteService.id,
            resourceId: clinic.resource.id,
            startsAt: at(freshDay(), '10:00'),
          })
          .expect(201)
      ).body as BookingResponse;
    const quote = (id: string) =>
      asOwner()
        .post(`${clinic.path}/bookings/${id}/quote`, { priceCents: 5000 })
        .expect(200);

    beforeAll(async () => {
      quoteService = (
        await asOwner()
          .post(`${clinic.path}/services`, {
            name: 'Avaliação',
            pricingType: 'quote',
            durationMinutes: 60,
            resourceIds: [clinic.resource.id],
          })
          .expect(201)
      ).body as ServiceResponse;
      // One e-mail destination keeps the counts simple.
      const destinations = (
        await asOwner()
          .get(`${clinic.path}/notification-destinations`)
          .expect(200)
      ).body as DestinationResponse[];
      for (const destination of destinations.filter(
        (d) => d.address !== clinic.owner.user.email,
      )) {
        await asOwner()
          .delete(`${clinic.path}/notification-destinations/${destination.id}`)
          .expect(204);
      }
    });

    it('a request reaches both; a quote only the client', async () => {
      const booking = await request();
      expect(await audiencesOf(booking.id, 'booking_quote_requested')).toEqual([
        'client',
        'establishment',
      ]);
      await quote(booking.id);
      expect(await audiencesOf(booking.id, 'booking_quote_sent')).toEqual([
        'client',
      ]);
    });

    it('a decline reaches whoever did not decline', async () => {
      const byClient = await request();
      await quote(byClient.id);
      await test
        .api(client.accessToken)
        .post(`${clinic.path}/bookings/${byClient.id}/quote/decline`)
        .expect(200);
      expect(await audiencesOf(byClient.id, 'booking_quote_declined')).toEqual([
        'establishment',
      ]);

      const byStaff = await request();
      await asOwner()
        .post(`${clinic.path}/bookings/${byStaff.id}/decline`, {})
        .expect(200);
      expect(await audiencesOf(byStaff.id, 'booking_quote_declined')).toEqual([
        'client',
      ]);
    });

    it('an expired quote reaches both, and a quote can be sent again', async () => {
      const booking = await request();
      await quote(booking.id);
      await quote(booking.id);
      expect(await audiencesOf(booking.id, 'booking_quote_sent')).toEqual([
        'client',
        'client',
      ]);
      await test.dataSource.query(
        `UPDATE "booking" SET "quote_expires_at" = now() - interval '1 minute' WHERE "id" = $1`,
        [booking.id],
      );
      await test.app.get(BookingsService).expireQuotes();
      expect(await audiencesOf(booking.id, 'booking_quote_expired')).toEqual([
        'client',
        'establishment',
      ]);
    });

    it('a sent quote tells the client its price and validity', async () => {
      await drain();
      const booking = await request();
      await quote(booking.id);
      await notifications().dispatchPending(100);
      const mail = test.mail.mails.find((sent) =>
        sent.subject.startsWith('Seu orçamento'),
      );
      expect(mail?.html).toContain('R$');
      expect(mail?.html).toContain('Válido até');
    });
  });

  describe('reminders (RF17, RNF12), with a controlled clock', () => {
    const remindersOf = (bookingId: string) =>
      test.dataSource.query<
        {
          dedupe_key: string;
          audience: string;
          reminder_rule_id: string | null;
        }[]
      >(
        `SELECT "dedupe_key", "audience", "reminder_rule_id" FROM "notification"
          WHERE "booking_id" = $1 AND "kind" = 'booking_reminder' ORDER BY "created_at"`,
        [bookingId],
      );
    const remindAt = (instant: number) =>
      notifications().enqueueReminders(new Date(instant));

    it('queues each rule once, at its moment, for the client only', async () => {
      const twoHours = (
        await asOwner()
          .post(`${clinic.path}/reminder-rules`, { offsetMinutes: 120 })
          .expect(201)
      ).body as ReminderRuleResponse;
      const startsAt = at(freshDay(), '10:00');
      const start = Date.parse(startsAt);
      const booking = (await book(startsAt).expect(201))
        .body as BookingResponse;

      await remindAt(start - 1441 * MINUTE);
      expect(await remindersOf(booking.id)).toHaveLength(0);
      await remindAt(start - 1439 * MINUTE);
      await remindAt(start - 1000 * MINUTE);
      const first = await remindersOf(booking.id);
      expect(first).toHaveLength(1);
      expect(first[0]).toMatchObject({
        audience: 'client',
        dedupe_key: `reminder:${booking.id}:1440:${start / 1000}`,
      });

      await remindAt(start - 119 * MINUTE);
      await remindAt(start - 60 * MINUTE);
      const both = await remindersOf(booking.id);
      expect(both.map((row) => row.dedupe_key)).toEqual([
        `reminder:${booking.id}:1440:${start / 1000}`,
        `reminder:${booking.id}:120:${start / 1000}`,
      ]);
      expect(both[1]!.reminder_rule_id).toBe(twoHours.id);
      await asOwner()
        .delete(`${clinic.path}/reminder-rules/${twoHours.id}`)
        .expect(204);
    });

    it('never sends a reminder late', async () => {
      const startsAt = at(freshDay(), '10:00');
      const start = Date.parse(startsAt);
      const booking = (await book(startsAt).expect(201))
        .body as BookingResponse;
      // As if it had been booked an hour before it starts.
      await test.dataSource.query(
        `UPDATE "booking" SET "scheduled_at" = $2 WHERE "id" = $1`,
        [booking.id, new Date(start - 60 * MINUTE)],
      );
      await remindAt(start - 30 * MINUTE);
      expect(await remindersOf(booking.id)).toHaveLength(0);
    });

    it('a moved booking is reminded at its new time, never at the old one', async () => {
      await drain();
      const oldStart = at(freshDay(), '10:00');
      const newDay = freshDay();
      const newStart = at(newDay, '15:00');
      const booking = (await book(oldStart).expect(201))
        .body as BookingResponse;

      // Queued for the old time, then moved before it was sent.
      await remindAt(Date.parse(oldStart) - 1439 * MINUTE);
      expect(await remindersOf(booking.id)).toHaveLength(1);
      await test
        .api(client.accessToken)
        .post(`${clinic.path}/bookings/${booking.id}/reschedule`, {
          startsAt: newStart,
        })
        .expect(200);
      await notifications().dispatchPending(100);
      expect(
        test.mail.mails.filter((mail) => mail.subject.startsWith('Lembrete')),
      ).toHaveLength(0);

      await remindAt(Date.parse(oldStart) - 1439 * MINUTE);
      expect(await remindersOf(booking.id)).toHaveLength(0);
      await remindAt(Date.parse(newStart) - 1439 * MINUTE);
      const [reminder] = await remindersOf(booking.id);
      expect(reminder?.dedupe_key).toBe(
        `reminder:${booking.id}:1440:${Date.parse(newStart) / 1000}`,
      );
      await notifications().dispatchPending(100);
      expect(
        test.mail.mails.filter((mail) => mail.subject.startsWith('Lembrete')),
      ).toHaveLength(1);
    });

    it('a changed rule applies to bookings it has not reached', async () => {
      const startsAt = at(freshDay(), '10:00');
      const start = Date.parse(startsAt);
      const booking = (await book(startsAt).expect(201))
        .body as BookingResponse;
      const [rule] = (
        await asOwner().get(`${clinic.path}/reminder-rules`).expect(200)
      ).body as ReminderRuleResponse[];
      await asOwner()
        .patch(`${clinic.path}/reminder-rules/${rule!.id}`, {
          offsetMinutes: 2880,
        })
        .expect(200);
      await remindAt(start - 2879 * MINUTE);
      expect(
        (await remindersOf(booking.id)).map((row) => row.dedupe_key),
      ).toEqual([`reminder:${booking.id}:2880:${start / 1000}`]);
      await asOwner()
        .patch(`${clinic.path}/reminder-rules/${rule!.id}`, {
          offsetMinutes: 1440,
        })
        .expect(200);
    });

    it('reminds orders before their pickup time', async () => {
      await asOwner()
        .put(`${clinic.path}/business-hours`, {
          windows: EVERY_DAY.map((weekday) => ({
            weekday,
            start: '09:00',
            end: '17:00',
          })),
        })
        .expect(200);
      const cake = (
        await asOwner()
          .post(`${clinic.path}/services`, {
            name: 'Bolo',
            schedulingMode: 'order',
            priceCents: 9000,
            productionTimeMinutes: 1440,
          })
          .expect(201)
      ).body as ServiceResponse;
      const pickup = at(freshDay(), '14:00');
      const order = (
        await test
          .api(client.accessToken)
          .post(`${clinic.path}/bookings`, {
            serviceId: cake.id,
            startsAt: pickup,
          })
          .expect(201)
      ).body as BookingResponse;
      await remindAt(Date.parse(pickup) - 1439 * MINUTE);
      expect(await remindersOf(order.id)).toHaveLength(1);
    });
  });
});
