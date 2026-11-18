import type { EntityManager } from 'typeorm';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import {
  addDays,
  localDateOf,
  weekdayOf,
  zonedTimeToInstant,
} from '../../common/time/zoned-time.js';
import { WorkingHours } from '../../modules/agenda/agenda.entities.js';
import type { BookingStatus } from '../../modules/bookings/bookings.schemas.js';
import { Booking } from '../../modules/bookings/booking.entity.js';
import {
  Notification,
  type NotificationKind,
  type NotificationStatus,
} from '../../modules/notifications/notification.entity.js';
import { NotificationDestination } from '../../modules/notifications/notification-destination.entity.js';
import { ReminderRule } from '../../modules/notifications/reminder-rule.entity.js';
import { Membership } from '../../modules/tenants/membership.entity.js';
import { Tenant } from '../../modules/tenants/tenant.entity.js';
import type { Role } from '../../modules/tenants/tenants.schemas.js';
import { User } from '../../modules/users/user.entity.js';
import { Resource } from '../../modules/resources/resource.entity.js';
import {
  ResourceService,
  Service,
} from '../../modules/services/service.entity.js';
import { ServiceCategory } from '../../modules/services/service-category.entity.js';
import { AvailabilityException } from '../../modules/agenda/agenda.entities.js';
import type { ExceptionType } from '../../modules/agenda/agenda.schemas.js';

export const TIME_ZONE = 'America/Sao_Paulo';

export interface Person {
  /** Short name the scenarios use to refer to the person. */
  key: string;
  email: string | null;
  phone: string | null;
  name: string;
  locale: string;
  birthDate: string;
  /** Without a password the person can only sign in by phone. */
  password: boolean;
}

/** The three accounts every tenant has, to try each role. */
export const LOGINS: (Person & { role: Role })[] = [
  {
    key: 'owner',
    email: 'owner@demo.test',
    phone: null,
    name: 'Olívia Owner',
    locale: 'pt-BR',
    birthDate: '1985-03-14',
    password: true,
    role: 'owner',
  },
  {
    key: 'staff',
    email: 'staff@demo.test',
    phone: null,
    name: 'Sam Staff',
    locale: 'en',
    birthDate: '1992-07-02',
    password: true,
    role: 'staff',
  },
  {
    key: 'carla',
    email: 'client@demo.test',
    phone: '+5582999990001',
    name: 'Carla Cliente',
    locale: 'pt-BR',
    birthDate: '1990-11-23',
    password: true,
    role: 'client',
  },
];

/**
 * Clients with every way of being reached: e-mail only, phone only (signs
 * in by SMS, never set a password), both, and one who reads English.
 */
export const CLIENTS: Person[] = [
  {
    key: 'bruno',
    email: 'bruno@demo.test',
    phone: null,
    name: 'Bruno Almeida',
    locale: 'pt-BR',
    birthDate: '1988-01-30',
    password: true,
  },
  {
    key: 'marina',
    email: null,
    phone: '+5582999990002',
    name: 'Marina Souza',
    locale: 'pt-BR',
    birthDate: '1995-06-18',
    password: false,
  },
  {
    key: 'rafael',
    email: 'rafael@demo.test',
    phone: '+5582999990003',
    name: 'Rafael Lima',
    locale: 'pt-BR',
    birthDate: '1983-09-09',
    password: true,
  },
  {
    key: 'joana',
    email: null,
    phone: '+5511999990004',
    name: 'Joana Pereira',
    locale: 'pt-BR',
    birthDate: '1979-12-04',
    password: false,
  },
  {
    key: 'thiago',
    email: 'thiago@demo.test',
    phone: null,
    name: 'Thiago Costa',
    locale: 'pt-BR',
    birthDate: '2000-04-21',
    password: true,
  },
  {
    key: 'beatriz',
    email: 'beatriz@demo.test',
    phone: '+5582999990005',
    name: 'Beatriz Nunes',
    locale: 'pt-BR',
    birthDate: '1992-08-15',
    password: true,
  },
  {
    key: 'lucas',
    email: 'lucas@demo.test',
    phone: null,
    name: 'Lucas Ferreira',
    locale: 'pt-BR',
    birthDate: '1997-02-27',
    password: true,
  },
  {
    key: 'helena',
    email: null,
    phone: '+5582999990006',
    name: 'Helena Prado',
    locale: 'pt-BR',
    birthDate: '1969-10-10',
    password: false,
  },
  {
    key: 'john',
    email: 'john@demo.test',
    phone: null,
    name: 'John Carter',
    locale: 'en',
    birthDate: '1986-05-05',
    password: true,
  },
];

export type People = Map<string, User>;

/** Creates each person once, matched by e-mail or phone; fills what is missing. */
export async function ensureUsers(
  manager: EntityManager,
  passwordHash: string,
): Promise<People> {
  const users: People = new Map();
  for (const person of [...LOGINS, ...CLIENTS]) {
    let user =
      (person.email
        ? await manager.findOneBy(User, { email: person.email })
        : null) ??
      (person.phone
        ? await manager.findOneBy(User, { phone: person.phone })
        : null);
    user ??= await manager.save(
      User,
      manager.create(User, {
        email: person.email,
        phone: person.phone,
        phoneVerifiedAt: person.phone ? new Date() : null,
        name: person.name,
        locale: person.locale,
        birthDate: person.birthDate,
        passwordHash: person.password ? passwordHash : null,
      }),
    );
    // A profile needs a name and a date of birth to be complete.
    if (user.birthDate === null) {
      await manager.update(
        User,
        { id: user.id },
        { birthDate: person.birthDate },
      );
    }
    if (!user.phone && person.phone) {
      const taken = await manager.existsBy(User, { phone: person.phone });
      if (!taken) {
        await manager.update(User, { id: user.id }, { phone: person.phone });
      }
    }
    users.set(person.key, user);
  }
  return users;
}

export function person(users: People, key: string): User {
  const user = users.get(key);
  if (!user) {
    throw new Error(`Unknown seed person "${key}".`);
  }
  return user;
}

/** Creates a tenant with the three logins; `null` when its address is taken. */
export async function createTenant(
  manager: EntityManager,
  users: People,
  values: Partial<Tenant> & { slug: string; name: string },
  clients: string[] = [],
): Promise<Tenant | null> {
  if (await manager.existsBy(Tenant, { slug: values.slug })) {
    console.log(`Tenant "${values.slug}" already exists: left as it is.`);
    return null;
  }
  const tenant = await manager.save(
    Tenant,
    manager.create(Tenant, {
      timezone: TIME_ZONE,
      currency: 'BRL',
      defaultLocale: 'pt-BR',
      ...values,
    }),
  );
  const members = new Map<string, Role>([
    ['owner', 'owner'],
    ['staff', 'staff'],
    ['carla', 'client'],
  ]);
  for (const key of clients) {
    members.set(key, 'client');
  }
  const memberships = tenantScope(manager, Membership, tenant.id);
  for (const [key, role] of members) {
    await memberships.create({ userId: person(users, key).id, role });
  }
  return tenant;
}

/** An instant `days` from today at `HH:MM` local time in `timeZone`. */
export function at(timeZone: string, days: number, time: string): Date {
  const [hour, minute] = time.split(':').map(Number);
  const day = addDays(localDateOf(Date.now(), timeZone), days);
  return new Date(zonedTimeToInstant(day, hour! * 60 + minute!, timeZone));
}

/**
 * The offset of the day nearest to `days` from today that falls on one of
 * `weekdays`: looking forward from today for zero or more, backward for less.
 */
export function workday(
  timeZone: string,
  weekdays: number[],
  days: number,
): number {
  const step = days < 0 ? -1 : 1;
  let offset = days;
  const weekdayAt = (n: number) =>
    weekdayOf(addDays(localDateOf(Date.now(), timeZone), n));
  while (!weekdays.includes(weekdayAt(offset))) {
    offset += step;
  }
  return offset;
}

export const hours = (weekdays: number[], start: number, end: number) =>
  weekdays.map((weekday) => ({
    weekday,
    startMinute: start * 60,
    endMinute: end * 60,
  }));

export async function saveHours(
  manager: EntityManager,
  tenant: Tenant,
  resourceId: string | null,
  windows: { weekday: number; startMinute: number; endMinute: number }[],
): Promise<void> {
  const repository = tenantScope(manager, WorkingHours, tenant.id);
  for (const window of windows) {
    await repository.create({ resourceId, ...window });
  }
}

export interface BookingSeed {
  service: Service;
  client: User;
  /** Days from today and local time of the start (the pickup time of an order). */
  day: number;
  time: string;
  resourceId?: string | null;
  status?: BookingStatus;
  clientNotes?: string;
  internalNotes?: string;
  /** Overrides the service price (a quote, a discount). */
  priceCents?: number | null;
  quote?: { message: string; sentDaysAgo: number; expiresInDays: number };
  /** Days before the start the booking was made; defaults by status. */
  madeDaysBefore?: number;
  cancelledHoursBefore?: number;
}

/**
 * Creates a booking the way the API would have left it: a slot ends after
 * the service's duration, an order has no end, a quote has no price until
 * it is sent. Past bookings are given a creation date before their start;
 * future ones are firm from now on, so no reminder is ever late.
 */
export async function book(
  manager: EntityManager,
  tenant: Tenant,
  seed: BookingSeed,
): Promise<Booking> {
  const { service } = seed;
  const status = seed.status ?? 'confirmed';
  const order = service.schedulingMode === 'order';
  const startsAt = at(tenant.timezone, seed.day, seed.time);
  const past = startsAt.getTime() < Date.now();
  const made = past
    ? new Date(startsAt.getTime() - (seed.madeDaysBefore ?? 3) * 86_400_000)
    : new Date();
  const priceCents =
    seed.priceCents !== undefined
      ? seed.priceCents
      : status === 'quote_requested'
        ? null
        : service.priceCents;
  const quotedAt = seed.quote
    ? new Date(Date.now() - seed.quote.sentDaysAgo * 86_400_000)
    : null;
  const booking = await tenantScope(manager, Booking, tenant.id).create({
    mode: order ? 'order' : 'slot',
    resourceId: seed.resourceId ?? null,
    serviceId: service.id,
    clientId: seed.client.id,
    startsAt,
    endsAt: order
      ? null
      : new Date(startsAt.getTime() + (service.durationMinutes ?? 30) * 60_000),
    priceCents,
    currency: service.currency,
    status,
    clientNotes: seed.clientNotes ?? null,
    internalNotes: seed.internalNotes ?? null,
    quoteMessage: seed.quote?.message ?? null,
    quotedAt,
    quoteExpiresAt: seed.quote
      ? new Date(Date.now() + seed.quote.expiresInDays * 86_400_000)
      : null,
    cancelledAt:
      status === 'cancelled'
        ? new Date(
            startsAt.getTime() - (seed.cancelledHoursBefore ?? 20) * 3_600_000,
          )
        : null,
    createdAt: made,
    scheduledAt: made,
  });
  return booking;
}

export interface TrailSeed {
  kind: NotificationKind;
  status: NotificationStatus;
  channel: 'email' | 'sms' | 'whatsapp';
  audience?: 'client' | 'establishment';
  address?: string | null;
  attempts?: number;
  error?: string | null;
  /** Hours before now it was sent or last tried. */
  hoursAgo?: number;
}

/** The delivery trail of a booking: what was sent, what failed, what was skipped. */
export async function trail(
  manager: EntityManager,
  tenant: Tenant,
  booking: Booking,
  rows: TrailSeed[],
): Promise<void> {
  const repository = tenantScope(manager, Notification, tenant.id);
  let index = 0;
  for (const row of rows) {
    const audience = row.audience ?? 'client';
    const when = new Date(Date.now() - (row.hoursAgo ?? 24) * 3_600_000);
    await repository.create({
      bookingId: booking.id,
      audience,
      recipientId: audience === 'client' ? booking.clientId : null,
      recipientAddress: row.address ?? null,
      channel: row.channel,
      kind: row.kind,
      status: row.status,
      attempts: row.attempts ?? (row.status === 'pending' ? 0 : 1),
      sentAt: row.status === 'sent' ? when : null,
      lastError: row.error ?? null,
      nextAttemptAt: when,
      dedupeKey: `seed:${booking.id}:${index++}`,
    });
  }
}

export async function addResource(
  manager: EntityManager,
  tenant: Tenant,
  values: Partial<Resource> & { name: string; type: string },
  ownHours?: { weekday: number; startMinute: number; endMinute: number }[],
): Promise<Resource> {
  const resource = await tenantScope(manager, Resource, tenant.id).create({
    ...values,
    usesBusinessHours: ownHours ? false : (values.usesBusinessHours ?? true),
  });
  if (ownHours) {
    await saveHours(manager, tenant, resource.id, ownHours);
  }
  return resource;
}

export async function addCategory(
  manager: EntityManager,
  tenant: Tenant,
  name: string,
  position: number,
): Promise<ServiceCategory> {
  return tenantScope(manager, ServiceCategory, tenant.id).create({
    name,
    position,
  });
}

/** A service with the usual defaults of a fixed-price slot, offered by `offeredBy`. */
export async function addService(
  manager: EntityManager,
  tenant: Tenant,
  values: Partial<Service> & { name: string },
  offeredBy: Resource[] = [],
): Promise<Service> {
  const service = await tenantScope(manager, Service, tenant.id).create({
    currency: tenant.currency,
    ...values,
  });
  for (const resource of offeredBy) {
    await tenantScope(manager, ResourceService, tenant.id).create({
      serviceId: service.id,
      resourceId: resource.id,
    });
  }
  return service;
}

/** Time off (`block`) or extra hours (`extra`) of a resource, or of the whole business. */
export async function addException(
  manager: EntityManager,
  tenant: Tenant,
  values: {
    resourceId: string | null;
    type: ExceptionType;
    from: [days: number, time: string];
    to: [days: number, time: string];
    reason: string;
  },
): Promise<void> {
  await tenantScope(manager, AvailabilityException, tenant.id).create({
    resourceId: values.resourceId,
    type: values.type,
    startsAt: at(tenant.timezone, ...values.from),
    endsAt: at(tenant.timezone, ...values.to),
    reason: values.reason,
  });
}

export async function destinations(
  manager: EntityManager,
  tenantId: string,
  rows: {
    channel: 'email' | 'sms' | 'whatsapp';
    address: string;
    label: string;
  }[],
) {
  const repository = tenantScope(manager, NotificationDestination, tenantId);
  for (const row of rows) {
    await repository.create(row);
  }
}

export async function reminders(
  manager: EntityManager,
  tenantId: string,
  offsets: number[],
) {
  const repository = tenantScope(manager, ReminderRule, tenantId);
  for (const offsetMinutes of offsets) {
    await repository.create({ offsetMinutes });
  }
}
