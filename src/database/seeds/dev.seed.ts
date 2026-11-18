import { PasswordHasher } from '@nestjs/authentication';
import { DataSource, In } from 'typeorm';
import { Booking } from '../../modules/bookings/booking.entity.js';
import { Tenant } from '../../modules/tenants/tenant.entity.js';
import { dataSourceOptions } from '../data-source.js';
import { seedBakery, seedEmpty, seedStudio } from './scenarios-orders.js';
import { seedBarbershop, seedClinic, seedPhysio } from './scenarios-slots.js';
import { CLIENTS, LOGINS, ensureUsers } from './seed-support.js';

/**
 * Development data: seven businesses, each a situation the system goes
 * through, all with the same three logins (owner, staff, client) and a
 * crowd of clients reached in different ways.
 *
 * - `demo`, a clinic: lunch break, professionals with their own hours, one
 *   on leave, a holiday, a vaccination Saturday, a congress, a failed SMS;
 * - `barbearia`, a barbershop: fifteen-minute slots, a fully booked day,
 *   late cancellations, SMS first;
 * - `harbor-physio`, a practice in New York: English, dollars, formal tone,
 *   no public page, a client no channel reaches;
 * - `doceria`, a bakery: orders by date, a full day, quotes in every state,
 *   messages written by the owner;
 * - `atelie`, a ceramics studio: lessons by time and orders by date together;
 * - `espaco-novo`, a business with nothing in it, to see the empty states.
 *
 * Run with `pnpm db:seed`. Safe to run again: a business that exists is left
 * as it is. `SEED_RESET=1 pnpm db:seed` deletes these businesses, with every
 * booking in them, and creates them again with dates counted from today.
 * Clients with a phone have made-up numbers, so no real SMS is addressed.
 */
const SCENARIOS = [
  { slug: 'demo', run: seedClinic },
  { slug: 'barbearia', run: seedBarbershop },
  { slug: 'harbor-physio', run: seedPhysio },
  { slug: 'doceria', run: seedBakery },
  { slug: 'atelie', run: seedStudio },
  { slug: 'espaco-novo', run: seedEmpty },
];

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
      if (process.env.SEED_RESET === '1') {
        const slugs = SCENARIOS.map(({ slug }) => slug);
        const tenants = await manager.findBy(Tenant, { slug: In(slugs) });
        const ids = tenants.map(({ id }) => id);
        // A booking restricts the membership of its client: bookings go first.
        await manager.delete(Booking, { tenantId: In(ids) });
        await manager.delete(Tenant, { id: In(ids) });
        console.log(`Deleted ${ids.length} seeded business(es).`);
      }
      const users = await ensureUsers(manager, passwordHash);
      for (const { run } of SCENARIOS) {
        await run(manager, users);
      }
    });

    console.log(
      `Businesses: ${SCENARIOS.map(({ slug }) => slug).join(', ')}. Logins use SEED_USER_PASSWORD:`,
    );
    for (const person of LOGINS) {
      console.log(`  ${person.role.padEnd(6)} ${person.email}`);
    }
    console.log(
      `Clients: ${CLIENTS.map(({ name }) => name).join(', ')}. Those with an e-mail also use SEED_USER_PASSWORD; the rest sign in by phone.`,
    );
  } finally {
    await dataSource.destroy();
  }
}

await seed();
