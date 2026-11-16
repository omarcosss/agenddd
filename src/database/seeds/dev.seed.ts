import { PasswordHasher } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { tenantScope } from '../../common/tenancy/tenant-scope.js';
import {
  addDays,
  localDateOf,
  weekdayOf,
  zonedTimeToInstant,
} from '../../common/time/zoned-time.js';
import { WorkingHours } from '../../modules/agenda/agenda.entities.js';
import { Booking } from '../../modules/bookings/booking.entity.js';
import { Resource } from '../../modules/resources/resource.entity.js';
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
 * Minimal development data: one tenant with an owner, a staff member and a
 * client, three resources with working hours, three services and a booking.
 * Run with `pnpm db:seed`. Safe to run again: it stops if the tenant exists.
 */
const SLUG = 'demo';
const TIME_ZONE = 'America/Sao_Paulo';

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

const weekdays = [1, 2, 3, 4, 5];
const professionalHours = [
  ...weekdays.flatMap((weekday) => [
    { weekday, startMinute: 9 * 60, endMinute: 12 * 60 },
    { weekday, startMinute: 13 * 60, endMinute: 18 * 60 },
  ]),
  { weekday: 6, startMinute: 9 * 60, endMinute: 13 * 60 },
];
const roomHours = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  startMinute: 8 * 60,
  endMinute: 22 * 60,
}));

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
    if (await dataSource.manager.existsBy(Tenant, { slug: SLUG })) {
      console.log(`Tenant "${SLUG}" already exists: nothing to do.`);
      return;
    }
    const hasher = new PasswordHasher({
      logN: Number(process.env.PASSWORD_SCRYPT_LOG_N ?? 17),
    });
    const passwordHash = await hasher.hash(password);

    await dataSource.transaction(async (manager) => {
      const tenant = await manager.save(
        Tenant,
        manager.create(Tenant, {
          name: 'Studio Demo',
          slug: SLUG,
          timezone: TIME_ZONE,
          currency: 'BRL',
          defaultLocale: 'pt-BR',
        }),
      );

      const users = new Map<Role, User>();
      for (const person of people) {
        const existing = await manager.findOneBy(User, { email: person.email });
        const user =
          existing ??
          (await manager.save(
            User,
            manager.create(User, {
              email: person.email,
              name: person.name,
              locale: person.locale,
              passwordHash,
            }),
          ));
        await tenantScope(manager, Membership, tenant.id).create({
          userId: user.id,
          role: person.role,
        });
        users.set(person.role, user);
      }

      const resources = tenantScope(manager, Resource, tenant.id);
      const ana = await resources.create({ type: 'profissional', name: 'Ana' });
      const bruno = await resources.create({
        type: 'profissional',
        name: 'Bruno',
      });
      const room = await resources.create({ type: 'sala', name: 'Sala 1' });

      const hours = tenantScope(manager, WorkingHours, tenant.id);
      for (const resource of [ana, bruno]) {
        for (const window of professionalHours) {
          await hours.create({ resourceId: resource.id, ...window });
        }
      }
      for (const window of roomHours) {
        await hours.create({ resourceId: room.id, ...window });
      }

      const services = tenantScope(manager, Service, tenant.id);
      const links = tenantScope(manager, ResourceService, tenant.id);
      const catalog = [
        {
          name: 'Corte de cabelo',
          durationMinutes: 30,
          priceCents: 6000,
          offeredBy: [ana, bruno],
        },
        {
          name: 'Coloração',
          durationMinutes: 90,
          priceCents: 18000,
          offeredBy: [ana],
        },
        {
          name: 'Aluguel de sala',
          durationMinutes: 60,
          priceCents: 8000,
          offeredBy: [room],
        },
      ];
      const created: Service[] = [];
      for (const { offeredBy, ...values } of catalog) {
        const service = await services.create({
          ...values,
          currency: tenant.currency,
        });
        for (const resource of offeredBy) {
          await links.create({
            serviceId: service.id,
            resourceId: resource.id,
          });
        }
        created.push(service);
      }

      // One booking at 10:00 on the next weekday that is at least two days away.
      let day = addDays(localDateOf(Date.now(), TIME_ZONE), 2);
      while (!weekdays.includes(weekdayOf(day))) {
        day = addDays(day, 1);
      }
      const haircut = created[0]!;
      const startsAt = zonedTimeToInstant(day, 10 * 60, TIME_ZONE);
      await tenantScope(manager, Booking, tenant.id).create({
        resourceId: ana.id,
        serviceId: haircut.id,
        clientId: users.get('client')!.id,
        startsAt: new Date(startsAt),
        endsAt: new Date(startsAt + haircut.durationMinutes! * 60_000),
        priceCents: haircut.priceCents,
        currency: haircut.currency,
      });
    });

    console.log(
      `Seeded tenant "${SLUG}" with these users (password: SEED_USER_PASSWORD):`,
    );
    for (const person of people) {
      console.log(`  ${person.role.padEnd(6)} ${person.email}`);
    }
  } finally {
    await dataSource.destroy();
  }
}

await seed();
