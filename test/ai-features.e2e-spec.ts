import type { AiTextProvider } from '../src/modules/ai/ai-text-provider.js';
import type { SessionResponse } from '../src/modules/auth/auth.schemas.js';
import type { DashboardSummaryResponse } from '../src/modules/dashboard/dashboard.schemas.js';
import type { NotificationTemplateResponse } from '../src/modules/messaging/notification-templates.schemas.js';
import { NOTIFICATION_KINDS } from '../src/modules/notifications/notification.entity.js';
import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import type { ServiceHintsResponse } from '../src/modules/services/services.schemas.js';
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
import { revertThrough } from './support/migrations.js';

const template = (tag: string, kind: string = 'booking_confirmed') =>
  kind === 'booking_quote_sent'
    ? `${tag}: {cliente}, {servico} por {preco}, válido até {validade}.`
    : `${tag}: {cliente}, {servico} com {recurso} em {data} às {hora}.`;

describe('AI-assisted features, with the provider mocked', () => {
  let test: TestApp;
  let salon: TenantFixture;
  let other: TenantFixture;
  let client: SessionResponse;
  /** What the model answers next; a function so each test decides. */
  let answer: (
    request: Parameters<AiTextProvider['generateJson']>[0],
  ) => string;
  const generateJson = vi.fn<AiTextProvider['generateJson']>((request) => {
    try {
      return Promise.resolve(answer(request));
    } catch (error) {
      return Promise.reject(error as Error);
    }
  });

  const templates = (tag: string) =>
    JSON.stringify(
      Object.fromEntries(
        NOTIFICATION_KINDS.map((kind) => [kind, template(tag, kind)]),
      ),
    );
  const asOwner = () => test.api(salon.owner.accessToken);
  const listTemplates = async (fixture = salon) =>
    (
      await test
        .api(fixture.owner.accessToken)
        .get(`${fixture.path}/notification-templates`)
        .expect(200)
    ).body as NotificationTemplateResponse[];

  beforeAll(async () => {
    test = await createTestApp({ aiProvider: { name: 'mock', generateJson } });
    answer = () => templates('gerado');
    salon = await createTenant(test, 'ai-salon');
    other = await createTenant(test, 'ai-other');
    client = await signUp(test, { name: 'Clara Client', locale: 'pt-BR' });
  });
  afterAll(() => test.close());
  beforeEach(() => {
    // A returned function would be run by Vitest as a teardown.
    generateJson.mockClear();
  });

  describe('migration', () => {
    it('gives existing tenants the neutro tone and leaves custom messages off', async () => {
      // Back to before the tone of voice existed.
      await revertThrough(
        test.dataSource,
        'ToneOfVoiceAndTemplates1790000001000',
      );
      await test.dataSource.query(
        `INSERT INTO "tenant" ("name", "slug", "timezone", "currency", "default_locale")
         VALUES ('Before the migration', 'before-migration', 'America/Sao_Paulo', 'BRL', 'pt-BR')`,
      );
      await test.dataSource.runMigrations();

      const rows: {
        tone_of_voice: string;
        business_description: string | null;
        custom_messages_enabled: boolean;
      }[] = await test.dataSource.query(
        `SELECT "tone_of_voice", "business_description", "custom_messages_enabled"
           FROM "tenant" WHERE "slug" = 'before-migration'`,
      );
      expect(rows).toEqual([
        {
          tone_of_voice: 'neutro',
          business_description: null,
          custom_messages_enabled: false,
        },
      ]);
    });
  });

  describe('messages in the tone of the business', () => {
    it('a new tenant is neutro, with default messages and no call to the model', async () => {
      expect(salon.tenant).toMatchObject({
        toneOfVoice: 'neutro',
        businessDescription: null,
        customMessagesEnabled: false,
      });
      expect(generateJson).not.toHaveBeenCalled();
      const listed = await listTemplates();
      expect(listed).toHaveLength(NOTIFICATION_KINDS.length * 2);
      expect(listed.every((entry) => entry.source === 'default')).toBe(true);
    });

    it('saving the settings generates the templates; another tenant sees none of them', async () => {
      const response = await asOwner()
        .patch(salon.path, {
          toneOfVoice: 'descontraido_acolhedor',
          businessDescription: 'Estúdio de pilates',
          customMessagesEnabled: true,
        })
        .expect(200);
      expect(response.body as TenantWithRoleResponse).toMatchObject({
        toneOfVoice: 'descontraido_acolhedor',
        businessDescription: 'Estúdio de pilates',
        customMessagesEnabled: true,
      });
      expect(generateJson).toHaveBeenCalledTimes(2);
      expect(generateJson.mock.calls[0]![0].prompt).toContain(
        'Estúdio de pilates',
      );

      const listed = await listTemplates();
      expect(listed.every((entry) => entry.source === 'ai')).toBe(true);
      expect(listed[0]!.body).toBe(template('gerado'));
      expect(
        (await listTemplates(other)).every(
          (entry) => entry.source === 'default',
        ),
      ).toBe(true);
    });

    it('changing the tone replaces the generated templates', async () => {
      answer = () => templates('formal');
      await asOwner().patch(salon.path, { toneOfVoice: 'formal' }).expect(200);
      expect(generateJson).toHaveBeenCalledTimes(2);
      const listed = await listTemplates();
      expect(
        listed.every((entry) => entry.body === template('formal', entry.kind)),
      ).toBe(true);
    });

    it('a failing model never fails the save, and leaks nothing', async () => {
      answer = () => {
        throw new Error('GEMINI-INTERNAL-DETAIL');
      };
      const response = await asOwner()
        .patch(salon.path, { toneOfVoice: 'neutro' })
        .expect(200);
      expect(JSON.stringify(response.body)).not.toContain('GEMINI');
      expect(
        (await listTemplates()).every((entry) => entry.source === 'default'),
      ).toBe(true);

      answer = () => templates('neutro');
      const regenerated = await asOwner()
        .post(`${salon.path}/notification-templates/regenerate`)
        .expect(200);
      expect(
        (regenerated.body as NotificationTemplateResponse[]).every(
          (entry) => entry.source === 'ai',
        ),
      ).toBe(true);
    });

    it('the owner edits a template by hand and returns it to the default', async () => {
      const path = `${salon.path}/notification-templates/booking_confirmed/pt-BR`;
      const invalid = await asOwner()
        .put(path, { body: 'Olá, {cliente}!' })
        .expect(422);
      expect(invalid.body).toMatchObject({ code: 'template.missingVariables' });

      await asOwner()
        .put(path, { body: template('manual') })
        .expect(200);
      const find = async () =>
        (await listTemplates()).find(
          (entry) =>
            entry.kind === 'booking_confirmed' && entry.locale === 'pt-BR',
        );
      expect(await find()).toMatchObject({
        source: 'manual',
        body: template('manual'),
        generatedAt: null,
      });

      await asOwner()
        .delete(`${salon.path}/notification-templates/booking_cancelled/pt-BR`)
        .expect(204);
      expect(
        (await listTemplates()).find(
          (entry) =>
            entry.kind === 'booking_cancelled' && entry.locale === 'pt-BR',
        )?.source,
      ).toBe('default');
    });

    it('only the owner manages templates', async () => {
      await test
        .api(client.accessToken)
        .get(`${salon.path}/notification-templates`)
        .expect(403);
      await test
        .api(other.owner.accessToken)
        .post(`${salon.path}/notification-templates/regenerate`)
        .expect(403);
    });

    it('the e-mail to the client uses the stored template; staff and switched-off tenants get the default', async () => {
      const notifications = test.app.get(NotificationsService);
      const day = dateAhead(3);
      const send = async (time: string) => {
        test.mail.clear();
        await test
          .api(client.accessToken)
          .post(`${salon.path}/bookings`, {
            serviceId: salon.service.id,
            resourceId: salon.resource.id,
            startsAt: at(day, time),
          })
          .expect(201);
        await notifications.dispatchPending();
        const to = (email: string) =>
          test.mail.mails.find((mail) =>
            mail.to.some((recipient) => recipient.address === email),
          );
        return {
          toClient: to(client.user.email!)!,
          toOwner: to(salon.owner.user.email!)!,
        };
      };

      generateJson.mockClear();
      const custom = await send('09:00');
      // Sending reads what is stored: the model is not called.
      expect(generateJson).not.toHaveBeenCalled();
      expect(custom.toClient.html).toContain(
        `manual: Clara Client, ${salon.service.name} com ${salon.resource.name} em`,
      );
      expect(custom.toClient.html).toContain('09:00');
      expect(custom.toClient.html).not.toContain(
        'O agendamento abaixo está confirmado.',
      );
      expect(custom.toOwner.html).not.toContain('manual:');

      await asOwner()
        .patch(salon.path, { customMessagesEnabled: false })
        .expect(200);
      const standard = await send('11:00');
      expect(standard.toClient.html).toContain(
        'O agendamento abaixo está confirmado.',
      );
      expect(standard.toClient.html).not.toContain('manual:');
    });
  });

  describe('day summary', () => {
    const summaryOf = async (day: string, query = '') =>
      (
        await asOwner()
          .get(`${salon.path}/dashboard/summary?date=${day}${query}`)
          .expect(200)
      ).body as DashboardSummaryResponse;

    it('computes the figures without the model and narrates them with it', async () => {
      const day = dateAhead(3);
      answer = () => JSON.stringify({ summary: 'Hoje há 2 atendimentos.' });

      const figures = await summaryOf(day, '&narrative=false');
      expect(generateJson).not.toHaveBeenCalled();
      expect(figures.narrative).toBeNull();
      expect(figures.stats).toMatchObject({
        totalBookings: 2,
        cancellations: 0,
        // Two 60-minute bookings in a 10-hour day.
        occupancyPercent: 20,
      });
      expect(figures.stats.resources[0]).toMatchObject({
        resourceName: salon.resource.name,
        bookings: 2,
        occupancyPercent: 20,
        freeWindows: [
          { startsAt: at(day, '08:00'), endsAt: at(day, '09:00') },
          { startsAt: at(day, '10:00'), endsAt: at(day, '11:00') },
          { startsAt: at(day, '12:00'), endsAt: at(day, '18:00') },
        ],
      });

      const narrated = await summaryOf(day);
      expect(narrated.narrative).toBe('Hoje há 2 atendimentos.');
      expect(narrated.stats).toEqual(figures.stats);
      const sent = generateJson.mock.calls[0]![0];
      // Aggregates only: nobody's name or e-mail goes to the model.
      expect(sent.prompt).not.toMatch(/Clara|@|Owner of/);

      await summaryOf(day);
      expect(generateJson).toHaveBeenCalledTimes(1);
    });

    it('returns seven local planning days with booked and scheduled minutes without the model', async () => {
      const first = dateAhead(2);
      const result = await summaryOf(first, '&narrative=false&week=true');
      expect(result.stats.week?.map(({ date }) => date)).toEqual(
        Array.from({ length: 7 }, (_, index) => dateAhead(index + 2)),
      );
      expect(result.stats.week?.[1]).toMatchObject({
        bookedMinutes: 120,
        scheduledMinutes: 600,
        ordersDue: 0,
      });
      expect(result.stats.resources[0]?.scheduledMinutes).toBe(600);
      expect(generateJson).not.toHaveBeenCalled();
    });

    it('shows only the figures when the text cites a number that is not among them', async () => {
      const day = dateAhead(4);
      answer = () => JSON.stringify({ summary: 'Hoje há 12 atendimentos.' });
      const summary = await summaryOf(day);
      expect(summary.narrative).toBeNull();
      expect(summary.stats.totalBookings).toBe(0);
    });

    it('is recomputed after a booking of the day', async () => {
      const day = dateAhead(5);
      answer = () => JSON.stringify({ summary: 'Dia sem atendimentos.' });
      expect((await summaryOf(day)).narrative).toBe('Dia sem atendimentos.');

      await test
        .api(client.accessToken)
        .post(`${salon.path}/bookings`, {
          serviceId: salon.service.id,
          resourceId: salon.resource.id,
          startsAt: at(day, '10:00'),
        })
        .expect(201);
      answer = () => JSON.stringify({ summary: 'Agora há 1 atendimento.' });
      const after = await summaryOf(day);
      expect(after.stats.totalBookings).toBe(1);
      expect(after.narrative).toBe('Agora há 1 atendimento.');
    });

    it('is for staff only, and never another tenant’s', async () => {
      const day = dateAhead(3);
      await test
        .api(client.accessToken)
        .get(`${salon.path}/dashboard/summary?date=${day}`)
        .expect(403);
      const foreign = (
        await test
          .api(other.owner.accessToken)
          .get(`${other.path}/dashboard/summary?date=${day}&narrative=false`)
          .expect(200)
      ).body as DashboardSummaryResponse;
      expect(foreign.stats.totalBookings).toBe(0);
    });
  });

  describe('service hints', () => {
    const hintsFor = async (draft: object, locale = 'en') =>
      (
        await test
          .api(salon.owner.accessToken, locale)
          .post(`${salon.path}/services/hints`, draft)
          .expect(200)
      ).body as ServiceHintsResponse;

    it('flags a price far above the others and a duration outside the limits', async () => {
      answer = () => {
        throw new Error('model down');
      };
      // The fixture's only service costs 150.00.
      const { hints } = await hintsFor({
        name: 'Day spa',
        priceCents: 150_001,
        durationMinutes: 500,
      });
      expect(hints.map(({ type, field }) => ({ type, field }))).toEqual([
        { type: 'price_outlier', field: 'priceCents' },
        { type: 'duration_too_long', field: 'durationMinutes' },
      ]);

      const short = await hintsFor({ durationMinutes: 3 }, 'pt-BR');
      expect(short.hints).toEqual([
        {
          type: 'duration_too_short',
          field: 'durationMinutes',
          message:
            'Menos de 5 minutos é pouco comum para um serviço. Vale conferir a duração.',
        },
      ]);

      // Unusual values are advice: the draft is never rejected.
      expect(
        (await hintsFor({ priceCents: 15_000, durationMinutes: 60 })).hints,
      ).toEqual([]);
    });

    it('suggests the typical duration, in the language of the interface', async () => {
      answer = () =>
        JSON.stringify({
          recognized: true,
          label: 'Cortes',
          minMinutes: 30,
          maxMinutes: 45,
        });
      const { hints } = await hintsFor(
        {
          name: 'Corte',
          durationMinutes: 10,
          resourceIds: [salon.resource.id],
        },
        'pt-BR',
      );
      expect(hints).toEqual([
        {
          type: 'duration_typical',
          field: 'durationMinutes',
          message:
            'Cortes costumam levar entre 30 e 45 min. Você colocou 10 min, quer ajustar?',
        },
      ]);
      const sent = generateJson.mock.calls[0]![0];
      expect(sent.prompt).toContain('professional');
      expect(sent.system + sent.prompt).not.toContain('15000');
    });

    it('is for staff only', async () => {
      await test
        .api(client.accessToken)
        .post(`${salon.path}/services/hints`, { durationMinutes: 3 })
        .expect(403);
    });
  });
});
