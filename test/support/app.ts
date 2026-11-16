import type { INestApplication } from '@nestjs/common';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { addDays, localDateOf } from '../../src/common/time/zoned-time.js';
import {
  AI_TEXT_PROVIDER,
  type AiTextProvider,
} from '../../src/modules/ai/ai-text-provider.js';
import {
  PHONE_VERIFIER,
  type PhoneVerifier,
} from '../../src/modules/auth/phone-verifier.js';
import {
  InMemorySmsTransport,
  SMS_TRANSPORT,
} from '../../src/modules/notifications/sms-transport.js';
import type { SessionResponse } from '../../src/modules/auth/auth.schemas.js';
import type { ResourceResponse } from '../../src/modules/resources/resources.schemas.js';
import type { ServiceResponse } from '../../src/modules/services/services.schemas.js';
import type { TenantWithRoleResponse } from '../../src/modules/tenants/tenants.schemas.js';

export const TIME_ZONE = 'America/Sao_Paulo';
const PASSWORD = 'correct horse battery';

export interface TestApp {
  app: INestApplication<App>;
  dataSource: DataSource;
  mail: InMemoryMailTransport;
  /** SMS kept in memory instead of going to Twilio. */
  sms: InMemorySmsTransport;
  /** A supertest request, authenticated when a token is given. */
  api: (token?: string, locale?: string) => Api;
  close: () => Promise<void>;
}

export interface Api {
  get: (path: string) => request.Test;
  post: (path: string, body?: object) => request.Test;
  put: (path: string, body?: object) => request.Test;
  patch: (path: string, body?: object) => request.Test;
  delete: (path: string) => request.Test;
}

/** The whole application, configured as in `main.ts`, with mail kept in memory and no real model. */
export async function createTestApp(
  options: { aiProvider?: AiTextProvider; phoneVerifier?: PhoneVerifier } = {},
): Promise<TestApp> {
  const mail = new InMemoryMailTransport();
  const sms = new InMemorySmsTransport();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailTransport)
    .useValue(mail)
    .overrideProvider(SMS_TRANSPORT)
    .useValue(sms)
    // No test ever reaches a real model: none, or the one the suite supplies.
    .overrideProvider(AI_TEXT_PROVIDER)
    .useValue(options.aiProvider ?? null)
    // Nor Twilio: no SMS provider, or the fake the suite supplies.
    .overrideProvider(PHONE_VERIFIER)
    .useValue(options.phoneVerifier ?? null)
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>({
    logger: false,
  });
  configureApp(app);
  await app.init();

  const dataSource = app.get(DataSource);
  await dataSource.query(
    'TRUNCATE "notification_template", "notification", "notification_destination", "reminder_rule", "booking", "availability_exception", "working_hours", "resource_service", "service", "service_category", "resource", "membership", "refresh_token", "user", "tenant" CASCADE',
  );

  const api = (token?: string, locale = 'en'): Api => {
    const send = (test: request.Test) => {
      void test.set('x-lang', locale);
      return token ? test.set('Authorization', `Bearer ${token}`) : test;
    };
    const server = app.getHttpServer();
    return {
      get: (path) => send(request(server).get(path)),
      post: (path, body) => send(request(server).post(path).send(body)),
      put: (path, body) => send(request(server).put(path).send(body)),
      patch: (path, body) => send(request(server).patch(path).send(body)),
      delete: (path) => send(request(server).delete(path)),
    };
  };

  return { app, dataSource, mail, sms, api, close: () => app.close() };
}

let counter = 0;

/** Signs up a new user; resolves to their session. */
export async function signUp(
  test: TestApp,
  overrides: { name?: string; locale?: 'pt-BR' | 'en' } = {},
): Promise<SessionResponse & { password: string }> {
  counter += 1;
  const response = await test
    .api()
    .post('/auth/sign-up', {
      name: overrides.name ?? `User ${counter}`,
      email: `user${counter}-${Date.now()}@example.test`,
      password: PASSWORD,
      ...(overrides.locale && { locale: overrides.locale }),
    })
    .expect(201);
  return { ...(response.body as SessionResponse), password: PASSWORD };
}

export interface TenantFixture {
  owner: SessionResponse;
  tenant: TenantWithRoleResponse;
  resource: ResourceResponse;
  service: ServiceResponse;
  /** Base path of the tenant's routes. */
  path: string;
}

/**
 * A tenant with an owner, one resource with hours of its own, open every
 * day from 08:00 to 18:00 (São Paulo time), and one 60-minute service that
 * the resource offers. The establishment itself has no hours.
 */
export async function createTenant(
  test: TestApp,
  slug: string,
  settings: Record<string, unknown> = {},
): Promise<TenantFixture> {
  const owner = await signUp(test, { name: `Owner of ${slug}`, locale: 'en' });
  const api = test.api(owner.accessToken);
  const tenant = (
    await api
      .post('/tenants', {
        name: `Tenant ${slug}`,
        slug,
        timezone: TIME_ZONE,
        currency: 'BRL',
        defaultLocale: 'pt-BR',
        ...settings,
      })
      .expect(201)
  ).body as TenantWithRoleResponse;
  const path = `/tenants/${slug}`;

  const created = (
    await api
      .post(`${path}/resources`, { type: 'professional', name: `Pro ${slug}` })
      .expect(201)
  ).body as ResourceResponse;
  await api
    .put(`${path}/resources/${created.id}/working-hours`, {
      windows: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        start: '08:00',
        end: '18:00',
      })),
    })
    .expect(200);
  // Hours of its own: it no longer follows the establishment's.
  const resource = (
    await api.get(`${path}/resources/${created.id}`).expect(200)
  ).body as ResourceResponse;
  const service = (
    await api
      .post(`${path}/services`, {
        name: `Service ${slug}`,
        durationMinutes: 60,
        priceCents: 15000,
        resourceIds: [resource.id],
      })
      .expect(201)
  ).body as ServiceResponse;

  return { owner, tenant, resource, service, path };
}

/** A local date `daysAhead` days from today, in the fixtures' time zone. */
export function dateAhead(daysAhead: number): string {
  return addDays(localDateOf(Date.now(), TIME_ZONE), daysAhead);
}

/** An instant from São Paulo wall-clock time (UTC-3, no daylight saving). */
export function at(date: string, time: string): string {
  return new Date(`${date}T${time}:00-03:00`).toISOString();
}
