import { PasswordHasher } from '@nestjs/authentication';
import { DataSource, type EntityManager } from 'typeorm';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import {
  addDays,
  localDateOf,
  weekdayOf,
  zonedTimeToInstant,
} from '../../common/time/zoned-time.js';
import { WorkingHours } from '../../modules/agenda/agenda.entities.js';
import { Booking } from '../../modules/bookings/booking.entity.js';
import { NotificationDestination } from '../../modules/notifications/notification-destination.entity.js';
import { ReminderRule } from '../../modules/notifications/reminder-rule.entity.js';
import { Resource } from '../../modules/resources/resource.entity.js';
import { ServiceCategory } from '../../modules/services/service-category.entity.js';
import {
  ResourceService,
  Service,
} from '../../modules/services/service.entity.js';
import { Membership } from '../../modules/tenants/membership.entity.js';
import { Tenant } from '../../modules/tenants/tenant.entity.js';
import type { Role } from '../../modules/tenants/tenants.schemas.js';
import { User } from '../../modules/users/user.entity.js';
import { dataSourceOptions } from '../data-source.js';

/**
 * Development data for the two kinds of business the core serves:
 *
 * - `demo`, a clinic: default hours Monday to Friday 08:00 to 18:00, one
 *   professional who follows them and one with hours of her own, two
 *   categories and a service without one, reminders 24 h and 2 h before,
 *   and the owner's e-mail as destination;
 * - `doceria`, a bakery: Tuesday to Saturday 09:00 to 17:00, no resources,
 *   six orders a day, no categories, a fixed-price order and an order on a
 *   quote, a reminder 48 h before, and an SMS and an e-mail destination.
 *
 * The same three users belong to both; the client has a phone, so SMS can
 * be tried. Run with `pnpm db:seed`. Safe to run again: each tenant and
 * user is created only when missing, and an existing tenant is left as it is.
 */
const TIME_ZONE = 'America/Sao_Paulo';
const CLIENT_PHONE = '+5582999990001';
const BAKER_PHONE = '+5582988880001';

const people: { email: string; name: string; locale: string; role: Role }[] = [
  {
    email: 'owner@demo.test',
    name: 'Olívia Owner',
    locale: 'pt-BR',
    role: 'owner',
  },
  { email: 'staff@demo.test', name: 'Sam Staff', locale: 'en', role: 'staff' },
  {
    email: 'client@demo.test',
    name: 'Carla Cliente',
    locale: 'pt-BR',
    role: 'client',
  },
];

const hours = (weekdays: number[], start: number, end: number) =>
  weekdays.map((weekday) => ({
    weekday,
    startMinute: start * 60,
    endMinute: end * 60,
  }));

async function ensureUsers(
  manager: EntityManager,
  passwordHash: string,
): Promise<Map<Role, User>> {
  const users = new Map<Role, User>();
  for (const person of people) {
    let user = await manager.findOneBy(User, { email: person.email });
    user ??= await manager.save(
      User,
      manager.create(User, {
        email: person.email,
        name: person.name,
        locale: person.locale,
        passwordHash,
      }),
    );
    // The client gets a phone, to try SMS; unless the number is taken.
    if (
      person.role === 'client' &&
      !user.phone &&
      !(await manager.existsBy(User, { phone: CLIENT_PHONE }))
    ) {
      await manager.update(User, { id: user.id }, { phone: CLIENT_PHONE });
    }
    users.set(person.role, user);
  }
  return users;
}

/** Creates the tenant with its members; `null` when it already exists. */
async function createTenant(
  manager: EntityManager,
  users: Map<Role, User>,
  values: Partial<Tenant> & { slug: string; name: string },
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
  for (const [role, user] of users) {
    await tenantScope(manager, Membership, tenant.id).create({
      userId: user.id,
      role,
    });
  }
  return tenant;
}

/** The next day from `daysAhead` on that falls on one of `weekdays`. */
function nextOpenDay(weekdays: number[], daysAhead: number): string {
  let day = addDays(localDateOf(Date.now(), TIME_ZONE), daysAhead);
  while (!weekdays.includes(weekdayOf(day))) {
    day = addDays(day, 1);
  }
  return day;
}

async function seedClinic(
  manager: EntityManager,
  users: Map<Role, User>,
): Promise<void> {
  const tenant = await createTenant(manager, users, {
    name: 'Clínica Demo',
    slug: 'demo',
    slotIntervalMinutes: 30,
  });
  if (!tenant) {
    return;
  }
  const owner = users.get('owner')!;
  const weekdays = [1, 2, 3, 4, 5];
  const workingHours = tenantScope(manager, WorkingHours, tenant.id);
  for (const window of hours(weekdays, 8, 18)) {
    await workingHours.create({ resourceId: null, ...window });
  }

  const resources = tenantScope(manager, Resource, tenant.id);
  const ana = await resources.create({
    type: 'profissional',
    name: 'Dra. Ana',
  });
  // Dr. Paulo works his own hours: mornings, Monday to Saturday.
  const paulo = await resources.create({
    type: 'profissional',
    name: 'Dr. Paulo',
    usesBusinessHours: false,
  });
  for (const window of hours([1, 2, 3, 4, 5, 6], 7, 12)) {
    await workingHours.create({ resourceId: paulo.id, ...window });
  }

  const categories = tenantScope(manager, ServiceCategory, tenant.id);
  const consultas = await categories.create({ name: 'Consultas', position: 0 });
  const exames = await categories.create({ name: 'Exames', position: 1 });

  const services = tenantScope(manager, Service, tenant.id);
  const links = tenantScope(manager, ResourceService, tenant.id);
  const catalog = [
    {
      name: 'Consulta',
      categoryId: consultas.id,
      durationMinutes: 30,
      priceCents: 25000,
      offeredBy: [ana, paulo],
    },
    {
      name: 'Retorno',
      categoryId: consultas.id,
      durationMinutes: 20,
      priceCents: 0,
      offeredBy: [ana, paulo],
    },
    {
      name: 'Exame de rotina',
      categoryId: exames.id,
      durationMinutes: 40,
      priceCents: 18000,
      offeredBy: [ana],
    },
    {
      name: 'Atestado',
      categoryId: null,
      durationMinutes: 15,
      priceCents: 5000,
      offeredBy: [ana],
    },
  ];
  const created: Service[] = [];
  for (const { offeredBy, ...values } of catalog) {
    const service = await services.create({
      ...values,
      currency: tenant.currency,
    });
    for (const resource of offeredBy) {
      await links.create({ serviceId: service.id, resourceId: resource.id });
    }
    created.push(service);
  }

  const rules = tenantScope(manager, ReminderRule, tenant.id);
  await rules.create({ offsetMinutes: 1440 });
  await rules.create({ offsetMinutes: 120 });
  await tenantScope(manager, NotificationDestination, tenant.id).create({
    channel: 'email',
    address: owner.email!,
    label: 'Recepção',
  });

  // A consultation at 10:00 on the next weekday at least two days away.
  const consulta = created[0]!;
  const day = nextOpenDay(weekdays, 2);
  const startsAt = zonedTimeToInstant(day, 10 * 60, TIME_ZONE);
  await tenantScope(manager, Booking, tenant.id).create({
    mode: 'slot',
    resourceId: ana.id,
    serviceId: consulta.id,
    clientId: users.get('client')!.id,
    startsAt: new Date(startsAt),
    endsAt: new Date(startsAt + consulta.durationMinutes! * 60_000),
    priceCents: consulta.priceCents,
    currency: consulta.currency,
  });
}

async function seedBakery(
  manager: EntityManager,
  users: Map<Role, User>,
): Promise<void> {
  const tenant = await createTenant(manager, users, {
    name: 'Doceria Demo',
    slug: 'doceria',
    slotIntervalMinutes: 60,
    orderDailyCapacity: 6,
  });
  if (!tenant) {
    return;
  }
  const owner = users.get('owner')!;
  const weekdays = [2, 3, 4, 5, 6];
  const workingHours = tenantScope(manager, WorkingHours, tenant.id);
  for (const window of hours(weekdays, 9, 17)) {
    await workingHours.create({ resourceId: null, ...window });
  }

  const services = tenantScope(manager, Service, tenant.id);
  const brigadeiro = await services.create({
    name: 'Cento de brigadeiro',
    schedulingMode: 'order',
    pricingType: 'fixed',
    priceCents: 15000,
    durationMinutes: null,
    productionTimeMinutes: 48 * 60,
    currency: tenant.currency,
  });
  await services.create({
    name: 'Bolo decorado',
    schedulingMode: 'order',
    pricingType: 'quote',
    priceCents: null,
    durationMinutes: null,
    productionTimeMinutes: 72 * 60,
    currency: tenant.currency,
  });

  await tenantScope(manager, ReminderRule, tenant.id).create({
    offsetMinutes: 48 * 60,
  });
  const destinations = tenantScope(manager, NotificationDestination, tenant.id);
  await destinations.create({
    channel: 'sms',
    address: BAKER_PHONE,
    label: 'Celular da confeitaria',
  });
  await destinations.create({
    channel: 'email',
    address: owner.email!,
    label: 'Confeitaria',
  });

  // An order to pick up at 15:00 on the next open day at least four days away.
  const day = nextOpenDay(weekdays, 4);
  await tenantScope(manager, Booking, tenant.id).create({
    mode: 'order',
    resourceId: null,
    serviceId: brigadeiro.id,
    clientId: users.get('client')!.id,
    startsAt: new Date(zonedTimeToInstant(day, 15 * 60, TIME_ZONE)),
    endsAt: null,
    priceCents: brigadeiro.priceCents,
    currency: brigadeiro.currency,
    clientNotes: 'Metade com granulado colorido.',
  });
}

async function seed(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('The development seed must not run in production.');
  }
  const password = process.env.SEED_USER_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error(
      'Set SEED_USER_PASSWORD (at least 8 characters) in .env before seeding.',
    );
  }

  const dataSource = new DataSource(
    dataSourceOptions(process.env.DATABASE_URL),
  );
  await dataSource.initialize();
  try {
    const hasher = new PasswordHasher({
      logN: Number(process.env.PASSWORD_SCRYPT_LOG_N ?? 17),
    });
    const passwordHash = await hasher.hash(password);
    await dataSource.transaction(async (manager) => {
      const users = await ensureUsers(manager, passwordHash);
      await seedClinic(manager, users);
      await seedBakery(manager, users);
    });

    console.log(
      'Tenants "demo" (clinic) and "doceria" (bakery), with these users (password: SEED_USER_PASSWORD):',
    );
    for (const person of people) {
      console.log(`  ${person.role.padEnd(6)} ${person.email}`);
    }
  } finally {
    await dataSource.destroy();
  }
}

await seed();
